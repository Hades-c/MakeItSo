import "server-only";
import type { Flags } from "@/lib/flags";
import { isPerStudentSource, isSyncedSourceId, SOURCE_IDS, type SourceId } from "@/lib/sources";
import { MIN_RATINGS_FOR_SUMMARY } from "@/server/ai/config";
import { curatedSourceVerifiedAt, type CuratedSourceId } from "@/server/content";
import { HANDSHAKE, PORTAL_LINKS } from "@/server/content/links";
import { latestVerifiedAt } from "@/server/content/define";
import type { SourceStatus } from "@/server/sync";

/**
 * /sources, part 1: one row per source of lib/sources.ts, in registry order, saying in plain words what it is,
 * how MakeItSo gets it, how often, and when that last worked.
 *
 * Every sentence in DESCRIPTIONS states what the code does, and names where: change the sentence in the same
 * commit as the behaviour (as the privacy notice does). `satisfies Record<SourceId, …>` makes a new source id a
 * type error until it is described here.
 *
 * - `method` is the short answer an administrator scans for: public API, public feed, hand-checked page, link
 *   only, typed by the student, AI-generated. It is said per source, not per `kind`: Moodle is a feed, but one
 *   student's own, and RateMyProfessors has no published API.
 * - `shownWhen` hides a source whose feature flag is off: it is not read, so it is not listed. A row is never
 *   shown for a feature that is switched off.
 * - `when` rewords a row for a switch that changes what is read without hiding the source: with
 *   RMP_SUMMARIES_ENABLED (and AI) on, review text is read from RateMyProfessors for one AI request, so the
 *   RateMyProfessors and AI rows cannot say "no review text" without saying that (reviewSummariesOn).
 * - A feed row says everything its source's channels read (server/feeds/config.ts FEED_SOURCES): a "news" or
 *   "hours" channel that is read and stored is named even though no page shows it yet, and a fallback route is
 *   named with the feed it stands in for. tests/marketing/source-rows.test.ts walks FEED_SOURCES and fails when
 *   a channel is added that its row does not mention.
 * - Status: a synced source says its last successful sync (server/sync.ts getSourceStatuses); a hand-checked or
 *   link-only source says the date its content was last checked by hand (`verifiedAt`); Moodle syncs per student
 *   and has no shared time; what a student types and what AI writes have none. When the sync statuses cannot be
 *   read, every synced row says "status unavailable": the page never fails over it.
 */

export interface SourceDescription {
  /** How MakeItSo gets it, in two or three words. */
  method: string;
  /** What MakeItSo takes from the source. */
  what: string;
  /** How it is read, in a sentence. */
  how: string;
  /** How often. */
  cadence: string;
  /** Shown only while this holds (a source behind a feature flag); always shown when absent. */
  shownWhen?: (flags: Flags) => boolean;
  /** Answers that replace the ones above in a state of the switches that changes what is read. */
  when?: (flags: Flags) => Partial<Pick<SourceDescription, "what" | "how" | "cadence">>;
}

const eventsOn = (flags: Flags) => flags.events;

/**
 * Whether AI summaries of an instructor's reviews are switched on (RMP_SUMMARIES_ENABLED, default off; it also
 * needs RMP_ENABLED, which lib/flags.ts folds into `rmpSummaries`, and AI_ENABLED). On, the summary job
 * (server/ai/features/professor-summary.ts) reads review text from RateMyProfessors and sends it to the AI
 * provider; the text is never stored. Every page that says "no review text" follows this (here, /staff, the
 * privacy notice).
 */
export function reviewSummariesOn(flags: Pick<Flags, "ai" | "rmpSummaries">): boolean {
  return flags.ai && flags.rmpSummaries;
}

/** What the pages say about review text while reviewSummariesOn: read for one AI request, never stored. */
export const REVIEW_SUMMARIES_SENTENCE = `While AI summaries of reviews are switched on, a job reads the review text of matched instructors with at least ${MIN_RATINGS_FOR_SUMMARY} ratings from RateMyProfessors and sends it to the AI provider to write a short summary. The review text is not stored.`;

