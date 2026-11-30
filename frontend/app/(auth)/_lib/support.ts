/**
 * How to reach the people who run MakeItSo (privacy requests, removal and correction requests, account help while
 * there is no mail provider). Two states, decided on the server by the optional SUPPORT_EMAIL (server/support.ts
 * loadSupportContact) and passed to client components as a prop:
 *
 *   - "github" (SUPPORT_EMAIL unset, the default): the project's public GitHub page, the only contact the owner
 *     has published. The copy beside it never asks anyone to post a password, an e-mail address or other private
 *     details in a public issue.
 *   - "email" (SUPPORT_EMAIL set): a mailto link whose text is the address itself, so it can be read, selected and
 *     copied without a mail program. The public-issue warnings are left out: nothing is posted in public.
 *
 * No address is ever built in: the owner supplies the inbox, and it must be one somebody reads.
 */
export type SupportContact =
  { kind: "github"; label: string; url: string } | { kind: "email"; address: string; url: string };

/** The contact while SUPPORT_EMAIL is unset. */
export const SUPPORT_CONTACT = {
  kind: "github",
  label: "the MakeItSo project on GitHub",
  url: "https://github.com/Hades-c/MakeItSo",
} as const satisfies SupportContact;

/** The contact for a published address (already validated: server/env.ts SUPPORT_EMAIL). */
export function emailSupportContact(address: string): SupportContact {
  return { kind: "email", address, url: `mailto:${address}` };
}
