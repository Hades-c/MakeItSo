import type * as React from "react";
import Link from "next/link";
import { provenance, SourceLine, SourceLink } from "@/components/ui/source-tag";
import { PREP_AUDIENCE_LABELS } from "@/lib/prep";
import { routes } from "@/lib/routes";
import {
  PREP_DATE_DAYS,
  PREP_NOT_CHECKED,
  PREP_QUESTION_LINES,
  PREP_SCOPE_LINE,
  PREP_UNOFFICIAL,
  type PrepRequirement,
  type PrepSheet,
  type PrepTerm,
} from "../_lib/sheet";
// The shell-hiding print rules of the WebTree print view ([data-plan-print]), then this sheet's own.
import "../../_components/print.css";
import "./prep.css";

/**
 * The appointment prep sheet (/plan/prep): one page a student prints, or shows on a phone, at a meeting with their
 * adviser or at the Matthews Center. A server component with no script of its own; every word comes from the view
 * model (../_lib/sheet.ts), which is built only from what the student typed into MakeItSo and the curated,
 * sourced content.
 *
 * On screen it is a card; on paper it is the only thing printed (it carries `data-plan-print`, so print.css hides
 * the shell and everything around it) on one Letter page, black on white in either theme (prep.css). Elements
 * that only make sense on a screen (the links that lead to where something can be typed) carry `data-print-hide`.
 * It uses no <header>, <nav> or <aside>: print.css hides those elements wherever they are.
 *
 * Order, top to bottom: the title with the version's name and the day; the scope line in body-size type
 * (unofficial, typed by the student, whose project MakeItSo is, general graduation requirements only, Degree
 * Works is the college's degree audit); who the student is; this term's and next term's courses; the unofficial
 * tracker's open items, with "Verify in Degree Works." (the words the tracker itself carries in My plan); the
 * chosen career paths and goals and, for the Matthews Center, the summer plans; the Registrar's upcoming dates
 * with their source; for the Matthews Center, the appointment link the center publishes; then "Questions I want
 * to ask" as blank ruled lines. Lists that are short by nature (the student's facts, the open requirements, the
 * paths and goals) run inline, so a typical student's sheet fits the page.
 *
 * Everything a student typed can be one long unbroken string (a pasted link as a course title, a 100-character
 * name): the sheet is `wrap-anywhere`, so such text breaks inside the sheet and never widens the page. The
 * printed appointment address breaks the same way at the narrowest phones.
 *
 * Provenance: the student's own entries are named as such once, by the scope line (they carry no per-row label:
 * the whole sheet is theirs). The Registrar's dates are one single-source list with its SourceLine, and the
 * appointment link names Handshake as the link itself.
 */

const SECTION_TITLE = "text-sm font-strong text-fg";
const ROWS = "mt-1 flex flex-col gap-0.5 text-sm text-fg";
const EMPTY = "mt-1 text-sm text-fg-2";
/** A link shown on screen only: 44px tall on a phone, 24px from there (two of them can sit on adjacent lines). */
const SCREEN_LINK = "inline-flex min-h-11 items-center text-sm font-medium link md:min-h-6";

function Section({
  id,
  title,
  meta,
  children,
}: {
  id: string;
  title: string;
  /** Said after the title in quieter words: the term, a count. */
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} data-testid={id} className="min-w-0">
      <h3 id={id} className={SECTION_TITLE}>
        {title}
        {meta ? (
          <>
            {" "}
            <span className="font-medium text-fg-2">· {meta}</span>
          </>
        ) : null}
      </h3>
      {children}
    </section>
  );
}

