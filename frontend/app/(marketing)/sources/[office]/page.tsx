import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { InfoPage } from "@/app/(marketing)/_components/info-page";
import { ReportCorrection } from "@/app/(marketing)/_components/report-correction";
import { joinWords } from "@/app/(marketing)/_lib/claims";
import { OFFICES_SECTION_ID, publicPages } from "@/app/(marketing)/_lib/pages";
import { ExternalLink } from "@/app/(marketing)/sources/_components/external-link";
import {
  addressWords,
  careerSentences,
  officeListing,
  type CareerSentence,
} from "@/app/(marketing)/sources/_lib/offices";
import { formatCheckedDate } from "@/app/(marketing)/sources/_lib/rows";
import { provenance, SourceLine } from "@/components/ui/source-tag";
import { SOURCES } from "@/lib/sources";
import type { Program } from "@/lib/types/content";
import { SUMMER_OFFICE_PROGRAMS } from "@/server/content/career-activities";
import { featureEnabled, loadFlags } from "@/server/features";
import { loadSupportContact } from "@/server/support";

/**
 * /sources/<office> (public): what MakeItSo says about one Davidson office, word for word, on a page of its own so
 * a member of staff can print it, mark it up and send a correction. Three parts, and the page claims to be
 * everything only because it has all three:
 *
 *   1. The office's entry (name, description, services).
 *   2. Each of its programs with every stored field: the amount and the deadline text exactly as stored, the
 *      dates Due soon uses, who it is for, the link students follow, the pages it was checked against and the day
 *      it was checked. Nothing is summarised or reworded.
 *   3. "On career pages": every sentence of MakeItSo's own that a career page shows beside this office's name
 *      (./_lib/offices.ts careerSentences: the Summers card's one line about an office program, and the
 *      description of an "At Davidson" resource that is the office's program or page), each with the career
 *      pages it appears on. These are not the office's words and the part says so. Left out when there are none.
 *
 * What students are shown and what is only kept are told apart, because they differ: pages show a program's name,
 * amount, deadline text, due dates, audience and link (Today's Due soon and Opportunities, the career pages), an
 * office's name as the source of its programs, and on career pages the sentences of part 3. A program's stored
 * description and an office's description and services are background: no page shows them. They are listed under
 * "Background, not shown to students", and the programs whose description the AI summer picks may read as the
 * model's one line about them (SUMMER_OFFICE_PROGRAMS, server/ai/summer-catalog.ts: cut to 280 characters, never
 * shown) say so.
 *
 * The listing is curated content (server/content/offices.ts), one page per office; an unknown office is a 404.
 * Rendered per request, for the support contact (server/support.ts: the SUPPORT_EMAIL address when one is set,
 * never read at build time: "Report a correction" shows the address, on screen and on paper) and for the Careers
 * switch (while FEATURE_CAREERS is off no student sees part 3, and it says so).
 */

