import "server-only";

/**
 * A small iCalendar (RFC 5545) writer for the calendar file (server/calendar-file/index.ts). It writes only what
 * that file needs, and writes it strictly, so Outlook, Google Calendar and Apple Calendar all import it:
 *
 *   - one VCALENDAR (VERSION 2.0, PRODID, CALSCALE GREGORIAN, METHOD PUBLISH) of VEVENTs, lines ending CRLF;
 *   - an all-day event is DATE values (DTSTART;VALUE=DATE and an exclusive DTEND;VALUE=DATE, the day after the
 *     last day); a timed event is ONE instant in UTC ("20261210T134000Z": no TZID, no VTIMEZONE, so no client has
 *     to know America/New_York) with no DTEND: a deadline or an opening time has no length;
 *   - never a recurrence rule (RRULE, RDATE, EXDATE): every event is written out on its own date;
 *   - TEXT values (SUMMARY, DESCRIPTION, the calendar's name) are escaped per §3.3.11: backslash, semicolon and
 *     comma get a backslash, a line break becomes "\n", and other control characters are dropped. URL is a URI
 *     value and is not escaped (§3.3.13);
 *   - content lines are folded at 75 octets (§3.1): a line break plus ONE space, the space counting toward the
 *     next line's 75, and never inside a UTF-8 sequence, so a parser that unfolds bytes or characters gets the
 *     same text back;
 *   - events are TRANSP:TRANSPARENT: a deadline never marks the student as busy.
 *
 * Pure: no clock, no database. Reading iCalendar is server/feeds/ics.ts (ical.js); tests/calendar-file round-trip
 * this writer through that parser.
 */

/** When an event falls: whole Davidson days (`end` inclusive), or one instant. */
export type IcsWhen = { kind: "days"; start: string; end: string } | { kind: "instant"; at: Date };

export interface IcsEvent {
  /** Stable across downloads: importing the file twice updates an event instead of duplicating it. */
  uid: string;
  summary: string;
  description?: string;
  /** An absolute https URL (the event's source page). */
  url?: string;
  when: IcsWhen;
}

export interface IcsCalendar {
  /** "-//MakeItSo//Calendar file//EN". */
  prodId: string;
  /** The calendar's display name (X-WR-CALNAME: what a client offers as the new calendar's name). */
  name: string;
  /** DTSTAMP of every event: when the file was made. */
  stamp: Date;
  events: readonly IcsEvent[];
}

export const ICS_LINE_OCTETS = 75;
const CRLF = "\r\n";

/** Line breaks as "\n"; every other C0 control character and DEL removed (a tab becomes a space). */
function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "");
}

/** A TEXT value (RFC 5545 §3.3.11): "Lab 3; due, 5pm" → "Lab 3\; due\, 5pm". */
export function escapeIcsText(text: string): string {
  return cleanText(text)
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * One content line folded to at most 75 octets per physical line (§3.1), without its final CRLF. Characters are
 * kept whole: a fold never lands inside a UTF-8 sequence or a surrogate pair.
 */
export function foldIcsLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let octets = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char, "utf8");
    if (octets + size > ICS_LINE_OCTETS) {
      parts.push(current);
      // The continuation line starts with the fold's one space, which counts toward its 75 octets.
      current = " ";
      octets = 1;
    }
    current += char;
    octets += size;
  }
  parts.push(current);
  return parts.join(CRLF);
}

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

/** An instant as a UTC DATE-TIME: "20261210T134000Z". */
export function icsUtc(at: Date): string {
  if (Number.isNaN(at.getTime())) throw new RangeError("Not a date");
  return (
    `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}` +
    `T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}${pad(at.getUTCSeconds())}Z`
  );
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar day as a DATE value: "2026-12-09" → "20261209". */
export function icsDate(day: string): string {
  const match = DAY.exec(day);
  const ms = Date.parse(`${day}T00:00:00Z`);
  if (!match || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== day) {
    throw new RangeError(`Not a date: ${JSON.stringify(day)}`);
  }
  return `${match[1]}${match[2]}${match[3]}`;
}

/** The day after `day` (DTEND of an all-day event is exclusive). */
function dayAfter(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

function eventLines(event: IcsEvent, stamp: string): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${escapeIcsText(event.uid)}`, `DTSTAMP:${stamp}`];
  if (event.when.kind === "days") {
    if (event.when.end < event.when.start) throw new RangeError("An event ends before it starts");
    lines.push(
      `DTSTART;VALUE=DATE:${icsDate(event.when.start)}`,
      `DTEND;VALUE=DATE:${icsDate(dayAfter(event.when.end))}`,
    );
  } else {
    lines.push(`DTSTART:${icsUtc(event.when.at)}`);
  }
  lines.push(`SUMMARY:${escapeIcsText(event.summary)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.url) {
    // A URI value is written as it is: only a real https URL, with nothing that could start another line.
    const url = new URL(event.url);
    if (url.protocol !== "https:") throw new RangeError("An event URL must be https");
    lines.push(`URL:${url.toString()}`);
  }
  lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  return lines;
}

/** The whole file, folded, every line ending CRLF (the last one too). */
export function writeIcsCalendar(calendar: IcsCalendar): string {
  const stamp = icsUtc(calendar.stamp);
  const seen = new Set<string>();
  for (const event of calendar.events) {
    if (seen.has(event.uid)) throw new Error(`Duplicate event UID: ${event.uid}`);
    seen.add(event.uid);
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${escapeIcsText(calendar.prodId)}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendar.name)}`,
    ...calendar.events.flatMap((event) => eventLines(event, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map((line) => foldIcsLine(line) + CRLF).join("");
}
