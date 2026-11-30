import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ExternalLink } from "@/app/(hub)/careers/_components/external-link";
import { formatContentDate } from "@/app/(hub)/careers/_lib/format";
import { Badge } from "@/components/ui/badge";
import type { Flags } from "@/lib/flags";
import { PREP_LINK_LABEL, prepHref } from "@/lib/prep";
import { cn } from "@/lib/utils";
import { ROADMAP_NOT_BUILT, type RoadmapRow as Row } from "@/server/content/roadmap";
import { alumniPreviewEnabled, featureEnabled } from "@/server/features";
import { ROADMAP_COLUMN } from "./roadmap-notice";

/** The three column names, the same words on every row (a phone stacks the columns, so each row repeats them). */
export const ROADMAP_COLUMNS = {
  live: "Live today",
  proposed: ROADMAP_COLUMN,
  ask: "The ask",
} as const;

/** What every proposed line starts with; a long-term row says so in the same breath. */
export function proposedPrefix(horizon: Row["horizon"]): string {
  return horizon === "long-term" ? "Proposed, long term, not today’s ask:" : "Proposed:";
}

/**
 * Under every proposed line, so a row read on its own (a screenshot, a torn page) cannot pass for a feature: "Not
 * connected. Not built.", or the row's own `builtNote` when its proposal is about something that already exists
 * (the Moodle import: "Built. T&I has not reviewed or approved it."), so the line never contradicts the row's
 * first column.
 */
export const NOT_BUILT = ROADMAP_NOT_BUILT;
export function builtLine(row: Pick<Row, "builtNote">): string {
  return row.builtNote ?? NOT_BUILT;
}

/** What "Live today" depends on besides the flags: whether a verification email can be sent (isMailAvailable). */
export interface LiveState {
  flags: Flags;
  mailAvailable: boolean;
}

/**
 * What a row's "Live today" column says in this state, and whether its link is shown:
 * - the line's own feature off (a hub section through featureEnabled, the Moodle import by its own flag): the
 *   row's `offText`, no link;
 * - on, with MakeItSo's alumni directory off and a line written for that state: `alumniOffText` (career pages
 *   then show "Find Davidson alumni");
 * - on, with the directory on but no way to verify an address (no mail provider) and a line written for that
 *   state: `unverifiableText` (career pages then show "Alumni open once your email is verified" to everyone);
 * - otherwise `text`.
 * `concept` is the row's `conceptText` while the alumni directory concept is on (alumniPreviewEnabled, which
 * needs Careers too), else null: fictional profiles are then live in the app, and the row that talks about alumni
 * says so, on a line of its own under the columns ("Also live today: …", like the prep sheet's).
 */
export interface LiveLine {
  text: string;
  linked: boolean;
  concept: string | null;
}

export function liveLine(live: Row["live"], { flags, mailAvailable }: LiveState): LiveLine {
  const concept =
    live.conceptText !== null && alumniPreviewEnabled(flags) ? live.conceptText : null;
  const on =
    live.needs === null ||
    (live.needs === "moodle" ? flags.moodle : featureEnabled(flags, live.needs));
  if (!on) return { text: live.offText ?? live.text, linked: false, concept };
  const alumniOn = featureEnabled(flags, "alumni");
  const text =
    live.alumniOffText !== null && !alumniOn
      ? live.alumniOffText
      : live.unverifiableText !== null && alumniOn && !mailAvailable
        ? live.unverifiableText
        : live.text;
  return { text, linked: true, concept };
}

/** What the appointment prep sheet's line starts with: it is live too, and not one of the three columns. */
export const ALSO_LIVE = "Also live today:";

const LIVE_LINK =
  "inline-flex min-h-11 items-center gap-1 rounded-sm font-semibold link md:min-h-0";

function ColumnLabel({ children }: { children: React.ReactNode }) {
  return (
    <dt className="mb-1 text-xs font-medium tracking-label text-fg-3 uppercase">{children}</dt>
  );
}

/**
 * One row: the topic as its heading, then the three columns as a description list (side by side from 900px,
 * stacked below, always with their labels: nothing depends on hover or on a header row out of sight).
 *
 * - Live today: the line for the current switches and a link to the real feature (`live`, from liveLine above).
 *   While the feature's flag is off the row says so instead and shows no link, so the column is true in every
 *   state.
 * - What support would add: always "Proposed" first, and under it "Not connected. Not built." (or, for
 *   the one row about something that exists, that it is built and who has not reviewed it: builtLine).
 * - The ask: the request, then the office it would go to.
 * - On the Alumni row while the alumni directory concept is on, one line under the columns: "Also live today:"
 *   and that a page of fictional profiles exists (no link: the line discloses the page, it does not send
 *   anyone to it).
 * - On a row an appointment is part of, one line under the columns: "Also live today:", what the appointment
 *   prep sheet does for that office, and its link by the name every entry point uses ("Prepare for an
 *   appointment"; the sentence says which version). Under the columns and not in the first one, so the row stays
 *   short enough for the page to print on two sheets.
 * - Last, quietly: the vendor's or college's page the row rests on, and the day it was checked.
 */
export function RoadmapRow({ row, live }: { row: Row; live: LiveLine }) {
  const prep = row.live.prepSheet;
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
            <p>{live.text}</p>
            {live.linked ? (
              <Link href={row.live.href} className={cn(LIVE_LINK, "md:mt-1")}>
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
            <p className="mt-1 text-xs text-fg-3" data-testid="roadmap-built">
              {builtLine(row)}
            </p>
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
      {prep ? (
        <p className="mt-3 text-sm text-fg md:mt-4" data-testid="roadmap-prep">
          <b className="font-semibold">{ALSO_LIVE}</b> {prep.text}{" "}
          <Link href={prepHref(prep.audience)} className={LIVE_LINK}>
            {PREP_LINK_LABEL}
            <ArrowRight aria-hidden className="size-3.5 print:hidden" />
          </Link>
        </p>
      ) : null}
      {live.concept ? (
        <p className="mt-3 text-sm text-fg md:mt-4" data-testid="roadmap-concept">
          <b className="font-semibold">{ALSO_LIVE}</b> {live.concept}
        </p>
      ) : null}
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