const DESCRIPTIONS = {
  // server/catalog: upstream.ts (api.davidson.edu), refresh.ts (15 minutes), cron.ts (nightly).
  "course-schedule": {
    method: "Public API",
    what: "Each term’s courses and sections: titles, instructors, meeting times, seats and the requirements a course fills.",
    how: "Read from Davidson’s public course API (api.davidson.edu) without signing in, and kept as a copy.",
    cadence:
      "The current and the registration term when a student opens a page and the copy is more than 15 minutes old; earlier terms once a night.",
  },
  // server/programs: upstream.ts (catalog.davidson.edu/widget-api), catalog-info.ts (7 days), vercel.json (weekly).
  catalog: {
    method: "Public API",
    what: "Majors, minors and other academic programs, with the requirement text the catalog publishes.",
    how: "Read from the public data interface of Davidson’s online catalog (catalog.davidson.edu), and kept as a copy.",
    cadence:
      "Once a week; a program’s page is also read again when a student opens it and the copy is more than a week old.",
  },
  // server/rmp: roster.ts (one search of ratemyprofessors.com/graphql for the school's teachers, no review
  // text), tags.ts (a query MakeItSo composes, one alias per rated teacher, asking for `ratingTags` and the paging
  // fields only, paged through each teacher's ratings), cron.ts (the roster when 6 or more days old, then tag
  // counts every day for the rest of the job's time).
  ratemyprofessors: {
    method: "Website requests, not a published API",
    what: "For an instructor matched by full name: the overall rating, the number of ratings, difficulty, the share who would take the instructor again, tag counts and a link to the profile. No review text.",
    how: "A weekly search of ratemyprofessors.com for Davidson’s instructors, and daily requests that read the tags on each rated instructor’s ratings (tags only, no review text). RateMyProfessors publishes no API; these are requests to the interface its website uses.",
    cadence: "The list of instructors once a week; tag counts once a day.",
    shownWhen: (flags) => flags.rmp,
    when: (flags) =>
      reviewSummariesOn(flags)
        ? {
            what: `For an instructor matched by full name: the overall rating, the number of ratings, difficulty, the share who would take the instructor again, tag counts and a link to the profile. No review text is stored or shown. ${REVIEW_SUMMARIES_SENTENCE}`,
            how: "A weekly search of ratemyprofessors.com for Davidson’s instructors, daily requests that read the tags on each rated instructor’s ratings, and, for the AI summaries, requests that read review text. RateMyProfessors publishes no API; these are requests to the interface its website uses.",
          }
        : {},
  },
  // server/feeds/config.ts FEED_SOURCES (URLs, channels, freshness), server/feeds/sync.ts (every channel of a
  // source on every sync), app/api/cron/feeds (daily).
  wildcatsync: {
    method: "Public feed",
    what: "Campus events: title, time, place, a short description and the link to the event. Headlines, short summaries and links from WildcatSync’s news feed are read and stored too, but no page shows them yet.",
    how: "WildcatSync’s public calendar feed and its public news feed (wildcatsync.davidson.edu).",
    cadence:
      "Once a day, and when a student opens Today or Events and the copy is more than 30 minutes old.",
    shownWhen: eventsOn,
  },
  "hurt-hub": {
    method: "Public feed",
    what: "Events at the Hurt Hub: title, time, place, a short description and the link to the event.",
    how: "The public calendar feed of the Hurt Hub’s events page (hurthub.davidson.edu), or the site’s public events API when the calendar feed fails.",
    cadence:
      "Once a day, and when a student opens Today or Events and the copy is more than an hour old.",
    shownWhen: eventsOn,
  },
  library: {
    method: "Public feed",
    what: "Library events. Today’s opening hours are read and stored too, but no page shows them yet.",
    how: "The Library’s public calendar feed and its public hours for today (davidson.libcal.com).",
    cadence:
      "Once a day, and when a student opens Today or Events and the copy is more than 30 minutes old.",
    shownWhen: eventsOn,
  },
  davidsonian: {
    method: "Public feed",
    what: "Headlines, short summaries and links. Read and stored, but no page shows them yet.",
    how: "The Davidsonian’s public news feed (thedavidsonian.news).",
    cadence: "Once a day.",
    shownWhen: eventsOn,
  },
  "events-digest": {
    method: "Public feed",
    what: "The events listed in each issue of the Events Digest newsletter, with their links.",
    how: "The newsletter’s public archive feed.",
    cadence:
      "Once a day, and when a student opens Today or Events and the copy is more than an hour old.",
    shownWhen: eventsOn,
  },
  "davidson-news": {
    method: "Public feed",
    what: "Headlines, short summaries and links. Read and stored, but no page shows them yet.",
    how: "The public news feed of davidson.edu.",
    cadence: "Once a day.",
    shownWhen: eventsOn,
  },
  // server/moodle, lib/moodle.ts (the link's exact form, the 6-hour lazy sync); the privacy notice, "Moodle".
  "course-site": {
    method: "A student’s own calendar link",
    what: "For a student who connects it: the due dates in their own Moodle calendar. From each event only the title, the due date, Moodle’s id for it and the course code are kept.",
    how: "The student pastes the calendar link Moodle gives them. MakeItSo stores it encrypted and reads that one calendar; it never asks for a Moodle or Davidson password.",
    cadence:
      "When the student connects or chooses Sync now, and when they open Today or Syllabi more than six hours after the last sync.",
    shownWhen: (flags) => flags.moodle,
  },
  // server/content: academic-calendar.ts, requirements.ts, offices.ts (hand-checked, verifiedAt on every record).
  registrar: {
    method: "Hand-checked pages",
    what: "The academic calendar’s dates and deadlines, the general graduation requirements by catalog year, and the Registrar’s Office listing below.",
    how: "Typed in by hand from the Registrar’s public pages, each entry with the page it came from. Nothing is fetched.",
    cadence: "Checked by hand; no schedule is automated.",
  },
  "matthews-center": {
    method: "Hand-checked pages",
    what: "The Matthews Center’s programs, grants and deadlines listed below.",
    how: "Typed in by hand from the Matthews Center’s public pages, each entry with the page it came from. Nothing is fetched.",
    cadence: "Checked by hand; no schedule is automated.",
  },
  "hurt-hub-programs": {
    method: "Hand-checked pages",
    what: "The Hurt Hub’s programs listed below.",
    how: "Typed in by hand from the Hurt Hub’s public pages, each entry with the page it came from. Nothing is fetched.",
    cadence: "Checked by hand; no schedule is automated.",
  },
  "davidson-offices": {
    method: "Hand-checked pages",
    what: "The programs of the other Davidson offices listed below, and a few calendar dates those offices publish.",
    how: "Typed in by hand from each office’s own public pages, each entry with the page it came from. Nothing is fetched.",
    cadence: "Checked by hand; no schedule is automated.",
  },
  // server/content/links.ts: link-outs only (the base URL and the documented /appointments page for Handshake).
  handshake: {
    method: "Link only",
    what: "Nothing. MakeItSo links to Davidson’s Handshake and to its appointments page.",
    how: "A link the student follows and signs in to themselves. MakeItSo reads nothing from Handshake.",
    cadence: "Never read; the links are checked by hand.",
  },
  "davidson-one": {
    method: "Link only",
    what: "Nothing. MakeItSo links to Davidson One.",
    how: "A link the student follows and signs in to themselves. MakeItSo reads nothing from Davidson One.",
    cadence: "Never read; the link is checked by hand.",
  },
  athletics: {
    method: "Link only",
    what: "Nothing. MakeItSo links to the Athletics calendar.",
    how: "A link the student follows. MakeItSo reads nothing from the Athletics site.",
    cadence: "Never read; the link is checked by hand.",
  },
  "my-plan": {
    method: "Typed by the student",
    // As /privacy and /staff say it: the statuses include failed and withdrawn, and no page has a field to type a
    // deadline into.
    what: "A student’s own plan: the courses they add, each with a status they set and whether they chose pass/fail, their WebTree list, the deadlines they keep from a syllabus and the summer activities they enter. No letter grades, GPA or transcripts.",
    how: "Entered by the student in MakeItSo. It does not come from Banner, Degree Works or any other college record.",
    cadence: "Whenever the student changes it.",
  },
  // The privacy notice, "AI features": the same features and the same provider.
  ai: {
    method: "AI-generated",
    what: "Course summaries, plan and career suggestions, and the deadlines found in a syllabus a student pastes. Always marked “AI · verify with your advisor”.",
    how: "Written on request by Claude, a model made by Anthropic, for a student who has turned AI features on. It is not information from Davidson.",
    cadence: "Only when a student asks.",
    shownWhen: (flags) => flags.ai,
    // The one AI text no student asks for: the review-summary job (server/ai/features/professor-summary.ts).
    when: (flags) =>
      reviewSummariesOn(flags)
        ? {
            what: `Course summaries, plan and career suggestions, and the deadlines found in a syllabus a student pastes. Always marked “AI · verify with your advisor”. ${REVIEW_SUMMARIES_SENTENCE}`,
            cadence:
              "When a student asks; the summaries of reviews when their job runs, not at a student’s request.",
          }
        : {},
  },
} as const satisfies Record<SourceId, SourceDescription>;

