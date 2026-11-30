import ICAL from "ical.js";
import { describe, expect, it } from "vitest";
import type { StudentDeadline } from "@/lib/types/plan";
import {
  buildCalendarFile,
  calendarFileEvents,
  CALENDAR_FILE_DAYS,
  CALENDAR_FILE_NAME,
  calendarFileRange,
  REGISTRAR_COPY_NOTE,
  registrarEvents,
  studentDeadlineEvents,
} from "@/server/calendar-file";
import type { IcsEvent } from "@/server/calendar-file/ics";
import {
  ACADEMIC_CALENDAR,
  eventEndDay,
  getCalendarEvent,
} from "@/server/content/academic-calendar";
import { parseIcs } from "@/server/feeds/ics";

/**
 * The calendar file's contents (server/calendar-file/index.ts), built for the Monday after Thanksgiving 2026 (the
 * week of the last Fall classes): which events are in it, how each is written, and a round trip of the whole file
 * through the app's own iCalendar parser (server/feeds/ics.ts parseIcs), which must read back the same titles,
 * instants and all-day days.
 */

const NOW = new Date("2026-11-30T12:00:00-05:00");
const RANGE = { from: "2026-11-30", to: "2027-01-28" };
const REGISTRAR_PAGES = "https://www.davidson.edu/offices-and-services/registrar/";

function deadline(id: string, over: Partial<StudentDeadline> & { dueAt: string }): StudentDeadline {
  return { id: id.padStart(24, "0"), title: `Deadline ${id}`, ...over };
}

const DEADLINES: StudentDeadline[] = [
  deadline("a1", {
    title: "Problem set 9",
    dueAt: "2026-12-04T22:00:00.000Z",
    courseCode: "CSC 221",
  }),
  deadline("a2", {
    title: "ECO 232 final paper; draft, v2",
    dueAt: "2026-12-12T04:59:00.000Z",
    courseCode: "ECO 232",
    origin: "syllabus",
    syllabusId: "5".repeat(24),
    allDay: true,
  }),
  deadline("a3", {
    title: "Lab report (Moodle)",
    dueAt: "2026-12-07T14:30:00.000Z",
    origin: "moodle",
  }),
  // Yesterday, and day 61: neither is in the file.
  deadline("a4", { title: "Already past", dueAt: "2026-11-29T22:00:00.000Z" }),
  deadline("a5", { title: "Too far ahead", dueAt: "2027-01-29T17:00:00.000Z" }),
  // The last day of the range, late in the evening Eastern (already Jan 29 in UTC).
  deadline("a6", { title: "Last day of the range", dueAt: "2027-01-29T04:30:00.000Z" }),
];

function byUid(events: readonly IcsEvent[]): Map<string, IcsEvent> {
  return new Map(events.map((event) => [event.uid, event]));
}

describe("calendarFileRange", () => {
  it("is 60 Davidson days starting today", () => {
    expect(CALENDAR_FILE_DAYS).toBe(60);
    expect(calendarFileRange(NOW)).toEqual(RANGE);
    // Late evening Eastern is still that Davidson day, whatever the UTC date says.
    expect(calendarFileRange(new Date("2026-12-01T04:30:00Z")).from).toBe("2026-11-30");
  });
});

describe("studentDeadlineEvents", () => {
  const events = byUid(studentDeadlineEvents(DEADLINES, RANGE));

  it("keeps the deadlines due on the range's days and drops the others", () => {
    expect([...events.keys()].sort()).toEqual(
      ["a1", "a2", "a3", "a6"].map((id) => `deadline-${id.padStart(24, "0")}@makeitso.invalid`),
    );
  });

  it("a timed deadline is an instant; one due on a day is all-day on its Davidson day", () => {
    expect(events.get(`deadline-${"a1".padStart(24, "0")}@makeitso.invalid`)).toEqual({
      uid: `deadline-${"a1".padStart(24, "0")}@makeitso.invalid`,
      summary: "CSC 221: Problem set 9",
      description: "Your own deadline, from your MakeItSo plan.",
      when: { kind: "instant", at: new Date("2026-12-04T22:00:00.000Z") },
    });
    // Stored as 23:59 Eastern on Dec 11 (04:59 UTC on the 12th): the Davidson day is the 11th.
    const syllabus = events.get(`deadline-${"a2".padStart(24, "0")}@makeitso.invalid`);
    expect(syllabus?.when).toEqual({ kind: "days", start: "2026-12-11", end: "2026-12-11" });
    // The title already names its course: the code is not said twice.
    expect(syllabus?.summary).toBe("ECO 232 final paper; draft, v2");
  });

  it("says where each deadline came from, and marks the AI-read ones to be checked", () => {
    const notes = [...events.values()].map((event) => event.description);
    expect(notes).toEqual([
      "Your own deadline, from your MakeItSo plan.",
      "Read from your syllabus by MakeItSo's AI and reviewed by you. Check the date against the syllabus.",
      "Imported from your Moodle calendar into your MakeItSo plan.",
      "Your own deadline, from your MakeItSo plan.",
    ]);
  });
});

