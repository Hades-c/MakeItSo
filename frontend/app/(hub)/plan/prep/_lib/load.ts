import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { PrepAudience } from "@/lib/prep";
import { SOURCES } from "@/lib/sources";
import { getProfile } from "@/server/auth/profile";
import { resolveTerms } from "@/server/catalog";
import { now } from "@/server/clock";
import { CALENDAR_VERIFIED_AT, calendarDeadlinesBetween } from "@/server/content/academic-calendar";
import { getCareer } from "@/server/content/careers";
import { addDays, davidsonDay } from "@/server/content/define";
import { getLink } from "@/server/content/links";
import { readEnv } from "@/server/env";
import { ApiError } from "@/server/http/errors";
import { MissingFixtureError } from "@/server/http/fixtures";
import { getPlan, getProgress, type RequirementsReport } from "@/server/plan";
import { audienceIncludes } from "@/server/today/calendar";
import { slotLabels, type Loaded } from "../../_lib/load";
import {
  contentDayText,
  PREP_DATE_DAYS,
  PREP_DATES_SHOWN,
  prepAppointment,
  prepDates,
  prepGoals,
  prepRequirements,
  prepStudent,
  prepSummers,
  prepTerm,
  type PrepSheet,
} from "./sheet";

/**
 * The server loader for the appointment prep sheet (/plan/prep). Server components call the services directly (no
 * self-HTTP), for the signed-in student only: the profile (server/auth), the plan and its unofficial requirements
 * report (server/plan), the current and registration terms (server/catalog), the Registrar's deadline and
 * registration rows for the next PREP_DATE_DAYS days (server/content academic calendar) and, for the Matthews
 * Center version, the appointment link (server/content/links.ts "handshake-appointments"). Read-only: nothing is
 * written, no AI is called and nothing leaves the server. A failure the student cannot fix becomes a typed
 * `{ ok: false, message }` the page shows in an ErrorState; a missing test fixture is never hidden.
 */

/** The curated link the Matthews Center version ends with. */
export const APPOINTMENT_LINK_SLUG = "handshake-appointments";

const UNAVAILABLE =
  "Your prep sheet could not be put together right now. Please try again in a minute.";

export async function loadPrepSheet(
  userId: string,
  audience: PrepAudience,
): Promise<Loaded<PrepSheet>> {
  try {
    return { ok: true, data: await readPrepSheet(userId, audience) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MissingFixtureError) throw error;
    if (error instanceof ApiError && error.status < 500) {
      return { ok: false, message: error.message };
    }
    console.error("[prep] could not load the prep sheet:", error);
    return { ok: false, message: UNAVAILABLE };
  }
}

async function readPrepSheet(userId: string, audience: PrepAudience): Promise<PrepSheet> {
  const at = now();
  const timeZone = readEnv("APP_TIMEZONE");
  const [profile, plan, progress, terms] = await Promise.all([
    getProfile(userId),
    getPlan(userId),
    getProgress(userId, { now: at }),
    resolveTerms({ now: at }),
  ]);

  // The Registrar's own deadline and registration rows (student-facing), windows under way included.
  const today = davidsonDay(at);
  const rows = calendarDeadlinesBetween(today, addDays(today, PREP_DATE_DAYS - 1))
    .filter((row) => row.source === "registrar")
    .map((row) => ({
      id: row.id,
      title: row.title,
      date: row.date,
      endDate: row.endDate,
      time: row.time,
      source: row.source,
      url: row.url,
      forStudent: audienceIncludes(row.audience, profile.standing.standing),
      verifiedAt: row.verifiedAt,
    }));
  const { dates, more } = prepDates(rows, at, timeZone, PREP_DATES_SHOWN[audience]);
  const link = audience === "career" ? getLink(APPOINTMENT_LINK_SLUG) : undefined;

  return {
    audience,
    student: prepStudent(profile),
    current: prepTerm(terms.current, plan.items),
    next: prepTerm(terms.registration, plan.items),
    requirements: prepRequirements(progress as RequirementsReport, plan.items, slotLabels()),
    careers: profile.interests.flatMap((slug) => getCareer(slug)?.name ?? []),
    goals: prepGoals(profile.goals),
    dates,
    moreDates: more,
    // The day the window's rows were last checked (the oldest of them); the whole calendar's when it has none.
    datesChecked: contentDayText(
      rows.reduce(
        (oldest, row) => (row.verifiedAt < oldest ? row.verifiedAt : oldest),
        rows[0]?.verifiedAt ?? CALENDAR_VERIFIED_AT,
      ),
    ),
    datesUrl: SOURCES.registrar.url ?? "",
    summers: audience === "career" ? prepSummers(plan.summer, terms.current) : null,
    appointment: link ? prepAppointment(link) : null,
    madeOn: contentDayText(today),
  };
}
