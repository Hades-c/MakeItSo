import "server-only";
import { formatMediumDate, formatTime } from "@/lib/format";
import { SOURCES } from "@/lib/sources";
import type { CalendarEvent } from "@/lib/types/content";
import type { StudentDeadline } from "@/lib/types/plan";
import { writeIcsCalendar, type IcsEvent } from "@/server/calendar-file/ics";
import { now } from "@/server/clock";
import {
  ACADEMIC_CALENDAR,
  eventEndDay,
  isStudentFacing,
} from "@/server/content/academic-calendar";
import { listDeadlines } from "@/server/plan";
import { addDaysToKey, todayKey, zonedInstant } from "@/server/plan/time";

/**
 * The calendar file: "Download as calendar (.ics)" on Today's "Due for you" (GET /api/plan/calendar). One file,
 * made when it is asked for, that the student imports into Outlook, Google Calendar or Apple Calendar themselves.
 * Nothing is stored and nothing is sent anywhere, and there is no address a calendar app could subscribe to: a
 * feed would need a secret in its URL and a line in the privacy notice, so it is not built.
 *
 * What is in it, for the CALENDAR_FILE_DAYS Davidson days starting today:
 *   - the student's own deadlines (typed in, reviewed from a syllabus, or imported from their Moodle calendar):
 *     one with a time is an instant, written in UTC; one due on a day at no stated time (`allDay`) is an all-day
 *     event on that Davidson day;
 *   - the Registrar's rows of the academic calendar (server/content, source "registrar", student-facing rows
 *     only, every category: classes, breaks, registration, deadlines, the Reading Day and the Exam Center
 *     sessions). A row with a time on one day is an instant at that Eastern time (an Exam Center pickup at
 *     8:40 a.m.); a row with no time, or a window of several days, is all-day, and a window's opening time is said
 *     in its description. Each description ends with the Registrar page the row came from, the day MakeItSo last
 *     checked it, and a sentence saying the copy is unofficial. Other offices' rows (staff holidays, residence
 *     halls) are not Registrar rows and are left out.
 *
 * What is never in it: class meeting times and recurrence rules (repeating events over term dates, breaks and
 * the Reading Day are where calendar exports go wrong), another student's data (the route reads only the
 * signed-in student's plan), and anything AI wrote.
 *
 * An empty window gives no file. RFC 5545 (section 3.6) requires a calendar to hold at least one component, so a
 * VCALENDAR with no event is not valid iCalendar and strict readers refuse it. When the CALENDAR_FILE_DAYS days
 * hold no deadline of the student's and no Registrar row (possible only once the curated academic calendar has
 * run out, after its last row), `calendarFileEvents` is empty: Today's panel says so instead of offering the
 * link, and the route answers 404.
 *
 * UIDs are stable ("deadline-<id>@…", "registrar-<row id>@…"), so importing a newer file updates the events of
 * an older one instead of doubling them, in the clients that match by UID. The host part is the reserved
 * ".invalid" domain (RFC 2606): MakeItSo owns no domain to name there, and it must never look like Davidson's.
 * The writer and its RFC 5545 rules are server/calendar-file/ics.ts.
 */

export const CALENDAR_FILE_DAYS = 60;

const UID_HOST = "makeitso.invalid";
const PROD_ID = "-//MakeItSo//Calendar file//EN";
/** The name a calendar app offers for the imported calendar: says whose copy this is. */
export const CALENDAR_FILE_NAME = "MakeItSo deadlines (unofficial copy)";

/** Said in every Registrar event: the file is a copy, and whose word counts. */
export const REGISTRAR_COPY_NOTE =
  "Unofficial copy from MakeItSo, an independent student project, not a Davidson College service. Dates can change: the Registrar's page is the authority.";

export interface CalendarFile {
  /** "makeitso-deadlines-2026-11-30.ics". */
  filename: string;
  /** The iCalendar text (CRLF line ends). */
  text: string;
  /** What was written, in file order (for tests). */
  events: IcsEvent[];
}

/** First and last Davidson day the file covers. */
export function calendarFileRange(at: Date): { from: string; to: string } {
  const from = todayKey(at);
  return { from, to: addDaysToKey(from, CALENDAR_FILE_DAYS - 1) };
}

const ORIGIN_NOTES: Readonly<Record<NonNullable<StudentDeadline["origin"]>, string>> = {
  manual: "Your own deadline, from your MakeItSo plan.",
  syllabus:
    "Read from your syllabus by MakeItSo's AI and reviewed by you. Check the date against the syllabus.",
  moodle: "Imported from your Moodle calendar into your MakeItSo plan.",
};

