import ICAL from "ical.js";
import mongoose from "mongoose";
import type { Session } from "next-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertStudent, setNow, withPlanDb } from "../plan/helpers";
import { sessionFor, stubAuthEnv } from "../w3/helpers";
import { GET as downloadCalendar } from "@/app/api/plan/calendar/route";
import { calendarFileApi } from "@/lib/api/calendar-file";
import { specFor } from "@/lib/api/registry";
import { REGISTRAR_COPY_NOTE } from "@/server/calendar-file";
import { addDeadline, addItem } from "@/server/plan";

/**
 * GET /api/plan/calendar (app/api/plan/calendar/route.ts) against an in-memory database: signed-in students only,
 * a text/calendar download that is never cached, and only the signed-in student's own deadlines, whatever the
 * request asks for. The real session code runs; only NextAuth's cookie decoding is replaced (as in tests/w3).
 */

const auth = vi.hoisted(() => ({ session: null as Session | null }));
vi.mock("next-auth", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getServerSession: async () => auth.session,
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));

withPlanDb();

beforeEach(() => {
  auth.session = null;
  stubAuthEnv();
});

const ORIGIN = "http://localhost";

function get(path = "/api/plan/calendar", method = "GET"): Promise<Response> {
  return downloadCalendar(new Request(`${ORIGIN}${path}`, { method }));
}

async function student(name: string): Promise<string> {
  return insertStudent({
    email: `${name}-${new mongoose.Types.ObjectId().toHexString()}@davidson.edu`,
  });
}

async function signInAs(id: string): Promise<void> {
  auth.session = await sessionFor({ id, email: "x@davidson.edu", name: "Sam Student" });
}

function summaries(text: string): string[] {
  return new ICAL.Component(ICAL.parse(text))
    .getAllSubcomponents("vevent")
    .map((vevent) => String(vevent.getFirstPropertyValue("summary")));
}