function TermCourses({ id, title, term }: { id: string; title: string; term: PrepTerm }) {
  return (
    <Section
      id={id}
      title={title}
      meta={term.courses.length > 0 ? `${term.label} · ${term.credits}` : term.label}
    >
      {term.courses.length === 0 ? (
        <>
          <p className={EMPTY}>No courses typed for {term.label} yet.</p>
          <p data-print-hide>
            <Link href={routes.plan("four-year")} className={SCREEN_LINK}>
              Add courses in My plan
            </Link>
          </p>
        </>
      ) : (
        <ul className={ROWS}>
          {term.courses.map((course) => (
            <li key={course.id} className="flex items-baseline gap-2">
              <span className="font-mono font-semibold whitespace-nowrap">{course.code}</span>
              <span className="min-w-0 flex-1">{course.title}</span>
              <span className="shrink-0 text-fg-2">{course.status}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** A labelled run of short entries on one flowing line: "Label (n): one · two · three". */
function InlineGroup({
  label,
  count,
  testId,
  children,
}: {
  label: string;
  count?: number;
  testId?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-1 text-sm text-fg" data-testid={testId}>
      <dt className="inline font-semibold">
        {label}
        {count !== undefined ? <span className="font-medium text-fg-2"> ({count})</span> : null}:
      </dt>{" "}
      <dd className="inline">{children}</dd>
    </div>
  );
}

/** Entries as an inline list, a middle dot between them (the entries themselves contain commas). */
function InlineList({ items }: { items: readonly { key: string; node: React.ReactNode }[] }) {
  return (
    <ul className="inline">
      {items.map((item, index) => (
        <li key={item.key} className="inline">
          {item.node}
          {index < items.length - 1 ? <span aria-hidden> · </span> : null}
        </li>
      ))}
    </ul>
  );
}

function RequirementGroup({ label, rows }: { label: string; rows: readonly PrepRequirement[] }) {
  if (rows.length === 0) return null;
  return (
    <InlineGroup label={label} count={rows.length}>
      <InlineList
        items={rows.map((row) => ({
          key: row.id,
          node: (
            <>
              {row.name}
              {row.course ? <span className="text-fg-2"> ({row.course})</span> : null}
            </>
          ),
        }))}
      />
    </InlineGroup>
  );
}

function NameGroup({
  label,
  names,
  empty,
  testId,
}: {
  label: string;
  names: readonly string[];
  empty: string;
  testId: string;
}) {
  return (
    <InlineGroup label={label} testId={testId}>
      {names.length === 0 ? (
        <span className="text-fg-2">{empty}</span>
      ) : (
        <InlineList items={names.map((name) => ({ key: name, node: name }))} />
      )}
    </InlineGroup>
  );
}

export function PrepSheetView({ sheet }: { sheet: PrepSheet }) {
  const { student, requirements } = sheet;
  const noOpenItems =
    requirements.open.length + requirements.thisTerm.length + requirements.planned.length === 0;
  const facts: [string, string][] = [
    ["Name", student.name || "No name typed"],
    ["Class year", `${student.classYear} · ${student.standing}`],
    ["Majors", student.majors.length > 0 ? student.majors.join("; ") : "None chosen yet"],
    ["Minors", student.minors.length > 0 ? student.minors.join("; ") : "None chosen"],
  ];

  return (
    <article
      data-plan-print
      data-prep-sheet={sheet.audience}
      aria-labelledby="prep-sheet-title"
      className="mx-auto flex w-full max-w-3xl flex-col gap-4 rounded-xl border border-line bg-surface p-4 wrap-anywhere text-fg shadow-card md:p-7"
    >
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2
            id="prep-sheet-title"
            className="font-display text-lg font-strong tracking-title text-fg"
          >
            Appointment prep sheet{" "}
            <span className="font-sans text-sm font-semibold text-fg-2">
              · {PREP_AUDIENCE_LABELS[sheet.audience]}
            </span>
          </h2>
          <p className="text-xs text-fg-2" data-testid="prep-made">
            Made on {sheet.madeOn}
          </p>
        </div>
        <p className="mt-1.5 text-base text-fg" data-testid="prep-scope">
          {PREP_SCOPE_LINE}
        </p>
      </div>

      <dl
        data-prep-facts
        data-testid="prep-student"
        className="flex flex-wrap gap-x-6 gap-y-1 border-y border-line py-2"
      >
        {facts.map(([label, value]) => (
          <div key={label} className="flex min-w-0 items-baseline gap-1.5">
            <dt className="shrink-0 text-xs font-medium text-fg-2">{label}</dt>
            <dd className="min-w-0 text-sm font-semibold text-fg">{value}</dd>
          </div>
        ))}
      </dl>

      <div data-prep-cols className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        <TermCourses id="prep-this-term" title="This term" term={sheet.current} />
        <TermCourses id="prep-next-term" title="Next term" term={sheet.next} />
      </div>

      <Section id="prep-requirements" title="General graduation requirements: open items">
        <p className="text-sm text-fg-2">
          {PREP_UNOFFICIAL} {PREP_NOT_CHECKED}
        </p>
        {noOpenItems ? (
          <p className={EMPTY}>
            No open items: a course typed as completed is tagged for each of the{" "}
            {requirements.total}.
          </p>
        ) : (
          <dl>
            <RequirementGroup label="Nothing in the plan yet" rows={requirements.open} />
            <RequirementGroup label="In progress this term" rows={requirements.thisTerm} />
            <RequirementGroup label="Planned for a later term" rows={requirements.planned} />
          </dl>
        )}
        <p className="mt-1 text-xs text-fg-2">
          {!noOpenItems && requirements.completedCount > 0
            ? `Not listed: ${requirements.completedCount} of the ${requirements.total} that a course typed as completed is tagged for. `
            : null}
          {requirements.creditsLine} {requirements.rulesNote}
        </p>
      </Section>

      <Section
        id="prep-paths"
        title={sheet.summers ? "Career paths, goals and summer plans" : "Career paths and goals"}
      >
        <dl>
          <NameGroup
            label="Career paths"
            names={sheet.careers}
            empty="none chosen yet"
            testId="prep-careers"
          />
          <NameGroup
            label="Goals"
            names={sheet.goals}
            empty="none chosen yet"
            testId="prep-goals"
          />
          {sheet.summers?.length === 0 ? (
            <InlineGroup label="Summer plans" testId="prep-summers">
              <span className="text-fg-2">none typed yet</span>
            </InlineGroup>
          ) : null}
          {sheet.summers?.map((summer) => (
            <InlineGroup key={summer.id} label={summer.term} testId="prep-summer">
              {summer.kind}, {summer.title}
              {summer.organization ? ` (${summer.organization})` : ""}
            </InlineGroup>
          ))}
        </dl>
        {sheet.careers.length === 0 || sheet.goals.length === 0 ? (
          <p data-print-hide>
            <Link href={routes.profile()} className={SCREEN_LINK}>
              Choose paths and goals in your profile
            </Link>
          </p>
        ) : null}
        {sheet.summers?.length === 0 ? (
          <p data-print-hide>
            <Link href={routes.plan("summer")} className={SCREEN_LINK}>
              Add summer plans in My plan
            </Link>
          </p>
        ) : null}
      </Section>

      <Section
        id="prep-dates"
        title="Upcoming Registrar dates"
        meta={`next ${PREP_DATE_DAYS} days`}
      >
        <div {...provenance(["registrar"])}>
          {sheet.dates.length === 0 ? (
            <p className={EMPTY}>
              No Registrar deadlines or registration dates for this student in the next{" "}
              {PREP_DATE_DAYS} days.
            </p>
          ) : (
            <ul className={ROWS}>
              {sheet.dates.map((date) => (
                <li key={date.id} data-source={date.source}>
                  <time dateTime={date.dateTime} className="font-semibold">
                    {date.when}
                  </time>{" "}
                  · {date.title}
                </li>
              ))}
            </ul>
          )}
          <SourceLine className="mt-1">
            From{" "}
            <a href={sheet.datesUrl} target="_blank" rel="noopener noreferrer" className="link">
              the Registrar’s academic calendar{" "}
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            , checked by MakeItSo on {sheet.datesChecked}
            {sheet.moreDates > 0
              ? `; ${sheet.moreDates} more in that time are listed there, some for other class years or particular situations`
              : null}
            . Dates can change: the Registrar’s page is the authority.
          </SourceLine>
        </div>
      </Section>

      {sheet.appointment ? (
        // The title runs into the sentence: one block of two or three lines at the end of the sheet.
        <section aria-labelledby="prep-appointment" data-testid="prep-appointment">
          <h3 id="prep-appointment" className={`inline ${SECTION_TITLE}`}>
            Book the appointment:
          </h3>{" "}
          <p className="inline text-sm text-fg" data-source="handshake">
            career advising appointments with the Matthews Center are booked in{" "}
            <SourceLink
              source="handshake"
              href={sheet.appointment.url}
              what={sheet.appointment.name}
            />{" "}
            (login required), at{" "}
            <span className="font-semibold">{sheet.appointment.printedUrl}</span>
          </p>
          <p className="text-xs text-fg-2">
            The Matthews Center publishes this link on{" "}
            <a
              href={sheet.appointment.publishedAt}
              target="_blank"
              rel="noopener noreferrer"
              className="link"
            >
              its Student Career Advising page <span className="sr-only">(opens in a new tab)</span>
            </a>
            ; MakeItSo checked it on {sheet.appointment.checked}.
          </p>
        </section>
      ) : null}

      <Section id="prep-questions" title="Questions I want to ask">
        <p className="mt-1 text-xs text-fg-2" data-print-hide>
          Blank lines for your own questions: write them in once the sheet is printed.
        </p>
        <div aria-hidden data-prep-lines>
          {Array.from({ length: PREP_QUESTION_LINES }, (_, index) => (
            <div key={index} className="h-8 border-b border-line-strong" />
          ))}
        </div>
      </Section>
    </article>
  );
}