type PageProps = { params: Promise<{ office: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const listing = officeListing((await params).office);
  if (!listing) notFound();
  return {
    title: `What MakeItSo says about ${listing.office.name}`,
    description: `What MakeItSo says about ${listing.office.name}, word for word, with the page each entry came from and the day it was checked.`,
  };
}

/** One titled part of the listing (the look of InfoSection, without its prose list styles). */
function Part({
  id,
  title,
  children,
}: {
  id: string;
  title: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="border-t border-line pt-6">
      <h2 id={id} className="font-display text-lg font-strong tracking-title text-fg md:text-xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-4">
      <dt className="text-sm font-semibold text-fg">{label}</dt>
      <dd className="min-w-0 text-sm text-fg-2">{children}</dd>
    </div>
  );
}

function AddressList({ urls }: { urls: readonly string[] }) {
  return (
    <ul className="flex flex-col">
      {urls.map((url) => (
        <li key={url}>
          <ExternalLink href={url}>{addressWords(url)}</ExternalLink>
        </li>
      ))}
    </ul>
  );
}

/** The label of what is kept with an entry but never shown to students on a page. */
const BACKGROUND_LABEL = "Background, not shown to students";

function ProgramEntry({ program }: { program: Program }) {
  return (
    <li
      id={program.slug}
      data-source={program.source}
      className="break-inside-avoid py-5"
      data-testid="program-entry"
    >
      <h3 className="font-display text-lg font-strong tracking-title text-fg">{program.name}</h3>
      <dl className="mt-2 flex flex-col gap-2">
        {program.amount ? <Field label="Amount">{program.amount}</Field> : null}
        {program.deadlineText ? <Field label="Deadline">{program.deadlineText}</Field> : null}
        {program.deadlines.length > 0 ? (
          <Field label="Dates shown as due">
            <ul className="flex flex-col gap-0.5">
              {program.deadlines.map((deadline) => (
                <li key={`${deadline.label}:${deadline.date}`}>
                  {deadline.label}: {formatCheckedDate(deadline.date)}
                </li>
              ))}
            </ul>
          </Field>
        ) : null}
        {program.audience ? <Field label="Who it is for">{program.audience}</Field> : null}
        <Field label="Links to">
          <AddressList urls={[program.url]} />
        </Field>
        <Field label={`Checked ${formatCheckedDate(program.verifiedAt)} against`}>
          <AddressList urls={program.sources} />
        </Field>
        {program.description ? (
          <Field label={BACKGROUND_LABEL}>
            <span data-testid="program-background">{program.description}</span>
            {SUMMER_OFFICE_PROGRAMS.includes(program.slug) ? (
              <span className="mt-1 block text-fg-3" data-testid="program-ai-note">
                The optional AI summer suggestions may read the opening of this background when
                choosing among programs.
              </span>
            ) : null}
          </Field>
        ) : null}
      </dl>
    </li>
  );
}

/** One sentence career pages show about the office: where, the words, and the career pages that show it. */
function CareerSentenceEntry({ sentence }: { sentence: CareerSentence }) {
  return (
    <li className="break-inside-avoid py-4" data-testid="career-sentence" data-card={sentence.card}>
      <p className="text-sm font-semibold text-fg">
        <ExternalLink href={sentence.url}>{sentence.name}</ExternalLink>
      </p>
      <p className="mt-1 text-base text-fg" data-testid="career-sentence-text">
        {sentence.description}
      </p>
      <p className="mt-1 text-sm text-fg-2">
        In “{sentence.card}” on{" "}
        {sentence.careers.length === 1 ? "the career page" : "the career pages"}{" "}
        {joinWords(sentence.careers.map((career) => career.name))}.
      </p>
    </li>
  );
}

export default async function OfficeListingPage({ params }: PageProps) {
  const listing = officeListing((await params).office);
  if (!listing) notFound();
  // Read per request, never at build time.
  await connection();
  const contact = loadSupportContact();
  const careersOn = featureEnabled(loadFlags(), "careers");
  const { office, programs, source, checkedAt } = listing;
  const count = programs.length === 1 ? "1 program" : `${programs.length} programs`;
  const sentences = careerSentences(office);
  const sentenceCount = sentences.length === 1 ? "1 sentence" : `${sentences.length} sentences`;

  return (
    <InfoPage
      eyebrow="What MakeItSo says about this office"
      title={office.name}
      lead={
        <>
          <p data-testid="office-lead">
            This is what MakeItSo says about this office, word for word: the office’s entry and{" "}
            {programs.length === 0 ? "no programs" : count} as stored, with what students are shown
            and the background kept with it
            {sentences.length > 0
              ? `, and the ${sentenceCount} of MakeItSo’s own that career pages add about them`
              : ""}
            . The entry and the programs were typed in by hand from the office’s public pages, which
            are linked beside each entry. MakeItSo is an <b>independent student project</b>, not a
            Davidson College service, and the College has not reviewed this listing.
          </p>
          <p data-testid="office-shown">
            Where a program appears to students (Today’s deadlines, the career pages), they are
            shown its name, amount, deadline, audience and link
            {sentences.length > 0
              ? ", and on a career page a one-line description written by MakeItSo, listed under “On career pages” below"
              : ""}
            . To keep a copy, print this page from your browser.
          </p>
        </>
      }
    >
      <div {...provenance([source])} className="flex flex-col gap-10 print:gap-6">
        <div className="flex flex-col gap-2">
          <SourceLine testId="office-source-line">
            {SOURCES[source].label}: typed in by hand from this office’s public pages · last checked{" "}
            {formatCheckedDate(checkedAt)}
          </SourceLine>
          <ReportCorrection
            contact={contact}
            what="Is something here wrong or out of date?"
            className="text-base text-fg-2"
          />
          <p className="print:hidden">
            <Link
              href={`${publicPages.sources.href}#${OFFICES_SECTION_ID}`}
              className="inline-flex min-h-11 items-center font-semibold link md:min-h-0"
            >
              All offices and sources
            </Link>
          </p>
        </div>

        <Part id="office-entry" title="The office’s entry">
          <div data-source={source} data-testid="office-entry" className="mt-3 flex flex-col gap-3">
            <p className="text-base text-fg-2">
              Students see this office’s name beside its programs. The description and the services
              below are background kept with the entry; no page shows them to students.
            </p>
            <dl className="flex flex-col gap-2">
              <Field label="Name">{office.name}</Field>
              <Field label="Links to">
                <AddressList urls={[office.url]} />
              </Field>
              <Field label={`Checked ${formatCheckedDate(office.verifiedAt)} against`}>
                <AddressList urls={office.sources} />
              </Field>
              {office.description ? (
                <Field label={BACKGROUND_LABEL}>{office.description}</Field>
              ) : null}
              {office.services.length > 0 ? (
                <Field label="Services, not shown to students">
                  <ul className="flex list-disc flex-col gap-0.5 pl-5">
                    {office.services.map((service) => (
                      <li key={service}>{service}</li>
                    ))}
                  </ul>
                </Field>
              ) : null}
            </dl>
          </div>
        </Part>

        {programs.length > 0 ? (
          <Part
            id="office-programs"
            title={
              <>
                Programs <span className="font-sans text-sm font-medium text-fg-3">{count}</span>
              </>
            }
          >
            <ul className="mt-1 divide-y divide-line">
              {programs.map((program) => (
                <ProgramEntry key={program.slug} program={program} />
              ))}
            </ul>
          </Part>
        ) : null}

        {sentences.length > 0 ? (
          <Part
            id="office-career-pages"
            title={
              <>
                On career pages{" "}
                <span className="font-sans text-sm font-medium text-fg-3">{sentenceCount}</span>
              </>
            }
          >
            <div data-testid="career-sentences" className="mt-3 flex flex-col gap-1">
              <p className="text-base text-fg-2">
                Career pages describe some of this office’s programs and pages in a sentence beside
                the office’s name. <b className="font-semibold text-fg">MakeItSo wrote these</b>;
                they are not the office’s words. Every one is below, with the career pages it
                appears on.
                {careersOn
                  ? ""
                  : " The Careers pages are switched off right now, so no student sees them."}
              </p>
              <ul className="divide-y divide-line">
                {sentences.map((sentence) => (
                  <CareerSentenceEntry
                    key={`${sentence.card}:${sentence.name}:${sentence.description}`}
                    sentence={sentence}
                  />
                ))}
              </ul>
            </div>
          </Part>
        ) : null}
      </div>
    </InfoPage>
  );
}
