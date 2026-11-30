import Link from "next/link";
import { formatContentDate } from "@/app/(hub)/careers/_lib/format";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

/**
 * Where "Request removal/correction" goes while no contact address is published: the privacy notice's alumni
 * section, which says how a listed person can ask to be removed or corrected and not to post personal details in
 * public. The only published contact then is the project's public GitHub page, so a listed person is never sent
 * there directly.
 */
export const REMOVAL_HREF = `${routes.privacy()}#alumni`;

/**
 * The line every alumni view carries (PLAN §1 "Alumni"): "Compiled from public sources · checked <date> ·
 * Request removal/correction". With a published contact address (`supportEmail`: SUPPORT_EMAIL, read on the server
 * with server/support.ts loadSupportEmail and passed down) the request is a mailto and the address is printed as
 * the link, "Request removal/correction: <address>"; without one it links the privacy notice's alumni section.
 */
export function ProvenanceLine({
  checkedAt,
  supportEmail = null,
  className,
}: {
  checkedAt: string;
  supportEmail?: string | null;
  className?: string;
}) {
  return (
    <p className={cn("text-xs text-fg-3", className)} data-testid="alumni-provenance">
      Compiled from public sources · checked{" "}
      <time dateTime={checkedAt}>{formatContentDate(checkedAt)}</time> ·{" "}
      {supportEmail ? (
        <>
          Request removal/correction:{" "}
          <a
            href={`mailto:${supportEmail}`}
            className="font-semibold break-all link select-text"
            data-testid="alumni-removal-email"
          >
            {supportEmail}
          </a>
        </>
      ) : (
        <Link href={REMOVAL_HREF} className="font-semibold link">
          Request removal/correction
        </Link>
      )}
    </p>
  );
}
