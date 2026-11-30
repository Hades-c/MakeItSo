import ICAL from "ical.js";
import { describe, expect, it } from "vitest";
import {
  escapeIcsText,
  foldIcsLine,
  ICS_LINE_OCTETS,
  icsDate,
  icsUtc,
  writeIcsCalendar,
  type IcsEvent,
} from "@/server/calendar-file/ics";

/**
 * The iCalendar writer (server/calendar-file/ics.ts), rule by rule: RFC 5545 TEXT escaping, 75-octet folding that
 * keeps characters whole, DATE and UTC values, stable structure, and nothing a calendar client would have to
 * guess (no time zone names, no recurrence).
 */

const STAMP = new Date("2026-11-30T17:00:00Z");

function write(events: IcsEvent[], name = "Test calendar"): string {
  return writeIcsCalendar({ prodId: "-//MakeItSo tests//EN", name, stamp: STAMP, events });
}

/** The physical lines of a file (without their CRLF). */
function physicalLines(text: string): string[] {
  expect(text.endsWith("\r\n")).toBe(true);
  return text.slice(0, -2).split("\r\n");
}

describe("escapeIcsText", () => {
  it("escapes backslash, semicolon, comma and line breaks, in that order", () => {
    expect(escapeIcsText("Lab 3; due, 5pm")).toBe("Lab 3\\; due\\, 5pm");
    expect(escapeIcsText("a\\b")).toBe("a\\\\b");
    expect(escapeIcsText("one\ntwo\r\nthree\rfour")).toBe("one\\ntwo\\nthree\\nfour");
    // A backslash before a comma stays a backslash and a comma.
    expect(escapeIcsText("\\,")).toBe("\\\\\\,");
  });

  it("drops control characters that could break a content line, and keeps colons and quotes", () => {
    expect(escapeIcsText("a\u0000b\u0007c\u001fd\u007fe")).toBe("abcde");
    expect(escapeIcsText("tab\there")).toBe("tab here");
    expect(escapeIcsText('He said: "8:40 a.m."')).toBe('He said: "8:40 a.m."');
  });
});

describe("foldIcsLine", () => {
  it("leaves a line of 75 octets alone and folds the 76th onto a line that starts with one space", () => {
    const exact = "X".repeat(ICS_LINE_OCTETS);
    expect(foldIcsLine(exact)).toBe(exact);
    expect(foldIcsLine(`${exact}Y`)).toBe(`${exact}\r\n Y`);
  });

  it("counts the continuation's leading space toward its 75 octets", () => {
    const folded = foldIcsLine("A".repeat(200)).split("\r\n");
    expect(folded.map((line) => line.length)).toEqual([75, 75, 52]);
    expect(folded.slice(1).every((line) => line.startsWith(" "))).toBe(true);
    expect(folded.map((line, i) => (i === 0 ? line : line.slice(1))).join("")).toBe(
      "A".repeat(200),
    );
  });

  it("counts octets, not characters, and never splits a UTF-8 sequence or a surrogate pair", () => {
    // 74 ASCII octets, then a 2-octet "é": it does not fit in the first line.
    const accent = `${"a".repeat(74)}é`;
    expect(foldIcsLine(accent)).toBe(`${"a".repeat(74)}\r\n é`);
    const mixed = `SUMMARY:${"Café ☕ 📅 ".repeat(30)}`;
    for (const line of foldIcsLine(mixed).split("\r\n")) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(ICS_LINE_OCTETS);
      // Every physical line is valid UTF-8 on its own, with no lone surrogate.
      expect(Buffer.from(line, "utf8").toString("utf8")).toBe(line);
      expect(line.isWellFormed()).toBe(true);
    }
    expect(foldIcsLine(mixed).replace(/\r\n /g, "")).toBe(mixed);
  });
});

describe("icsUtc and icsDate", () => {
  it("writes an instant in UTC and a day as a DATE", () => {
    expect(icsUtc(new Date("2026-12-10T08:40:00-05:00"))).toBe("20261210T134000Z");
    expect(icsUtc(new Date("2026-10-08T23:59:00-04:00"))).toBe("20261009T035900Z");
    expect(icsDate("2026-12-09")).toBe("20261209");
  });

  it("refuses what is not a date", () => {
    expect(() => icsUtc(new Date("nope"))).toThrow(RangeError);
    expect(() => icsDate("2026-02-30")).toThrow(RangeError);
    expect(() => icsDate("20261209")).toThrow(RangeError);
  });
});