describe("registrarEvents", () => {
  const events = registrarEvents(RANGE);
  const ids = events.map((event) => event.uid.replace(/^registrar-|@makeitso\.invalid$/g, ""));

  it("lists the Registrar's student-facing rows that overlap the next 60 days, exam sessions included", () => {
    expect(ids).toEqual(
      expect.arrayContaining([
        "f26-classes-resume",
        "f26-classes-end",
        "f26-withdrawal-deadline",
        "f26-reading-day",
        "f26-exam-center-1210",
        "f26-exam-center-1211",
        "f26-exam-center-1214",
        "f26-exam-center-1215",
        "f26-final-assessment",
        "f26-final-day",
        "s27-adddrop-opens",
        "s27-classes-begin",
        "s27-adddrop-week1",
        // Jan 22-29: under way on the range's last day (Jan 28).
        "s27-adddrop-week2",
        "s27-fall-incompletes",
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves out rows that ended, rows past the range, faculty-only rows and other offices' rows", () => {
    for (const id of [
      "f26-thanksgiving-break", // ended Nov 29
      "s27-drop-deadline", // Jan 29: day 61
      "f26-grades-due", // faculty
      "f26-schedule-request", // department chairs
      "f26-halls-close", // Residence Life: not a Registrar row
      "f26-winter-break-offices", // HR
    ]) {
      expect(getCalendarEvent(id), id).toBeDefined();
      expect(ids, id).not.toContain(id);
    }
    for (const id of ids) expect(getCalendarEvent(id)?.source, id).toBe("registrar");
  });

  it("an Exam Center session is an instant at 8:40 a.m. Eastern, in UTC", () => {
    const session = events.find((event) => event.uid.startsWith("registrar-f26-exam-center-1210@"));
    expect(session?.summary).toBe("Exam Center Open (Self-Scheduled Exams)");
    expect(session?.when).toEqual({ kind: "instant", at: new Date("2026-12-10T13:40:00.000Z") });
  });

  it("a row with no time is all-day, and a window is all-day with its opening time in words", () => {
    const reading = events.find((event) => event.uid.startsWith("registrar-f26-reading-day@"));
    expect(reading?.when).toEqual({ kind: "days", start: "2026-12-09", end: "2026-12-09" });
    const finals = events.find((event) => event.uid.startsWith("registrar-f26-final-assessment@"));
    expect(finals?.when).toEqual({ kind: "days", start: "2026-12-10", end: "2026-12-15" });
    const week1 = events.find((event) => event.uid.startsWith("registrar-s27-adddrop-week1@"));
    expect(week1?.when).toEqual({ kind: "days", start: "2027-01-19", end: "2027-01-22" });
    expect(week1?.description).toContain("Starts at 7:00 AM Eastern on the first day.");
    expect(reading?.description).not.toContain("Starts at");
  });

  it("every description carries the row's own Registrar page, when it was checked, and the unofficial note", () => {
    expect(events.length).toBeGreaterThanOrEqual(15);
    for (const event of events) {
      const row = getCalendarEvent(event.uid.replace(/^registrar-|@makeitso\.invalid$/g, ""));
      const page = row?.sources[0] ?? "";
      expect(page.startsWith("https://")).toBe(true);
      expect(event.url, event.uid).toBe(page);
      expect(event.description, event.uid).toContain(
        `Source: ${page} (Registrar; checked by MakeItSo on Sep 30, 2026)`,
      );
      expect(event.description, event.uid).toContain(REGISTRAR_COPY_NOTE);
      expect(event.description?.startsWith(row?.description ?? "\u0000"), event.uid).toBe(true);
      // Every further page a row cites is listed too.
      for (const url of row?.sources.slice(1) ?? []) {
        expect(event.description, event.uid).toContain(`Also cited: ${url}`);
      }
    }
    const fromCalendarPage = events.filter((event) => event.url?.startsWith(REGISTRAR_PAGES));
    expect(fromCalendarPage.length).toBeGreaterThanOrEqual(14);
  });

  it("says who a row is for", () => {
    const session = events.find((event) => event.uid.startsWith("registrar-f26-exam-center-1211@"));
    expect(session?.description).toContain("For: Students with self-scheduled exams");
  });
});

/** The file for a window that holds something (the helper fails the test when there is none). */
function built(input: Parameters<typeof buildCalendarFile>[0]) {
  const file = buildCalendarFile(input);
  if (!file) throw new Error("expected a calendar file, got none");
  return file;
}

describe("buildCalendarFile", () => {
  const file = built({ now: NOW, studentDeadlines: DEADLINES });

  it("names the file after the day and the calendar after what it is", () => {
    expect(file.filename).toBe("makeitso-deadlines-2026-11-30.ics");
    expect(file.text).toContain(`X-WR-CALNAME:${CALENDAR_FILE_NAME}\r\n`);
    expect(CALENDAR_FILE_NAME).toMatch(/unofficial/);
  });

  it("orders the student's and the Registrar's events together by date", () => {
    const summaries = file.events.map((event) => event.summary);
    expect(summaries.slice(0, 4)).toEqual([
      "Classes Resume After Thanksgiving",
      "CSC 221: Problem set 9",
      "Lab report (Moodle)",
      "Fall Semester Classes End",
    ]);
    expect(file.events).toHaveLength(4 + registrarEvents(RANGE).length);
  });

  it("has no recurrence rule, no class meeting and no time zone to resolve", () => {
    expect(file.text).not.toMatch(/RRULE|RDATE|EXDATE|TZID|VTIMEZONE|VALARM/);
    // DATE-TIME values are UTC, all of them.
    const dateTimes = [...file.text.matchAll(/^(?:DTSTART|DTEND|DTSTAMP):(.+)\r$/gm)].map(
      (match) => match[1],
    );
    expect(dateTimes.length).toBeGreaterThan(file.events.length);
    for (const value of dateTimes) expect(value).toMatch(/^\d{8}T\d{6}Z$/);
  });

  it("keeps UIDs stable from one download to the next (only DTSTAMP moves)", () => {
    const later = built({
      now: new Date("2026-12-01T09:00:00-05:00"),
      studentDeadlines: DEADLINES,
    });
    const before = new Set(file.events.map((event) => event.uid));
    const shared = later.events.filter((event) => before.has(event.uid));
    // Everything still ahead on Dec 1 has the UID it had on Nov 30.
    expect(shared.length).toBeGreaterThanOrEqual(file.events.length - 1);
    for (const event of shared) {
      expect(event).toEqual(file.events.find((other) => other.uid === event.uid));
    }
    expect(later.text).toContain("DTSTAMP:20261201T140000Z");
    expect(file.text).toContain("DTSTAMP:20261130T170000Z");
  });

  it("never says or implies that Davidson runs MakeItSo", () => {
    expect(file.text).not.toMatch(/official (?:Davidson|college) calendar/i);
    expect(file.text).not.toMatch(/PRODID:[^\r]*Davidson/i);
    expect(file.text).not.toMatch(/UID:[^\r]*davidson\.edu/i);
  });

  it("with no deadlines and no rows there is no file: a calendar with no event is not valid iCalendar", () => {
    // RFC 5545 section 3.6: "at least one calendar component".
    expect(calendarFileEvents({ now: NOW, studentDeadlines: [], calendar: [] })).toEqual([]);
    expect(buildCalendarFile({ now: NOW, studentDeadlines: [], calendar: [] })).toBeNull();
  });

  it("the day after the curated calendar's last row, a student with no deadlines gets no file", () => {
    const lastDay = ACADEMIC_CALENDAR.filter((event) => event.source === "registrar")
      .map((event) => eventEndDay(event))
      .sort()
      .at(-1);
    expect(lastDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const dayAfter = new Date(Date.parse(`${lastDay}T12:00:00-04:00`) + 2 * 86_400_000);
    expect(buildCalendarFile({ now: dayAfter, studentDeadlines: [] })).toBeNull();
    // One deadline of the student's own in the window is enough for a valid file.
    const withOne = built({
      now: dayAfter,
      studentDeadlines: [
        deadline("b1", {
          title: "Summer reading",
          dueAt: new Date(dayAfter.getTime() + 3 * 86_400_000).toISOString(),
        }),
      ],
    });
    expect(withOne.events.map((event) => event.summary)).toEqual(["Summer reading"]);
    expect(
      new ICAL.Component(ICAL.parse(withOne.text)).getAllSubcomponents("vevent"),
    ).toHaveLength(1);
  });

  it("round-trips through the feed parser: same titles, instants, all-day days and ids", () => {
    const { items, skipped, capped } = parseIcs(file.text, {
      // Any feed source that may link www.davidson.edu: the parser keeps only allow-listed links.
      source: "davidson-news",
      channel: "events",
      now: NOW,
      timeZone: "America/New_York",
      fallbackUrl: "https://www.davidson.edu/news",
    });
    expect([skipped, capped]).toEqual([0, 0]);
    expect(items).toHaveLength(file.events.length);
    const parsed = new Map(items.map((item) => [item.externalId, item]));
    for (const event of file.events) {
      const item = parsed.get(event.uid);
      expect(item, event.uid).toBeDefined();
      expect(item?.title, event.uid).toBe(event.summary);
      if (event.when.kind === "instant") {
        expect(item?.allDay, event.uid).toBe(false);
        expect(item?.startsAt?.toISOString(), event.uid).toBe(event.when.at.toISOString());
        // No DTEND: the parser reads a zero-length event, which it files as a deadline.
        expect(item?.endsAt?.toISOString(), event.uid).toBe(event.when.at.toISOString());
        expect(item?.kind, event.uid).toBe("deadline");
      } else {
        expect(item?.allDay, event.uid).toBe(true);
        // Midnight Eastern of the first day, and of the day after the last (Eastern Standard Time here: -05:00).
        expect(item?.startsAt?.toISOString(), event.uid).toBe(
          new Date(`${event.when.start}T00:00:00-05:00`).toISOString(),
        );
        const dayAfter = new Date(Date.parse(`${event.when.end}T00:00:00Z`) + 86_400_000)
          .toISOString()
          .slice(0, 10);
        expect(item?.endsAt?.toISOString(), event.uid).toBe(
          new Date(`${dayAfter}T00:00:00-05:00`).toISOString(),
        );
      }
      // A Registrar event links its own page; the student's own deadlines have no link of their own.
      expect(item?.url, event.uid).toBe(event.url ?? "https://www.davidson.edu/news");
    }
    // The escaped title came back whole.
    expect(items.map((item) => item.title)).toContain("ECO 232 final paper; draft, v2");
  });

  it("round-trips every description through ical.js, source link included", () => {
    const root = new ICAL.Component(ICAL.parse(file.text));
    const vevents = root.getAllSubcomponents("vevent");
    expect(vevents).toHaveLength(file.events.length);
    for (const [index, vevent] of vevents.entries()) {
      const event = file.events[index];
      expect(vevent.getFirstPropertyValue("uid")).toBe(event?.uid);
      expect(vevent.getFirstPropertyValue("description")).toBe(event?.description);
      expect(vevent.getFirstPropertyValue("url") ?? undefined).toBe(event?.url);
      expect(vevent.getFirstPropertyValue("transp")).toBe("TRANSPARENT");
    }
  });

  it("covers every calendar row the same way on any day of the year (no row breaks the writer)", () => {
    for (const start of ["2026-08-15", "2026-10-15", "2026-12-15", "2027-02-15", "2027-04-15"]) {
      const made = built({
        now: new Date(`${start}T12:00:00Z`),
        studentDeadlines: [],
        calendar: ACADEMIC_CALENDAR,
      });
      const root = new ICAL.Component(ICAL.parse(made.text));
      expect(made.events.length).toBeGreaterThan(0);
      expect(root.getAllSubcomponents("vevent")).toHaveLength(made.events.length);
    }
  });
});
