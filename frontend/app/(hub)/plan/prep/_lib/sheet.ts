import { STANDING_LABELS } from "@/app/(hub)/profile/_lib/options";
import { formatMediumDate } from "@/lib/format";
import { GOALS } from "@/lib/goals";
import type { PrepAudience } from "@/lib/prep";
import type { SourceId } from "@/lib/sources";
import { compareTerms, termLabel, type ClassStandingResult, type TermCode } from "@/lib/term";
import type { PlanItem, PlanProgress, RequirementSlot, SummerActivity } from "@/lib/types/plan";
import { describeDeadlines, type DeadlineInput } from "../../_lib/deadlines";
import { isActive, requirementTiles } from "../../_lib/four-year";
import { creditsText, formatNumber, STATUS_LABELS } from "../../_lib/labels";

/**
 * The appointment prep sheet's contents (/plan/prep): a view model built from what the student has already typed
 * into MakeItSo, and nothing else. Pure: the loader (./load.ts) reads the profile, the plan, the unofficial
 * requirements report, the terms and the curated content, and this module words them. No AI, nothing stored,
 * nothing sent anywhere.
 *
 * Rules the sheet keeps, because an adviser or the Registrar will read it on paper:
 *   - it is not a degree audit and never words itself like one. The requirement list names only what is NOT
 *     finished (nothing in the plan yet, in progress, planned); the slots a completed course is tagged for are
 *     counted, never listed, and the words "met", "on track" and "cleared" appear nowhere;
 *   - no grades exist in MakeItSo, and the sheet lists active courses only (planned, registered, in progress,
 *     completed): a course marked failed, dropped or withdrawn is left off the paper;
 *   - every fact that is not the student's own (Registrar dates, the appointment link) keeps its source and the
 *     day MakeItSo last checked it, and only the Registrar's dates that are certainly for this student are listed
 *     (the others are counted, with the Registrar's page to read them on);
 *   - a new account reads well: each empty section says plainly that nothing has been typed yet.
 */

/** How far ahead the Registrar's dates are listed, and how many rows fit the page. */
export const PREP_DATE_DAYS = 60;
/** The Matthews Center version carries the summer plans and the appointment link too, so it lists one fewer. */
export const PREP_DATES_SHOWN: Readonly<Record<PrepAudience, number>> = { adviser: 4, career: 3 };
/** Blank ruled lines under "Questions I want to ask". */
export const PREP_QUESTION_LINES = 5;

/**
 * The scope of the sheet, said at its top in body-size type: that it is unofficial, who typed it, whose project
 * MakeItSo is (in the words every signed-out page uses: never the college's), what the requirement list covers,
 * and where the college's own audit is. Degree Works is described in the Registrar's words ("electronic degree
 * audit program", davidson.edu/offices-and-services/registrar/student-schedules-grades-adddrop/degreeworks, read
 * 2026-11-30): MakeItSo does not call it "official", a word that page does not use.
 */
export const PREP_SCOPE_LINE =
  "Unofficial. The student typed everything on this sheet into MakeItSo, an independent student project, not a Davidson College service; nothing here comes from college records. The requirement list covers general graduation requirements only. Degree Works is the college’s degree audit.";

/**
 * What the requirement list says first, on paper as in My plan (the tracker's own note there is "Unofficial —
 * verify in Degree Works", components/domain/requirement-slots.tsx): an adviser reading the open items is told
 * where to check them.
 */
export const PREP_UNOFFICIAL = "Unofficial. Verify in Degree Works.";

/** What the unofficial tracker does not look at, said with the requirement list itself. */
export const PREP_NOT_CHECKED = "Not checked: major, minor, GPA, waivers, substitutions.";

export interface PrepStudent {
  /** The name as the student typed it; "" when the account has none. */
  name: string;
  /** "Class of 2028". */
  classYear: string;
  /** "Junior (from the graduation year)" or "Junior (set by the student)". */
  standing: string;
  majors: string[];
  minors: string[];
}

export interface PrepCourse {
  id: string;
  code: string;
  title: string;
  /** "In progress", "Planned", "Registered", "Completed". */
  status: string;
}

export interface PrepTerm {
  termCode: TermCode;
  /** "Fall 2026". */
  label: string;
  /** The listed courses' credits together: "4 credits". */
  credits: string;
  courses: PrepCourse[];
}

