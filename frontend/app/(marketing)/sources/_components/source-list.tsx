import { TriangleAlert } from "lucide-react";
import { statusWords, type SourceRow } from "@/app/(marketing)/sources/_lib/rows";
import { SourceLink } from "@/components/ui/source-tag";
import { isPerStudentSource, SOURCES } from "@/lib/sources";

/**
 * /sources, part 1: the rows of ../_lib/rows.ts as a list. Each row is one source (`data-source`), named once by
 * its own link to the source's public page (SourceLink: the provenance note and the link in one), with what is
 * taken, how, how often and when it last worked as a small definition list, so it reads the same on a phone, on a
 * wide screen and on paper. A status that says something is wrong carries a warning icon beside its words.
 * Moodle is named without a link: content never links Moodle pages (docs/CONTRACTS.md "Content").
 */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-4">
      <dt className="text-sm font-semibold text-fg">{label}</dt>
      <dd className="text-sm text-fg-2">{children}</dd>
    </div>
  );
}

export function SourceList({ rows, timeZone }: { rows: readonly SourceRow[]; timeZone: string }) {
  return (
    <ul className="divide-y divide-line border-y border-line" data-testid="source-rows">
      {rows.map((row) => {
        const status = statusWords(row.status, timeZone);
        return (
          <li key={row.id} data-source={row.id} className="break-inside-avoid py-4">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="font-display text-lg font-strong tracking-title text-fg">
                <SourceLink
                  source={row.id}
                  href={isPerStudentSource(row.id) ? null : SOURCES[row.id].url}
                  what="its public page"
                />
              </h3>
              <p className="text-sm font-medium text-fg-2" data-testid="source-method">
                {row.method}
              </p>
            </div>
            <dl className="mt-2 flex flex-col gap-2">
              <Fact label="What MakeItSo takes">{row.what}</Fact>
              <Fact label="How">{row.how}</Fact>
              <Fact label="How often">{row.cadence}</Fact>
              <Fact label={status.label}>
                <span
                  className="inline-flex items-start gap-1.5"
                  data-testid="source-status"
                  data-problem={status.problem ? "" : undefined}
                >
                  {status.problem ? (
                    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  ) : null}
                  <span className={status.problem ? "font-medium text-fg" : undefined}>
                    {status.value}
                  </span>
                </span>
              </Fact>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