export function describeSource(id: SourceId): SourceDescription {
  return DESCRIPTIONS[id];
}

/** When a source last worked, as the row says it. */
export type SourceRowStatus =
  /** A synced source with a status row. `lastSync` is null when no attempt has succeeded yet. */
  | { kind: "synced"; state: SourceStatus["status"]; lastSync: Date | null }
  /** A synced source that has not been asked for on this server yet (no row: not a failure). */
  | { kind: "not-synced" }
  /** The sync statuses could not be read. */
  | { kind: "unavailable" }
  /** Hand-checked content or a link: the latest `verifiedAt` ("YYYY-MM-DD"), null when nothing carries the source. */
  | { kind: "checked"; date: string | null }
  /** Synced per student (Moodle): each student's own connection keeps its time. */
  | { kind: "per-student" }
  /** Typed by the student, or written by AI: nothing to sync or check. */
  | { kind: "none" };

export interface SourceRow extends SourceDescription {
  id: SourceId;
  status: SourceRowStatus;
}

const CURATED: readonly SourceId[] = [
  "registrar",
  "matthews-center",
  "hurt-hub-programs",
  "davidson-offices",
] satisfies CuratedSourceId[];

/** The latest hand-check of a link-only source's links (server/content/links.ts). */
function linkCheckedAt(id: SourceId): string | null {
  const records = [
    ...PORTAL_LINKS.filter((link) => link.source === id),
    ...(id === "handshake" ? [HANDSHAKE] : []),
  ];
  return records.length > 0 ? latestVerifiedAt(records) : null;
}