export interface PrepRequirement {
  id: string;
  /** "Historical Thought (HTRQ)", "Writing (Composition)". */
  name: string;
  /** The course in the plan that is tagged for it: "HIS 141, Spring 2027". Absent for an open slot. */
  course?: string;
}

export interface PrepRequirements {
  /** Nothing in the plan is tagged for these. */
  open: PrepRequirement[];
  /** A course in progress or registered this term is tagged for these. */
  thisTerm: PrepRequirement[];
  /** A planned course is tagged for these. */
  planned: PrepRequirement[];
  /** How many slots a course typed as completed is tagged for (counted, never listed). */
  completedCount: number;
  total: number;
  /** "Unofficial count: 14 of 32 credits done, 22 with courses in progress and planned." */
  creditsLine: string;
  /** Which edition of the rules was applied, and whether it is the student's own catalog year. */
  rulesNote: string;
}

export interface PrepDate {
  id: string;
  title: string;
  /** "Tue, Dec 8" / "Tue, Jan 19, 7:00a – Fri, Jan 22, 5:00p". */
  when: string;
  dateTime: string;
  source: SourceId;
  url: string;
}

export interface PrepSummer {
  id: string;
  /** "Summer 2027". */
  term: string;
  /** "Internship". */
  kind: string;
  title: string;
  organization: string | null;
}

export interface PrepAppointment {
  /** The link's name in server/content/links.ts. */
  name: string;
  url: string;
  /** The address as printed on paper, without the scheme: "davidson.joinhandshake.com/appointments". */
  printedUrl: string;
  /** The Davidson page that publishes the link. */
  publishedAt: string;
  /** "Sep 30, 2026": when MakeItSo last checked it. */
  checked: string;
}

export interface PrepSheet {
  audience: PrepAudience;
  student: PrepStudent;
  current: PrepTerm;
  next: PrepTerm;
  requirements: PrepRequirements;
  /** Names of the career paths chosen in the profile. */
  careers: string[];
  /** The goal statements chosen in the profile. */
  goals: string[];
  /** The Registrar's rows for every student or this student's class year, the first few (PREP_DATES_SHOWN). */
  dates: PrepDate[];
  /** The window's other rows: past the first few, or for other class years and particular situations. */
  moreDates: number;
  /** "Sep 30, 2026": when the academic calendar was last checked against the Registrar's page. */
  datesChecked: string;
  datesUrl: string;
  /** The Matthews Center version only. */
  summers: PrepSummer[] | null;
  appointment: PrepAppointment | null;
  /** "Nov 30, 2026": the day the sheet was made (the Davidson day). */
  madeOn: string;
}

/** "Sep 30, 2026" for a content day ("2026-09-30"): a calendar day, so never shifted by a time zone. */
export function contentDayText(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : formatMediumDate(date, "UTC");
}

export function prepStudent(profile: {
  name: string;
  graduationYear: number;
  majors: readonly string[];
  minors: readonly string[];
  standing: ClassStandingResult;
}): PrepStudent {
  const standing = STANDING_LABELS[profile.standing.standing];
  return {
    name: profile.name.trim(),
    classYear: `Class of ${profile.graduationYear}`,
    standing: profile.standing.estimated
      ? `${standing} (from the graduation year)`
      : `${standing} (set by the student)`,
    majors: [...profile.majors],
    minors: [...profile.minors],
  };
}

/** The term's active courses, by course code. */
export function prepTerm(termCode: TermCode, items: readonly PlanItem[]): PrepTerm {
  const active = items
    .filter((item) => item.termCode === termCode && isActive(item))
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode) || a.id.localeCompare(b.id));
  return {
    termCode,
    label: termLabel(termCode),
    credits: creditsText(active.reduce((sum, item) => sum + item.credits, 0)),
    courses: active.map((item) => ({
      id: item.id,
      code: item.courseCode,
      title: item.title,
      status: STATUS_LABELS[item.status],
    })),
  };
}

/** "Historical Thought (HTRQ)"; a name that already has its short form as a word is left alone ("Language"). */
function requirementNameText(label: string, code: string): string {
  const words = label.toLowerCase().split(/[^a-z]+/);
  return words.includes(code.toLowerCase()) ? label : `${label} (${code})`;
}