describe("writeIcsCalendar", () => {
  const events: IcsEvent[] = [
    {
      uid: "day@example.invalid",
      summary: "Reading and Reflection Day",
      when: { kind: "days", start: "2026-12-09", end: "2026-12-09" },
    },
    {
      uid: "span@example.invalid",
      summary: "Final Assessment Period",
      when: { kind: "days", start: "2026-12-10", end: "2026-12-15" },
    },
    {
      uid: "instant@example.invalid",
      summary: "Essay; draft, v2",
      description: "Line one\nLine two, with a comma; and a semicolon \\ and a backslash",
      url: "https://www.davidson.edu/offices-and-services/registrar/academic-calendars/2026-2027",
      when: { kind: "instant", at: new Date("2026-12-10T08:40:00-05:00") },
    },
  ];

  it("writes one VCALENDAR with the exact lines a client needs", () => {
    const lines = physicalLines(write(events.slice(0, 2)));
    expect(lines).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//MakeItSo tests//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Test calendar",
      "BEGIN:VEVENT",
      "UID:day@example.invalid",
      "DTSTAMP:20261130T170000Z",
      "DTSTART;VALUE=DATE:20261209",
      // DTEND is exclusive: a one-day event ends on the next day.
      "DTEND;VALUE=DATE:20261210",
      "SUMMARY:Reading and Reflection Day",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:span@example.invalid",
      "DTSTAMP:20261130T170000Z",
      "DTSTART;VALUE=DATE:20261210",
      "DTEND;VALUE=DATE:20261216",
      "SUMMARY:Final Assessment Period",
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
      "END:VCALENDAR",
    ]);
  });

  it("ends every line with CRLF, keeps every line within 75 octets and uses no bare line break", () => {
    const text = write(events);
    expect(text.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const line of physicalLines(text)) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(ICS_LINE_OCTETS);
    }
  });

  it("a timed event is one UTC instant: no DTEND, no TZID, no VTIMEZONE", () => {
    const text = write(events);
    expect(text).toContain("DTSTART:20261210T134000Z\r\n");
    expect(text).not.toMatch(/TZID|VTIMEZONE|DURATION/);
    const vevent = text.slice(text.indexOf("UID:instant@"), text.lastIndexOf("END:VEVENT"));
    expect(vevent).not.toContain("DTEND");
  });

  it("never writes a recurrence rule or an alarm", () => {
    expect(write(events)).not.toMatch(/RRULE|RDATE|EXDATE|RECURRENCE-ID|VALARM/);
  });

  it("round-trips text through ical.js exactly (escaping and folding undone)", () => {
    const long = `${"A long title that has to be folded more than once, with commas; semicolons and a café ☕. ".repeat(3)}End`;
    const text = write([
      {
        uid: "text@example.invalid",
        summary: long,
        description: "First line\nSecond line: a \\ backslash, a comma; a semicolon\n\nLast line",
        url: "https://www.davidson.edu/a/very/long/path/that/also/needs/folding/because/it/is/long?x=1,2;y=3",
        when: { kind: "instant", at: new Date("2026-12-01T22:00:00Z") },
      },
    ]);
    const root = new ICAL.Component(ICAL.parse(text));
    expect(root.getFirstPropertyValue("x-wr-calname")).toBe("Test calendar");
    const vevent = root.getFirstSubcomponent("vevent");
    expect(vevent?.getFirstPropertyValue("summary")).toBe(long);
    expect(vevent?.getFirstPropertyValue("description")).toBe(
      "First line\nSecond line: a \\ backslash, a comma; a semicolon\n\nLast line",
    );
    expect(vevent?.getFirstPropertyValue("url")).toBe(
      "https://www.davidson.edu/a/very/long/path/that/also/needs/folding/because/it/is/long?x=1,2;y=3",
    );
    expect(String(vevent?.getFirstPropertyValue("dtstart"))).toBe("2026-12-01T22:00:00Z");
  });

  it("a hostile title cannot start a line of its own", () => {
    const text = write([
      {
        uid: "inject@example.invalid",
        summary: "Quiz\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:Injected",
        when: { kind: "days", start: "2026-12-01", end: "2026-12-01" },
      },
    ]);
    const lines = physicalLines(text);
    expect(lines.filter((line) => line === "BEGIN:VEVENT")).toHaveLength(1);
    expect(lines.filter((line) => line === "END:VEVENT")).toHaveLength(1);
    expect(lines.filter((line) => line.startsWith("SUMMARY:"))).toHaveLength(1);
    const root = new ICAL.Component(ICAL.parse(text));
    expect(root.getAllSubcomponents("vevent")).toHaveLength(1);
    expect(root.getFirstSubcomponent("vevent")?.getFirstPropertyValue("summary")).toBe(
      "Quiz\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:Injected",
    );
  });

  it("refuses a duplicate UID, a URL that is not https and an event that ends before it starts", () => {
    const day: IcsEvent = {
      uid: "a@example.invalid",
      summary: "A",
      when: { kind: "days", start: "2026-12-01", end: "2026-12-01" },
    };
    expect(() => write([day, { ...day }])).toThrow(/Duplicate/);
    expect(() => write([{ ...day, url: "http://www.davidson.edu/" }])).toThrow(/https/);
    expect(() => write([{ ...day, url: "javascript:alert(1)" }])).toThrow();
    expect(() =>
      write([{ ...day, when: { kind: "days", start: "2026-12-02", end: "2026-12-01" } }]),
    ).toThrow(/ends before/);
  });

  it("an empty calendar is still a valid file", () => {
    const root = new ICAL.Component(ICAL.parse(write([])));
    expect(root.getAllSubcomponents("vevent")).toEqual([]);
  });
});
