import { expect } from "vitest";

/**
 * The one rule for a "checked on" date of curated content (a record's verifiedAt, a module's *_VERIFIED_AT or
 * *_CHECKED_AT): it is the day a person read the source, so it is an ISO day and never later than the day the
 * tests run.
 *
 * - The real calendar day on purpose, not server "now": vitest pins that to the day the fixtures were recorded
 *   (FIXTURES_NOW, 2026-09-30), and against it no record could be checked again after that day.
 * - No test names a particular day: checking a record again means changing its date in server/content and nothing
 *   in the content tests.
 */
export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Today on the real clock, as an ISO day (UTC, which is never behind the day a person on campus wrote down). */
export const REAL_TODAY = new Date().toISOString().slice(0, 10);

/** What is wrong with a checked date, or null. */
export function checkedDayProblem(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DAY.test(value)) return "not an ISO day";
  if (Number.isNaN(Date.parse(`${value}T00:00:00Z`))) return "not a calendar day";
  if (value > REAL_TODAY) return "after today";
  return null;
}

/** Asserts the rule; `label` names the record in the failure message. */
export function expectCheckedDay(value: unknown, label = "checked date"): void {
  expect([label, value, checkedDayProblem(value)]).toEqual([label, value, null]);
}
