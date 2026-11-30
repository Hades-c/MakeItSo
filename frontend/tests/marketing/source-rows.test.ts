import { describe, expect, it } from "vitest";
import {
  describeSource,
  formatCheckedDate,
  formatMoment,
  REVIEW_SUMMARIES_SENTENCE,
  reviewSummariesOn,
  sourceRows,
  statusWords,
} from "@/app/(marketing)/sources/_lib/rows";
import { getFlags, type Flags } from "@/lib/flags";
import { SOURCE_IDS, SOURCES, SYNCED_SOURCE_IDS, type SourceId } from "@/lib/sources";
import type { FeedSourceId } from "@/lib/types/feeds";
import { FEED_SOURCES } from "@/server/feeds/config";
import { ROSTER_INTERVAL_DAYS } from "@/server/rmp/cron";
import { TAGS_QUERY_NAME } from "@/server/rmp/tags";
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

  it("says everything each feed source's channels read, shown or not, and names a fallback route", () => {
    // server/feeds/sync.ts reads every channel of a source on every sync, so the row must name every one.
    for (const [id, config] of Object.entries(FEED_SOURCES) as [
      FeedSourceId,
      (typeof FEED_SOURCES)[FeedSourceId],
    ][]) {
      const row = describeSource(id);
      const kinds = new Set(config.channels.map((channel) => channel.channel));
      if (kinds.has("events")) expect(row.what, `${id}: events`).toMatch(/\bevents\b/i);
      if (kinds.has("news")) {
        expect(`${row.what} ${row.how}`, `${id}: news`).toMatch(/\bnews\b|headlines/i);
        // No page shows news items yet (server/feeds listNews has no caller in app/): the row says so.
        expect(row.what, `${id}: news is not shown`).toMatch(
          /read and stored(?: too)?, but no page shows them yet/i,
        );
      }
      if (kinds.has("hours")) {
        expect(row.what, `${id}: hours`).toMatch(
          /hours are read and stored too, but no page shows/,
        );
      }
      // A source read through more than one channel names more than one route.
      if (config.channels.length > 1) expect(row.how, `${id}: every channel`).toMatch(/ and /);
      for (const channel of config.channels) {
        if (channel.fallback) {
          expect(row.how, `${id}: fallback`).toMatch(
            /or the site’s public events API when the calendar feed fails/,
          );
        }
      }
    }
    // The two the review found missing.
    expect(describeSource("wildcatsync").what).toBe(
      "Campus events: title, time, place, a short description and the link to the event. Headlines, short summaries and links from WildcatSync’s news feed are read and stored too, but no page shows them yet.",
    );
    expect(describeSource("wildcatsync").how).toBe(
      "WildcatSync’s public calendar feed and its public news feed (wildcatsync.davidson.edu).",
    );
    expect(describeSource("hurt-hub").how).toBe(
      "The public calendar feed of the Hurt Hub’s events page (hurthub.davidson.edu), or the site’s public events API when the calendar feed fails.",
    );
  });

  it("says how RateMyProfessors is really read: a weekly search and daily requests for tags", () => {
    const row = describeSource("ratemyprofessors");
    expect(row.how).toBe(
      "A weekly search of ratemyprofessors.com for Davidson’s instructors, and daily requests that read the tags on each rated instructor’s ratings (tags only, no review text). RateMyProfessors publishes no API; these are requests to the interface its website uses.",
    );
    // Never "one search": the daily job pages through every rated instructor's ratings with its own query.
    expect(`${row.method} ${row.how}`).not.toMatch(
      /\bone search\b|the request its own website makes/i,
    );
    expect(TAGS_QUERY_NAME).toBe("DavidsonTeacherTags");
    expect(ROSTER_INTERVAL_DAYS).toBeLessThanOrEqual(7);
    expect(row.cadence).toBe("The list of instructors once a week; tag counts once a day.");
  });

  it("says “no review text” only as far as it is true: with AI summaries of reviews on, the rows say what is read", () => {
    const row = (flags: Flags, id: SourceId) => sourceRows(flags, []).find((r) => r.id === id)!;
    // Default (RMP_SUMMARIES_ENABLED off): no review text, said flatly.
    expect(reviewSummariesOn(ALL_ON)).toBe(false);
    expect(row(ALL_ON, "ratemyprofessors").what).toMatch(/No review text\.$/);
    expect(row(ALL_ON, "ai").what).not.toMatch(/review/);

    const on: Flags = { ...ALL_ON, rmpSummaries: true };
    expect(reviewSummariesOn(on)).toBe(true);
    expect(REVIEW_SUMMARIES_SENTENCE).toBe(
      "While AI summaries of reviews are switched on, a job reads the review text of matched instructors with at least 5 ratings from RateMyProfessors and sends it to the AI provider to write a short summary. The review text is not stored.",
    );
    expect(row(on, "ratemyprofessors").what).toContain(
      `No review text is stored or shown. ${REVIEW_SUMMARIES_SENTENCE}`,
    );
    expect(row(on, "ratemyprofessors").what).not.toMatch(/No review text\.$/);
    expect(row(on, "ratemyprofessors").how).toMatch(/requests that read review text/);
    expect(row(on, "ai").what).toContain(REVIEW_SUMMARIES_SENTENCE);
    expect(row(on, "ai").cadence).toMatch(/not at a student’s request/);
    // The summaries need AI: with AI off the job does nothing, and the ratings row is back to the flat sentence.
    const aiOff: Flags = { ...on, ai: false };
    expect(reviewSummariesOn(aiOff)).toBe(false);
    expect(row(aiOff, "ratemyprofessors").what).toMatch(/No review text\.$/);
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
