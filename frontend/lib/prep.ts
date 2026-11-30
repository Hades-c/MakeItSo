/**
 * The appointment prep sheet's place in the URL (app/(hub)/plan/prep): /plan/prep?for=adviser|career. Two
 * versions of one printable page: "For your advisor" (the default; `for` is left out of its link) and "For the
 * Matthews Center".
 *
 * Kept out of lib/routes.ts on purpose: `routes` is one object that client islands import, so a builder added
 * there is shipped in every page's JavaScript, and /plan's first-load budget has no bytes to spare
 * (scripts/check-built-js.mjs). Only server components link to the sheet, so this module never reaches a client
 * bundle. Isomorphic and pure all the same.
 */

export const PREP_AUDIENCES = ["adviser", "career"] as const;
export type PrepAudience = (typeof PREP_AUDIENCES)[number];
export const DEFAULT_PREP_AUDIENCE: PrepAudience = "adviser";

/**
 * The two versions' names, as the page, its switch and the sheet's title say them. "Advisor" is spelled as the
 * app spells it everywhere a student reads it ("AI · verify with your advisor"); the `adviser` key is only the
 * value in the URL.
 */
export const PREP_AUDIENCE_LABELS: Readonly<Record<PrepAudience, string>> = {
  adviser: "For your advisor",
  career: "For the Matthews Center",
};

/** The link every entry point shows (My plan, each career page). */
export const PREP_LINK_LABEL = "Prepare for an appointment";

/** The version a `?for=` search param names; anything else (missing, repeated, unknown) is the adviser's. */
export function parsePrepAudience(value: string | string[] | null | undefined): PrepAudience {
  const first = Array.isArray(value) ? value[0] : value;
  return (PREP_AUDIENCES as readonly string[]).includes(first ?? "")
    ? (first as PrepAudience)
    : DEFAULT_PREP_AUDIENCE;
}

/** "/plan/prep" (the adviser's version) or "/plan/prep?for=career". */
export function prepHref(audience: PrepAudience = DEFAULT_PREP_AUDIENCE): string {
  return audience === DEFAULT_PREP_AUDIENCE ? "/plan/prep" : `/plan/prep?for=${audience}`;
}
