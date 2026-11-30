import "server-only";
import {
  emailSupportContact,
  SUPPORT_CONTACT,
  type SupportContact,
} from "@/app/(auth)/_lib/support";
import { EnvError, readEnv } from "@/server/env";

/**
 * The published way to reach the people who run MakeItSo, for pages and copy (app/(auth)/_lib/support.ts): the
 * SUPPORT_EMAIL address when the owner has set one, else the project's public GitHub page. Read per request,
 * never at build time (call it after `connection()` or a session read).
 *
 * Never throws: a malformed SUPPORT_EMAIL must not take down the privacy notice or the forgot-password page, so
 * it is logged once (by name, never its value) and the GitHub page is used, as when it is unset.
 */

let warned = false;

/** The SUPPORT_EMAIL address, or null while it is unset or malformed. */
export function loadSupportEmail(
  source: Record<string, string | undefined> = process.env,
): string | null {
  try {
    return readEnv("SUPPORT_EMAIL", source) ?? null;
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    if (!warned) {
      warned = true;
      console.error(`[support] ignoring a malformed contact address: ${error.problems.join("; ")}`);
    }
    return null;
  }
}

export function loadSupportContact(
  source: Record<string, string | undefined> = process.env,
): SupportContact {
  const address = loadSupportEmail(source);
  return address ? emailSupportContact(address) : SUPPORT_CONTACT;
}
