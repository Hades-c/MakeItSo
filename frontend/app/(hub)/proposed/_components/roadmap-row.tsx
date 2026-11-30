import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ExternalLink } from "@/app/(hub)/careers/_components/external-link";
import { formatContentDate } from "@/app/(hub)/careers/_lib/format";
import { Badge } from "@/components/ui/badge";
import type { RoadmapRow as Row } from "@/server/content/roadmap";
import { ROADMAP_TITLE } from "./roadmap-notice";

/** The three column names, the same words on every row (a phone stacks the columns, so each row repeats them). */
export const ROADMAP_COLUMNS = {
  live: "Live today",
  proposed: ROADMAP_TITLE,
  ask: "The ask",
} as const;

/** What every proposed line starts with; a long-term row says so in the same breath. */
export function proposedPrefix(horizon: Row["horizon"]): string {
  return horizon === "long-term" ? "Proposed, long term, not today’s ask:" : "Proposed:";
}

/** Under every proposed line, so a row read on its own (a screenshot, a torn page) cannot pass for a feature. */
export const NOT_BUILT = "Not connected. Not built.";

function ColumnLabel({ children }: { children: React.ReactNode }) {
  return (
    <dt className="mb-1 text-xs font-medium tracking-label text-fg-3 uppercase">{children}</dt>
  );
}

/**
 * One row: the topic as its heading, then the three columns as a description list (side by side from 900px,
 * stacked below, always with their labels: nothing depends on hover or on a header row out of sight).
 *
 * - Live today: the content's line and a link to the real feature. While the feature's flag is off (`liveOn`
 *   false) the row says so instead and shows no link, so the column is true in both states.
 * - With Davidson's support: always "Proposed" first, and "Not connected. Not built." under it.
 * - The ask: the request, then the office it would go to.
 * - Last, quietly: the vendor's or college's page the row rests on, and the day it was checked.
 */
export function RoadmapRow({ row, liveOn }: { row: Row; liveOn: boolean }) {
  const headingId = `roadmap-${row.slug}`;
  return (
    <section
      aria-labelledby={headingId}
      data-roadmap-row={row.slug}
      className="min-w-0 rounded-xl border border-line bg-surface p-4 shadow-card md:px-5 md:pt-4.5 md:pb-5"
    >
      <h2
        id={headingId}
        className="flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-lg font-strong tracking-title text-fg"
      >
        {row.topic}
        {row.horizon === "long-term" ? (
          <Badge variant="outline">Long term, not today’s ask</Badge>
        ) : null}
      </h2>
      <dl data-roadmap-columns className="mt-3 grid gap-4 text-sm lg:grid-cols-3 lg:gap-6">
        <div className="min-w-0" data-testid="roadmap-live">
          <ColumnLabel>{ROADMAP_COLUMNS.live}</ColumnLabel>
          <dd className="text-fg">
            <p>{liveOn ? row.live.text : row.live.offText}</p>
            {liveOn ? (
              <Link
                href={row.live.href}
                className="inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold link md:mt-1 md:min-h-0"
              >
                Open {row.live.linkLabel}
                <ArrowRight aria-hidden className="size-3.5 print:hidden" />
              </Link>
            ) : null}
          </dd>
        </div>
        <div className="min-w-0" data-testid="roadmap-proposed">
          <ColumnLabel>{ROADMAP_COLUMNS.proposed}</ColumnLabel>
          <dd className="text-fg-2">
            <p>
              <b className="font-semibold text-fg">{proposedPrefix(row.horizon)}</b> {row.proposed}
            </p>
            <p className="mt-1 text-xs text-fg-3">{NOT_BUILT}</p>
          </dd>
        </div>
        <div className="min-w-0" data-testid="roadmap-ask">
          <ColumnLabel>{ROADMAP_COLUMNS.ask}</ColumnLabel>
          <dd className="text-fg">
            <p>{row.ask}</p>
            <p className="mt-1 text-fg-2">
              Office to ask: <b className="font-semibold text-fg">{row.office}</b>
            </p>
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-fg-3 md:mt-4" data-testid="roadmap-source">
        {row.sources.length > 1 ? "Sources" : "Source"}:{" "}
        {row.sources.map((source, i) => (
          <span key={source.url}>
            {i > 0 ? " and " : null}
            <ExternalLink href={source.url}>{source.title}</ExternalLink>
            <span className="hidden break-all print:inline"> ({source.url})</span>
          </span>
        ))}{" "}
        · checked <time dateTime={row.verifiedAt}>{formatContentDate(row.verifiedAt)}</time>
      </p>
    </section>
  );
}
