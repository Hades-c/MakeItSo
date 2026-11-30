import { Info } from "lucide-react";
import { ExternalLink } from "@/app/(hub)/careers/_components/external-link";
import { formatContentDate } from "@/app/(hub)/careers/_lib/format";
import { cn } from "@/lib/utils";
import { DAVIDSON_CONNECT } from "@/server/content/alumni-sample";

/**
 * The page's name: its h1 and the career pages' card. It does not carry Davidson Connect's name: a page of
 * fictional people titled after the college's alumni platform reads as that platform's own preview, and MakeItSo
 * has no connection to it. (Until 2026-11-30 it was "Davidson Connect preview".)
 */
export const PREVIEW_NAME = "Alumni directory concept";

/** The notice's first words, the tab's title and the Careers header's link: the name, and that it is sample data. */
export const PREVIEW_NOTICE_TITLE = `${PREVIEW_NAME} · sample data`;

/** What every sample profile is, in words (the notice, the career pages' link, the cards' screen-reader label). */
export const SAMPLE_PROFILES_SENTENCE =
  "These are fictional profiles that show how an alumni directory could look here. They are not real alumni.";

/**
 * The alumni directory concept's notice (owner's request: sample data for pitching). Always shown, at the top of the
 * page, above the filters and every card; it has no close button and no state, so it cannot be dismissed. It is the
 * page's provenance line too: the sample profiles come from nowhere (server/content/alumni-sample.ts), and the one
 * real fact on the page, what Davidson Connect is, names its source and when it was checked.
 */
export function PreviewNotice({ className }: { className?: string }) {
  return (
    <div
      role="note"
      aria-labelledby="preview-notice-title"
      data-testid="preview-notice"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-line-strong bg-surface-2 p-4",
        className,
      )}
    >
      <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-2" />
      <div className="min-w-0 text-sm text-fg-2">
        <p id="preview-notice-title" className="text-base font-strong text-fg">
          {PREVIEW_NOTICE_TITLE}
        </p>
        <p className="mt-1">
          {SAMPLE_PROFILES_SENTENCE} MakeItSo is not connected to Davidson Connect, and nothing on
          this page contacts anyone.
        </p>
        <p className="mt-2 text-xs text-fg-3" data-testid="preview-about">
          {DAVIDSON_CONNECT.name} is the college’s alumni platform for mentoring, jobs and
          connecting with alumni:{" "}
          <ExternalLink href={DAVIDSON_CONNECT.sourceUrl}>
            {DAVIDSON_CONNECT.sourceTitle}
          </ExternalLink>{" "}
          · checked{" "}
          <time dateTime={DAVIDSON_CONNECT.verifiedAt}>
            {formatContentDate(DAVIDSON_CONNECT.verifiedAt)}
          </time>
        </p>
      </div>
    </div>
  );
}
