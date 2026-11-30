import { SupportLink } from "@/app/(auth)/_components/support-link";
import type { SupportContact } from "@/app/(auth)/_lib/support";
import { cn } from "@/lib/utils";

/**
 * How anyone asks for a correction or a removal on the information pages: the one support contact
 * (app/(auth)/_lib/support.ts), which each page reads per request (server/support.ts loadSupportContact) and
 * passes in. The same two states as every other contact link:
 *
 *   - "email" (SUPPORT_EMAIL set): the words, then the address itself as a mailto link (SupportLink), so it can be
 *     read, copied and printed. Nothing is posted in public, so there is no warning.
 *   - "github" (the default): the words are the link, to the project's public GitHub page in a new tab; the note
 *     says to keep private details out of a public issue, and the address is spelled out on paper.
 */
export function ReportTo({
  contact,
  children = "Report a correction",
  className,
}: {
  contact: SupportContact;
  /** Other words for the same contact, where the sentence needs them ("report the barrier"). */
  children?: React.ReactNode;
  className?: string;
}) {
  if (contact.kind === "email") {
    return (
      <>
        {children} to <SupportLink contact={contact} className={className} />
      </>
    );
  }
  return (
    <>
      <a
        href={contact.url}
        className={cn("font-semibold link", className)}
        rel="noopener noreferrer"
        target="_blank"
      >
        {children}
        <span className="sr-only">&nbsp;(opens in a new tab)</span>
      </a>{" "}
      through {contact.label}
      <span className="hidden print:inline"> ({contact.url})</span>
    </>
  );
}

/** One paragraph: the contact, and what to say. */
export function ReportCorrection({
  contact,
  what = "Something wrong or out of date?",
  className,
}: {
  contact: SupportContact;
  /** The opening words, for the page it stands on. */
  what?: string;
  className?: string;
}) {
  return (
    <p className={className} data-testid="report-correction">
      {what} <ReportTo contact={contact} />: say which entry, what is wrong, and the page that shows
      the right information.
      {contact.kind === "email"
        ? null
        : " Please do not put private details in a public issue: ask for a private way to get in touch instead."}
    </p>
  );
}
