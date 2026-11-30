import * as z from "zod";
import { accountApi } from "@/lib/api/account";
import { ProfileResponseSchema } from "@/lib/api/profile";
import { apiRoute } from "@/lib/api/spec";

/**
 * W3 route contracts that are not in lib/api yet (isomorphic: route handlers and client forms share them), plus
 * aliases for the ones that moved there (import those from lib/api/account.ts and lib/routes.ts in new code).
 * Same conventions as lib/api (strict bodies, `null` = 204).
 */

/**
 * PUT /api/profile/ai-consent: the dedicated consent endpoint (the AI consent notice's "Turn on AI features").
 * Consent needs the 18+ attestation (PLAN §1, until the owner decides on minors), so the body carries it.
 */
export const AiConsentBodySchema = z.object({ adultAttested: z.literal(true) }).strict();

export const authExtraApi = {
  /** @deprecated Moved: `accountApi.requestPasswordReset`. */
  requestPasswordReset: accountApi.requestPasswordReset,
  /** @deprecated Moved: `accountApi.confirmPasswordReset`. */
  confirmPasswordReset: accountApi.confirmPasswordReset,
  grantAiConsent: apiRoute({
    method: "PUT",
    path: "/api/profile/ai-consent",
    auth: "user",
    body: AiConsentBodySchema,
    response: ProfileResponseSchema,
  }),
  /** "Turn off AI features": clears aiConsentAt (the attestation stays). */
  revokeAiConsent: apiRoute({
    method: "DELETE",
    path: "/api/profile/ai-consent",
    auth: "user",
    response: ProfileResponseSchema,
  }),
  /** @deprecated Moved: `accountApi.testMailbox`. */
  testMailbox: accountApi.testMailbox,
} as const;
