import { SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import { cn } from "@/lib/utils";

/**
 * How anyone asks for a correction or a removal: the one support contact (app/(auth)/_lib/support.ts), as a link
 * called "Report a correction". The address is printed in words too, so the link survives on paper. While the
 * contact is a public page (the project's GitHub page) it opens in a new tab and the note says to keep private
 * details out of it; a mailto: address needs neither.
 */
const CONTACT_URL: string = SUPPORT_CONTACT.url;
const BY_MAIL = CONTACT_URL.startsWith("mailto:");

export function ReportCorrectionLink({
  children = "Report a correction",
  className,
}: {
  /** Other words for the same contact, where the sentence needs them ("report the barrier"). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={CONTACT_URL}
      className={cn("font-semibold link", className)}
      {...(BY_MAIL ? {} : { rel: "noopener noreferrer", target: "_blank" })}
    >
      {children}
      {BY_MAIL ? null : <span className="sr-only">&nbsp;(opens in a new tab)</span>}
    </a>
  );
}

/** One paragraph: the link, where it goes, and what to say. */
export function ReportCorrection({
  what = "Something wrong or out of date?",
  className,
}: {
  /** The opening words, for the page it stands on. */
  what?: string;
  className?: string;
}) {
  return (
    <p className={className} data-testid="report-correction">
      {what} <ReportCorrectionLink /> through {SUPPORT_CONTACT.label}
      <span className="hidden print:inline"> ({CONTACT_URL.replace(/^mailto:/, "")})</span>: say
      which entry, what is wrong, and the page that shows the right information.
      {BY_MAIL
        ? null
        : " Please do not put private details in a public issue: ask for a private way to get in touch instead."}
    </p>
  );
}