describe("GET /api/plan/calendar", () => {
  it("is a signed-in route in the registry, with no body and no parameters", () => {
    expect(calendarFileApi.download).toMatchObject({
      method: "GET",
      path: "/api/plan/calendar",
      auth: "user",
    });
    expect(specFor("GET", "/api/plan/calendar")).toBe(calendarFileApi.download);
    expect("query" in calendarFileApi.download).toBe(false);
    expect("params" in calendarFileApi.download).toBe(false);
  });

  it("answers 401 to a signed-out visitor, with nothing of the calendar in the body", async () => {
    const res = await get();
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.text()).not.toContain("VCALENDAR");
  });

  it("refuses other methods", async () => {
    await signInAs(await student("methods"));
    const res = await get("/api/plan/calendar", "POST");
    expect(res.status).toBe(405);
  });

  it("sends the file as a text/calendar attachment that is never cached", async () => {
    const id = await student("download");
    await signInAs(id);
    await addDeadline(id, { title: "Essay draft", dueAt: "2026-10-05T21:00:00.000Z" });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8; method=PUBLISH");
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="makeitso-deadlines-2026-09-30.ics"',
    );
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const text = await res.text();
    expect(text.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(summaries(text)).toContain("Essay draft");
    // The Registrar's rows of the fixtures' autumn are there too, each with its source and the unofficial note.
    expect(summaries(text)).toContain("WebTree Closes (Spring 2027 Preferences Due)");
    expect(text.replace(/\r\n /g, "")).toContain(REGISTRAR_COPY_NOTE.replace(/,/g, "\\,"));
  });

  it("never includes another student's deadlines", async () => {
    const [mine, theirs] = await Promise.all([student("mine"), student("theirs")]);
    await addDeadline(mine, { title: "My lab report", dueAt: "2026-10-06T21:00:00.000Z" });
    await addDeadline(theirs, { title: "Their private essay", dueAt: "2026-10-06T21:00:00.000Z" });
    await addDeadline(theirs, {
      title: "Their second deadline",
      dueAt: "2026-10-09T15:00:00.000Z",
    });

    await signInAs(mine);
    // Nothing in the request can point the route at someone else: unknown parameters are not read.
    for (const path of [
      "/api/plan/calendar",
      `/api/plan/calendar?userId=${theirs}`,
      `/api/plan/calendar?user=${theirs}&id=${theirs}`,
    ]) {
      const text = await (await get(path)).text();
      expect(summaries(text), path).toContain("My lab report");
      expect(text, path).not.toContain("Their");
      expect(text, path).not.toContain(theirs);
    }

    await signInAs(theirs);
    const other = await (await get()).text();
    expect(summaries(other)).toEqual(
      expect.arrayContaining(["Their private essay", "Their second deadline"]),
    );
    expect(other).not.toContain("My lab report");
  });

  it("a student with no plan still gets the Registrar's dates, and nobody's deadlines", async () => {
    const [empty, busy] = await Promise.all([student("empty"), student("busy")]);
    await addDeadline(busy, { title: "Busy student's quiz", dueAt: "2026-10-06T21:00:00.000Z" });
    await signInAs(empty);
    const text = await (await get()).text();
    const titles = summaries(text);
    expect(titles.length).toBeGreaterThan(3);
    expect(text).not.toContain("deadline-");
    expect(titles).not.toContain("Busy student's quiz");
  });

  it("has the student's deadlines but never their class meetings", async () => {
    const id = await student("classes");
    await signInAs(id);
    // A registered section that meets three times a week: none of its meetings is an event.
    const { item } = await addItem(id, {
      termCode: "202601",
      courseCode: "CSC 221",
      crn: "10144",
      status: "in-progress",
      passFail: false,
      source: "catalog",
    });
    expect(item.crn).toBe("10144");
    await addDeadline(id, {
      title: "Problem set 4",
      dueAt: "2026-10-02T21:00:00.000Z",
      courseCode: "CSC 221",
    });
    const text = await (await get()).text();
    const titles = summaries(text);
    expect(titles.filter((title) => /CSC 221/.test(title))).toEqual(["CSC 221: Problem set 4"]);
    expect(titles).not.toContain(item.title);
    expect(text).not.toMatch(/RRULE|RDATE|EXDATE/);
  });

  it("answers 404, never an empty calendar, once the next 60 days hold nothing", async () => {
    // After the curated academic calendar's last row (Aug 10, 2027), for a student with no deadlines.
    setNow("2027-08-20T12:00:00-04:00");
    const id = await student("nothing-ahead");
    await signInAs(id);
    const res = await get();
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("content-disposition")).toBeNull();
    const body = await res.text();
    expect(body).not.toContain("VCALENDAR");
    expect(JSON.parse(body)).toEqual({
      error: {
        code: "not_found",
        message:
          "Nothing to download: no deadlines of yours and no Registrar dates in the next 60 days.",
      },
    });

    // A deadline of the student's own in the window brings the file back.
    await addDeadline(id, { title: "Summer reading", dueAt: "2027-08-25T21:00:00.000Z" });
    const again = await get();
    expect(again.status).toBe(200);
    expect(summaries(await again.text())).toEqual(["Summer reading"]);
  });

  it("in exam week it carries the Exam Center sessions and the Reading Day", async () => {
    setNow("2026-11-30T12:00:00-05:00");
    const id = await student("exams");
    await signInAs(id);
    const res = await get();
    expect(res.headers.get("content-disposition")).toContain("makeitso-deadlines-2026-11-30.ics");
    const text = await res.text();
    const titles = summaries(text);
    expect(
      titles.filter((title) => title === "Exam Center Open (Self-Scheduled Exams)"),
    ).toHaveLength(4);
    expect(titles).toContain("Reading and Reflection Day");
    expect(text).toContain("DTSTART:20261210T134000Z");
  });
});