export function prepRequirements(
  progress: PlanProgress & { catalogYear: string; rulesExact: boolean },
  items: readonly PlanItem[],
  labels: Readonly<Record<RequirementSlot, string>>,
): PrepRequirements {
  const tiles = requirementTiles(progress, items, labels);
  const rows = (status: "open" | "this-term" | "planned"): PrepRequirement[] =>
    tiles
      .filter((tile) => tile.status === status)
      .map((tile) => ({
        id: tile.id,
        name: requirementNameText(tile.label, tile.code),
        ...(tile.course ? { course: `${tile.course.code}, ${tile.course.termLabel}` } : {}),
      }));
  return {
    open: rows("open"),
    thisTerm: rows("this-term"),
    planned: rows("planned"),
    completedCount: tiles.filter((tile) => tile.status === "done").length,
    total: tiles.length,
    creditsLine: `Unofficial count: ${formatNumber(progress.creditsDone)} of ${progress.required} credits done, ${formatNumber(progress.creditsPlanned)} with courses in progress and planned.`,
    rulesNote: progress.rulesExact
      ? `Rules of the ${progress.catalogYear} Academic Regulations.`
      : `MakeItSo has not checked the rules for the student’s catalog year; the ${progress.catalogYear} rules are shown.`,
  };
}

/** The chosen goal statements, in the profile's own order. */
export function prepGoals(slugs: readonly string[]): string[] {
  return slugs.flatMap((slug) => GOALS.find((goal) => goal.slug === slug)?.label ?? []);
}

export interface PrepDateInput extends DeadlineInput {
  /** Whether the row's audience certainly includes this student (server/today audienceIncludes). */
  forStudent: boolean;
}

/**
 * The rows that are certainly for this student (every student, or their class year), the first `shown` (the
 * version's PREP_DATES_SHOWN) worded for `now`, and how many of the window's rows are not listed: the rest of those, and the rows for other
 * class years or particular situations ("Students planning a January graduation"), which the Registrar's own
 * page lists. A window's closing time is read from all the rows, listed or not.
 */
export function prepDates(
  rows: readonly PrepDateInput[],
  now: Date,
  timeZone: string,
  shown: number,
): { dates: PrepDate[]; more: number } {
  const described = describeDeadlines(rows, now, timeZone);
  const dates = rows
    .flatMap((row, index) => (row.forStudent ? [{ row, view: described[index] }] : []))
    .slice(0, shown)
    .map(({ row, view }) => ({
      id: row.id,
      title: row.title,
      when: view?.when ?? row.date,
      dateTime: view?.dateTime ?? row.date,
      source: row.source,
      url: row.url,
    }));
  return { dates, more: rows.length - dates.length };
}

const SUMMER_KIND_LABELS: Readonly<Record<SummerActivity["kind"], string>> = {
  internship: "Internship",
  research: "Research",
  course: "Summer course",
  job: "Job",
  "study-abroad": "Study abroad",
  other: "Other",
};

/** The student's summer plans from this summer on, oldest first (past summers are history, not a plan). */
export function prepSummers(
  activities: readonly SummerActivity[],
  currentTerm: TermCode,
): PrepSummer[] {
  // "202603" (Summer 2027) belongs to the academic year of "202601": everything from that year's summer on.
  const firstSummer = `${currentTerm.slice(0, 4)}03`;
  return [...activities]
    .filter((activity) => compareTerms(activity.termCode, firstSummer) >= 0)
    .sort((a, b) => compareTerms(a.termCode, b.termCode) || a.title.localeCompare(b.title))
    .map((activity) => ({
      id: activity.id,
      term: termLabel(activity.termCode),
      kind: SUMMER_KIND_LABELS[activity.kind],
      title: activity.title,
      organization: activity.organization?.trim() || null,
    }));
}

/** The appointment link as the sheet prints it. */
export function prepAppointment(link: {
  name: string;
  url: string;
  sources: readonly string[];
  verifiedAt: string;
}): PrepAppointment {
  return {
    name: link.name,
    url: link.url,
    printedUrl: link.url.replace(/^https:\/\//, "").replace(/\/$/, ""),
    publishedAt: link.sources[0] ?? link.url,
    checked: contentDayText(link.verifiedAt),
  };
}
