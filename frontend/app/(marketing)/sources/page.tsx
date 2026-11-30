import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { InfoPage, InfoSection } from "@/app/(marketing)/_components/info-page";
import { ReportCorrection } from "@/app/(marketing)/_components/report-correction";
import { OFFICES_SECTION_ID, officeListingHref, publicPages } from "@/app/(marketing)/_lib/pages";
import { ExternalLink } from "@/app/(marketing)/sources/_components/external-link";
import { SourceList } from "@/app/(marketing)/sources/_components/source-list";
import { officeListings } from "@/app/(marketing)/sources/_lib/offices";
import { formatCheckedDate, formatMoment, sourceRows } from "@/app/(marketing)/sources/_lib/rows";
import { provenance, SourceLine } from "@/components/ui/source-tag";
import { routes } from "@/lib/routes";
import { SOURCES } from "@/lib/sources";
import { now } from "@/server/clock";
import { readEnv } from "@/server/env";
import { featureEnabled, loadFlags } from "@/server/features";
import { MissingFixtureError } from "@/server/http/fixtures";
import { loadSupportContact } from "@/server/support";
import { getSourceStatuses, type SourceStatus } from "@/server/sync";

export const metadata: Metadata = {
  title: publicPages.sources.title,
  description:
    "Every source MakeItSo uses: what it is, how and how often it is read, when that last worked, and what MakeItSo says about each Davidson office.",
};

/**
 * /sources (public): where MakeItSo's information comes from, for anyone who wants to check it, and first of all
 * for the Davidson staff whose pages it copies from.
 *
 *   1. Sources: one row per source of lib/sources.ts (./_lib/rows.ts): what is taken, how, how often, and the
 *      last successful sync or the last hand-check. A source whose feature flag is off is not listed.
 *   2. Offices: what MakeItSo says about each Davidson office (./_lib/offices.ts), in short: every entry by name,
 *      linked to the page it came from, with the day it was checked. Each office's full listing, word for word,
 *      is its own page (./[office]/page.tsx) so it prints alone: the stored entry and programs, and the
 *      sentences career pages add about them.
 *   3. What MakeItSo does not read. Each line must stay true: change it with the behaviour.
 *
 * Rendered per request (flags, the support contact and sync times are read now, never at build): "Report a
 * correction" goes to the SUPPORT_EMAIL address when one is set. The sync statuses are optional: when
 * they cannot be read the synced rows say "status unavailable" and the rest of the page is unchanged. No client
 * JavaScript of its own. Not a hub section: linked from the public footers and the privacy notice only.
 */
export default async function SourcesPage() {
  await connection();
  const at = now();
  const timeZone = readEnv("APP_TIMEZONE");
  const flags = loadFlags();
  const contact = loadSupportContact();
  const careersOn = featureEnabled(flags, "careers");
  const rows = sourceRows(flags, await loadStatuses(at));
  const offices = officeListings();
  const programCount = offices.reduce((sum, listing) => sum + listing.programs.length, 0);

  return (
    <InfoPage
      wide
      title={publicPages.sources.title}
      lead={
        <>
          <p>
            MakeItSo is an <b>independent student project</b>, not a Davidson College service. It
            brings together public Davidson information and what each student types in. This page
            lists every source, how MakeItSo gets it and when that last worked, and then what
            MakeItSo says about each Davidson office.
          </p>
          <p>
            The source is always right. When MakeItSo and the Registrar, Degree Works or an office’s
            own page differ, MakeItSo is the one that is wrong.
          </p>
        </>
      }
    >
      <InfoSection id="sources" title="Sources" plainLists>
        <p>
          Each kind of information on MakeItSo, how it is obtained and how often. Sync times were
          read when this page loaded, {formatMoment(at, timeZone)}.
        </p>
        <SourceList rows={rows} timeZone={timeZone} />
      </InfoSection>

      <InfoSection
        id={OFFICES_SECTION_ID}
        title="What MakeItSo says about each Davidson office"
        plainLists
      >
        <p>
          MakeItSo keeps a list of {offices.length} Davidson offices and {programCount} of their
          programs, typed in by hand from each office’s public pages. Students see these entries on
          Today, as program deadlines{careersOn ? ", and on career pages" : ""}. Every entry is
          named below with the page it links to and the day it was last checked. Choose an office to
          read its whole listing, word for word, on a page you can print: the entry and each program
          as stored
          {careersOn
            ? ", and every sentence of MakeItSo’s own that career pages add about that office’s programs"
            : ""}
          .
        </p>
        <ReportCorrection contact={contact} what="Is your office’s listing wrong or out of date?" />
        <ul className="mt-2 flex flex-col gap-8" data-testid="office-listings">
          {offices.map(({ office, programs, source, checkedAt }) => (
            <li
              key={office.slug}
              id={`office-${office.slug}`}
              {...provenance([source])}
              data-office={office.slug}
            >
              <h3 className="font-display text-lg font-strong tracking-title text-fg">
                <Link
                  href={officeListingHref(office.slug)}
                  className="inline-flex min-h-11 items-center link md:min-h-0"
                >
                  {office.name}
                </Link>
              </h3>
              <SourceLine className="mt-0.5">
                {SOURCES[source].label}: typed in by hand from this office’s public pages · last
                checked {formatCheckedDate(checkedAt)}
              </SourceLine>
              {programs.length > 0 ? (
                <ul className="mt-2 divide-y divide-line border-y border-line text-sm">
                  {programs.map((program) => (
                    <li
                      key={program.slug}
                      data-source={program.source}
                      className="flex flex-col justify-between gap-x-4 py-1 md:flex-row md:items-baseline md:py-2"
                    >
                      <ExternalLink href={program.url} className="font-medium">
                        {program.name}
                      </ExternalLink>
                      <span className="shrink-0 pb-2 text-xs text-fg-3 md:pb-0">
                        Checked {formatCheckedDate(program.verifiedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-fg-2" data-source={source}>
                  The office’s own entry only; no programs are listed.
                </p>
              )}
            </li>
          ))}
        </ul>
      </InfoSection>

      <InfoSection id="not-read" title="What MakeItSo does not read">
        <ul>
          <li>
            <b>Davidson sign-in.</b> MakeItSo has accounts of its own and never asks for a Davidson
            password.
          </li>
          <li>
            <b>Banner, Degree Works and WebTree.</b> MakeItSo is not connected to them and holds no
            letter grades, transcripts or degree audits. It links to them, and a plan is what the
            student typed in.
          </li>
          <li>
            <b>Handshake and Davidson Connect.</b> MakeItSo links to Handshake and reads nothing
            from it. It is not connected to Davidson Connect and receives none of its data.
          </li>
          <li>
            <b>LinkedIn.</b> MakeItSo never fetches LinkedIn pages.
          </li>
        </ul>
        <p>
          What MakeItSo stores about its own students is in the{" "}
          <Link href={routes.privacy()} className="font-semibold link">
            privacy notice
          </Link>
          . Faculty and staff: see{" "}
          <Link href={publicPages.staff.href} className="font-semibold link">
            {publicPages.staff.title}
          </Link>
          .
        </p>
      </InfoSection>
    </InfoPage>
  );
}

/** The sync statuses, or null when they cannot be read (logged; a missing test fixture is never hidden). */
async function loadStatuses(at: Date): Promise<SourceStatus[] | null> {
  try {
    return await getSourceStatuses(at);
  } catch (error) {
    if (error instanceof MissingFixtureError) throw error;
    console.error("[sources] could not load the source statuses:", error);
    return null;
  }
}