function statusOf(id: SourceId, statuses: readonly SourceStatus[] | null): SourceRowStatus {
  if (isPerStudentSource(id)) return { kind: "per-student" };
  if (isSyncedSourceId(id)) {
    if (statuses === null) return { kind: "unavailable" };
    const row = statuses.find((status) => status.id === id);
    return row
      ? { kind: "synced", state: row.status, lastSync: row.lastSync }
      : { kind: "not-synced" };
  }
  if (CURATED.includes(id)) {
    return { kind: "checked", date: curatedSourceVerifiedAt(id as CuratedSourceId) };
  }
  if (id === "my-plan" || id === "ai") return { kind: "none" };
  return { kind: "checked", date: linkCheckedAt(id) };
}

/**
 * The rows /sources shows, in registry order: every source whose feature is on. `statuses` is what
 * getSourceStatuses() returned, or null when it could not be read.
 */
export function sourceRows(flags: Flags, statuses: readonly SourceStatus[] | null): SourceRow[] {
  return SOURCE_IDS.flatMap((id) => {
    const description: SourceDescription = DESCRIPTIONS[id];
    if (description.shownWhen && !description.shownWhen(flags)) return [];
    return [{ id, ...description, ...description.when?.(flags), status: statusOf(id, statuses) }];
  });
}

/** "Nov 30, 2026, 9:05 AM EST": a moment with its year and zone, for a page that gets printed. */
export function formatMoment(value: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(value);
}

/** "Sep 30, 2026" for a content date ("2026-09-30": a calendar day, the same in every zone). */
export function formatCheckedDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** A row's status in words. `problem` marks the ones that say something is wrong (shown with a warning icon). */
export function statusWords(
  status: SourceRowStatus,
  timeZone: string,
): { label: string; value: string; problem: boolean } {
  switch (status.kind) {
    case "synced": {
      const when = status.lastSync ? formatMoment(status.lastSync, timeZone) : null;
      if (status.state === "ok" && when) {
        return { label: "Last successful sync", value: when, problem: false };
      }
      if (status.state === "stale" && when) {
        return { label: "Last successful sync", value: `${when}. Out of date.`, problem: true };
      }
      return {
        label: "Last successful sync",
        value: when
          ? `${when}. The latest attempt failed.`
          : "None yet. The latest attempt failed.",
        problem: true,
      };
    }
    case "not-synced":
      return { label: "Last successful sync", value: "Not synced yet", problem: false };
    case "unavailable":
      return { label: "Last successful sync", value: "Status unavailable", problem: true };
    case "checked":
      return {
        label: "Last checked by hand",
        value: status.date ? formatCheckedDate(status.date) : "No entries yet",
        problem: false,
      };
    case "per-student":
      return {
        label: "Last successful sync",
        value: "Kept per student: each student sees their own on the Syllabi page",
        problem: false,
      };
    case "none":
      return { label: "Last successful sync", value: "Not applicable", problem: false };
  }
}
