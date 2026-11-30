import type { SupportContact } from "@/app/(auth)/_lib/support";
import { cn } from "@/lib/utils";

/**
 * The link to the people who run MakeItSo, inside a sentence (app/(auth)/_lib/support.ts). With a published
 * address it is a mailto whose text is the address itself (readable, selectable, never hidden behind "contact
 * us"); otherwise the project's GitHub page in a new tab, named with the new-tab cue. No client code of its own:
 * server pages and client forms both render it.
 */
export function SupportLink({
  contact,
  className,
}: {
  contact: SupportContact;
  className?: string;
}) {
  if (contact.kind === "email") {
    return (
      <a
        href={contact.url}
        className={cn("font-semibold break-all link select-text", className)}
        data-testid="support-email"
      >
        {contact.address}
      </a>
    );
  }
  return (
    <a
      href={contact.url}
      className={cn("font-semibold link", className)}
      rel="noopener noreferrer"
      target="_blank"
    >
      {contact.label}
      <span className="sr-only">&nbsp;(opens in a new tab)</span>
    </a>
  );
}
