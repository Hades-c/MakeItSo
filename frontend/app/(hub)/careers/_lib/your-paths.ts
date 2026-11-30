import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { Career } from "@/lib/types/content";
import { getProfile } from "@/server/auth";
import { CAREERS } from "@/server/content/careers";
import { MissingFixtureError } from "@/server/http/fixtures";

/**
 * "Your paths" on /careers: the career paths the student chose as interests (the last onboarding step, or Profile
 * > Interests), shown first. Deterministic: the stored slugs looked up in the curated careers, nothing inferred,
 * no AI, and nothing leaves the app.
 */

/**
 * The careers among `interests`, in the order the Careers page lists them (cluster order), each once. A slug that
 * is not a career path (an old or hand-edited value) is left out. Pure.
 */
export function yourPaths(
  interests: readonly string[],
  careers: readonly Career[] = CAREERS,
): Career[] {
  const chosen = new Set(interests);
  return careers.filter((career) => chosen.has(career.slug));
}

/**
 * The signed-in student's paths, or none. Optional on the page: if the profile cannot be read the failure is
 * logged and the page lists every career as before, without the "Your paths" group.
 */
export async function loadYourPaths(userId: string): Promise<Career[]> {
  try {
    return yourPaths((await getProfile(userId)).interests);
  } catch (error) {
    // Next.js control flow (a redirect, notFound) and a missing test fixture are never swallowed.
    unstable_rethrow(error);
    if (error instanceof MissingFixtureError) throw error;
    console.error("[careers] could not load your paths:", error);
    return [];
  }
}