/** "CSC 221: Problem set 4" (the code once: a title that already names its course is left alone). */
function deadlineSummary(deadline: StudentDeadline): string {
  const code = deadline.courseCode;
  if (!code || deadline.title.toUpperCase().includes(code.toUpperCase())) return deadline.title;
  return `${code}: ${deadline.title}`;
}

/** The student's deadlines due on the Davidson days from..to, as events. */
export function studentDeadlineEvents(
  deadlines: readonly StudentDeadline[],
  range: { from: string; to: string },
): IcsEvent[] {
  return deadlines.flatMap((deadline) => {
    const at = new Date(deadline.dueAt);
    if (Number.isNaN(at.getTime())) return [];
    const day = todayKey(at);
    if (day < range.from || day > range.to) return [];
    return [
      {
        uid: `deadline-${deadline.id}@${UID_HOST}`,
        summary: deadlineSummary(deadline),
        description: ORIGIN_NOTES[deadline.origin ?? "manual"],
        when: deadline.allDay ? { kind: "days", start: day, end: day } : { kind: "instant", at },
      } satisfies IcsEvent,
    ];
  });
}

/** "Sep 30, 2026" for a content day ("2026-09-30"): a calendar day, so no zone shift. */
function contentDay(day: string): string {
  return formatMediumDate(new Date(`${day}T12:00:00Z`), "UTC");
}

function registrarDescription(event: CalendarEvent): string {
  const [page, ...alsoCited] = event.sources;
  const lines = [event.description];
  if (event.audience) lines.push(`For: ${event.audience}`);
  if (event.time && event.end) {
    lines.push(
      `Starts at ${formatTime(zonedInstant(event.start, event.time))} Eastern on the first day.`,
    );
  }
  lines.push(
    `Source: ${page ?? SOURCES.registrar.url} (${SOURCES.registrar.label}; checked by MakeItSo on ${contentDay(event.verifiedAt)})`,
  );
  for (const url of alsoCited) lines.push(`Also cited: ${url}`);
  lines.push(REGISTRAR_COPY_NOTE);
  return lines.join("\n");
}

/** The Registrar's student-facing calendar rows that overlap the Davidson days from..to, as events. */
export function registrarEvents(
  range: { from: string; to: string },
  calendar: readonly CalendarEvent[] = ACADEMIC_CALENDAR,
): IcsEvent[] {
  return calendar
    .filter(
      (event) =>
        event.source === "registrar" &&
        isStudentFacing(event) &&
        event.start <= range.to &&
        eventEndDay(event) >= range.from,
    )
    .map((event) => ({
      uid: `registrar-${event.id}@${UID_HOST}`,
      summary: event.title,
      description: registrarDescription(event),
      url: event.sources[0] ?? SOURCES.registrar.url ?? undefined,
      when:
        event.time && !event.end
          ? { kind: "instant", at: zonedInstant(event.start, event.time) }
          : { kind: "days", start: event.start, end: eventEndDay(event) },
    }));
}

/** When an event starts, for the file's order (an all-day event sorts at its day's first minute). */
function startOf(event: IcsEvent): number {
  return event.when.kind === "instant"
    ? event.when.at.getTime()
    : zonedInstant(event.when.start, "00:00").getTime();
}

export interface CalendarFileInput {
  now: Date;
  /** The signed-in student's own deadlines, and nobody else's. */
  studentDeadlines: readonly StudentDeadline[];
  /** The academic calendar (default: server/content's). */
  calendar?: readonly CalendarEvent[];
}

/**
 * What the file would hold for one student at `now`: their deadlines and the Registrar's rows, in date order.
 * Empty when the window holds neither: then there is no file (see the module comment). Pure.
 */
export function calendarFileEvents(input: CalendarFileInput): IcsEvent[] {
  const range = calendarFileRange(input.now);
  return [
    ...studentDeadlineEvents(input.studentDeadlines, range),
    ...registrarEvents(range, input.calendar),
  ].sort(
    (a, b) =>
      startOf(a) - startOf(b) || a.summary.localeCompare(b.summary) || a.uid.localeCompare(b.uid),
  );
}

/**
 * The file for one student at `now`, or null when there is nothing to put in it: a calendar with no event is
 * not valid iCalendar, so none is written. Pure.
 */
export function buildCalendarFile(input: CalendarFileInput): CalendarFile | null {
  const events = calendarFileEvents(input);
  if (events.length === 0) return null;
  return {
    filename: `makeitso-deadlines-${calendarFileRange(input.now).from}.ics`,
    text: writeIcsCalendar({ prodId: PROD_ID, name: CALENDAR_FILE_NAME, stamp: input.now, events }),
    events,
  };
}

/** The signed-in student's calendar file, as of the server's `now()`; null when the window is empty. */
export async function loadCalendarFile(userId: string): Promise<CalendarFile | null> {
  return buildCalendarFile({ now: now(), studentDeadlines: await listDeadlines(userId) });
}
