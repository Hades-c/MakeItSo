import { describe, expect, it } from "vitest";
import {
  describeSource,
  formatCheckedDate,
  formatMoment,
  sourceRows,
  statusWords,
} from "@/app/(marketing)/sources/_lib/rows";
import { getFlags, type Flags } from "@/lib/flags";
import { SOURCE_IDS, SOURCES, SYNCED_SOURCE_IDS, type SourceId } from "@/lib/sources";
import type { SourceStatus } from "@/server/sync";

/** /sources, part 1 (app/(marketing)/sources/_lib/rows.ts): one truthful row per source whose feature is on. */

const ALL_ON: Flags = { ...getFlags({}), rmpSummaries: false };
const TZ = "America/New_York";

function synced(id: SourceStatus["id"], patch: Partial<SourceStatus> = {}): SourceStatus {
  return {
    id,
    label: SOURCES[id].label,
    lastSync: new Date("2026-09-30T13:05:00Z"),
    lastAttemptAt: new Date("2026-09-30T13:05:00Z"),
    status: "ok",
    count: 10,
    error: null,
    ...patch,
  };
}

describe("sourceRows", () => {
  it("has one row per source, in registry order, each with every answer filled in", () => {
    const rows = sourceRows(ALL_ON, []);
    expect(rows.map((row) => row.id)).toEqual([...SOURCE_IDS]);
    for (const row of rows) {
      for (const text of [row.method, row.what, row.how, row.cadence]) {
        expect(text.trim().length, `${row.id}`).toBeGreaterThan(3);
        // Plain sentences: no dashes standing in for punctuation, no markup.
        expect(text, row.id).not.toMatch(/[—<>]/);
      }
    }
  });

  it("says how each kind of source is obtained", () => {
    const method = (id: SourceId) => describeSource(id).method;
    expect(method("course-schedule")).toBe("Public API");
    expect(method("catalog")).toBe("Public API");
    expect(method("wildcatsync")).toBe("Public feed");
    expect(method("registrar")).toBe("Hand-checked pages");
    expect(method("matthews-center")).toBe("Hand-checked pages");
    expect(method("handshake")).toBe("Link only");
    expect(method("my-plan")).toBe("Typed by the student");
    expect(method("ai")).toBe("AI-generated");
    // Not every "api" or "feed" is public: the row must not call these two a public API or a public feed.
    expect(method("ratemyprofessors")).not.toMatch(/public (api|feed)/i);
    expect(method("ratemyprofessors")).toMatch(/not a published API/);
    expect(method("course-site")).toMatch(/student’s own/);
    // Link-only sources read nothing.
    for (const id of ["handshake", "davidson-one", "athletics"] as const) {
      expect(describeSource(id).how).toMatch(/reads nothing/);
    }
  });

  it("never lists a source whose feature flag is off", () => {
    const ids = (flags: Flags) => sourceRows(flags, []).map((row) => row.id);
    expect(ids({ ...ALL_ON, rmp: false })).not.toContain("ratemyprofessors");
    expect(ids({ ...ALL_ON, moodle: false })).not.toContain("course-site");
    expect(ids({ ...ALL_ON, ai: false })).not.toContain("ai");
    const withoutEvents = ids({ ...ALL_ON, events: false });
    for (const id of [
      "wildcatsync",
      "hurt-hub",
      "library",
      "davidsonian",
      "events-digest",
      "davidson-news",
    ]) {
      expect(withoutEvents).not.toContain(id);
    }
    // What no flag switches off is always listed.
    const everythingOff: Flags = {
      careers: false,
      events: false,
      alumni: false,
      alumniPreview: false,
      ai: false,
      moodle: false,
      rmp: false,
      rmpSummaries: false,
      roadmap: false,
    };
    expect(ids(everythingOff)).toEqual([
      "course-schedule",
      "catalog",
      "registrar",
      "matthews-center",
      "hurt-hub-programs",
      "davidson-offices",
      "handshake",
      "davidson-one",
      "athletics",
      "my-plan",
    ]);
  });

  it("gives each row the status its kind has", () => {
    const rows = sourceRows(ALL_ON, [
      synced("course-schedule"),
      synced("wildcatsync", { status: "stale" }),
      synced("catalog", { status: "error", lastSync: null }),
    ]);
    const status = (id: SourceId) => rows.find((row) => row.id === id)!.status;
    expect(status("course-schedule")).toEqual({
      kind: "synced",
      state: "ok",
      lastSync: new Date("2026-09-30T13:05:00Z"),
    });
    expect(status("wildcatsync")).toMatchObject({ kind: "synced", state: "stale" });
    expect(status("catalog")).toEqual({ kind: "synced", state: "error", lastSync: null });
    // No row yet is not a failure.
    expect(status("hurt-hub")).toEqual({ kind: "not-synced" });
    // Moodle syncs per student.
    expect(status("course-site")).toEqual({ kind: "per-student" });
    // Hand-checked content and links carry the day they were checked.
    for (const id of [
      "registrar",
      "matthews-center",
      "hurt-hub-programs",
      "davidson-offices",
      "handshake",
      "davidson-one",
      "athletics",
    ] as const) {
      const s = status(id);
      expect(s.kind, id).toBe("checked");
      expect(s.kind === "checked" ? s.date : null, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(status("my-plan")).toEqual({ kind: "none" });
    expect(status("ai")).toEqual({ kind: "none" });
  });

  it("marks every synced row unavailable when the statuses could not be read, and nothing else", () => {
    const rows = sourceRows(ALL_ON, null);
    for (const row of rows) {
      const shared = (SYNCED_SOURCE_IDS as readonly string[]).includes(row.id);
      if (shared && row.id !== "course-site") {
        expect(row.status, row.id).toEqual({ kind: "unavailable" });
      } else {
        expect(row.status.kind, row.id).not.toBe("unavailable");
      }
    }
  });
});

describe("statusWords", () => {
  it("says the last successful sync with its year and zone", () => {
    expect(
      statusWords({ kind: "synced", state: "ok", lastSync: new Date("2026-09-30T13:05:00Z") }, TZ),
    ).toEqual({
      label: "Last successful sync",
      value: "Sep 30, 2026, 9:05 AM EDT",
      problem: false,
    });
  });

  it("says in words when a source is out of date, failing or has never synced", () => {
    const at = new Date("2026-09-28T13:05:00Z");
    expect(statusWords({ kind: "synced", state: "stale", lastSync: at }, TZ)).toEqual({
      label: "Last successful sync",
      value: "Sep 28, 2026, 9:05 AM EDT. Out of date.",
      problem: true,
    });
    expect(statusWords({ kind: "synced", state: "error", lastSync: at }, TZ).value).toBe(
      "Sep 28, 2026, 9:05 AM EDT. The latest attempt failed.",
    );
    expect(statusWords({ kind: "synced", state: "error", lastSync: null }, TZ)).toEqual({
      label: "Last successful sync",
      value: "None yet. The latest attempt failed.",
      problem: true,
    });
    expect(statusWords({ kind: "not-synced" }, TZ)).toMatchObject({
      value: "Not synced yet",
      problem: false,
    });
  });

  it("says “Status unavailable” when the statuses could not be read", () => {
    expect(statusWords({ kind: "unavailable" }, TZ)).toEqual({
      label: "Last successful sync",
      value: "Status unavailable",
      problem: true,
    });
  });

  it("says the hand-check date for curated and link-only sources", () => {
    expect(statusWords({ kind: "checked", date: "2026-09-30" }, TZ)).toEqual({
      label: "Last checked by hand",
      value: "Sep 30, 2026",
      problem: false,
    });
    expect(statusWords({ kind: "per-student" }, TZ).value).toMatch(/per student/);
    expect(statusWords({ kind: "none" }, TZ).value).toBe("Not applicable");
  });
});

describe("dates", () => {
  it("formats a moment in the app's zone and a content date as its own calendar day", () => {
    expect(formatMoment(new Date("2026-12-03T15:30:00Z"), TZ)).toBe("Dec 3, 2026, 10:30 AM EST");
    // A content date is a calendar day: never shifted by a time zone.
    expect(formatCheckedDate("2026-09-30")).toBe("Sep 30, 2026");
    expect(formatCheckedDate("2027-01-01")).toBe("Jan 1, 2027");
  });
});
