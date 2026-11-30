import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { InfoPage, InfoSection } from "@/app/(marketing)/_components/info-page";
import { ReportCorrection, ReportTo } from "@/app/(marketing)/_components/report-correction";
import { publicPages } from "@/app/(marketing)/_lib/pages";
import {
  formatCheckedDate,
  REVIEW_SUMMARIES_SENTENCE,
  reviewSummariesOn,
} from "@/app/(marketing)/sources/_lib/rows";
import { NOT_TESTED, TESTED } from "@/app/(marketing)/staff/_lib/accessibility";
import { routes } from "@/lib/routes";
import { OWNER_STATEMENTS } from "@/server/content/owner-statements";
import { featureEnabled, loadFlags } from "@/server/features";
import { loadSupportContact } from "@/server/support";

export const metadata: Metadata = {
  title: publicPages.staff.title,
  description:
    "What MakeItSo is and is not, what it shows about courses and offices, what it stores and sends to its AI provider, how to ask for a correction or removal, and what its accessibility testing covers.",
};

/**
 * /staff (public): for the Davidson faculty and staff whose courses, offices and programs appear in MakeItSo. One
 * page that can be forwarded: what MakeItSo is and is not, what it shows about them, what it stores about
 * students and sends to its AI provider, how to get something corrected or removed, and an accessibility
 * statement.
 *
 * Every statement must stay true, and consistent with the privacy notice (../privacy/page.tsx): the same facts,
 * shorter, with a link to the notice for the full text. Change the words in the same commit as the behaviour.
 * - Nothing here says or implies that Davidson College runs, reviews, endorses or is connected to MakeItSo.
 * - A feature behind a flag is described only while it is on (ratings, the Moodle import, AI, the alumni
 *   directory, events); the page is rendered per request for that. Two things are still said while their switch
 *   is off, as the privacy notice says them: with the alumni directory off, that no directory, list or profile
 *   is shown, that career pages link the alumni channels Davidson's own pages point to, and that the list an
 *   earlier version showed is still in the public source code; with the Moodle import
 *   off, that a calendar link saved earlier is still stored until the student disconnects. "No review text" is
 *   said only as far as it is true: with RMP_SUMMARIES_ENABLED (and AI) on, review text is read for one AI
 *   request, and the ratings item and the AI section say so (reviewSummariesOn, ../sources/_lib/rows.ts).
 * - What a student's plan holds is said in full: the statuses a student can set include failed, dropped and
 *   withdrawn, and a pass/fail choice (lib/types/plan.ts). A registrar counts those as grade information, so the
 *   page never says "no grades" without them: it says no letter grades, GPA or transcripts.
 * - College data: Davidson's Artificial Intelligence Policy (read 2026-11-30) names four classes, Public,
 *   Internal, Restricted and Confidential, and allows the last three only on a college-provided platform or
 *   after review. MakeItSo is neither provided nor reviewed, so the page names all three.
 * - "Report a correction" and "report the barrier" go to the one support contact, read per request
 *   (server/support.ts): the SUPPORT_EMAIL address when one is set, else the project's public GitHub page.
 * - The accessibility statement says only what the tests check and what has not been done (./_lib/accessibility.ts,
 *   each claim tied to its test by tests/marketing/accessibility-statement.test.ts). No conformance claim.
 * - Nothing about the project's future, its maintainers or a wind-down is written here. Those are the owners'
 *   promises to make: they go in server/content/owner-statements.ts, which is empty until they decide, and the
 *   section that shows them is not rendered while it is.
 *
 * No client JavaScript of its own. Not a hub section: linked from the public footers.
 */
export default async function StaffPage() {
  await connection();
  const flags = loadFlags();
  const alumniOn = featureEnabled(flags, "alumni");
  const eventsOn = featureEnabled(flags, "events");
  const careersOn = featureEnabled(flags, "careers");
  const reviewSummaries = reviewSummariesOn(flags);
  const contact = loadSupportContact();

  return (
    <InfoPage
      title={publicPages.staff.title}
      lead={
        <p>
          MakeItSo is a course and career planner built by Davidson students for Davidson students.
          This page is for the people whose courses, offices and programs appear in it. It is an{" "}
          <b>independent student project</b>, <b>not a Davidson College service</b>: the College
          does not run, review or endorse it.
        </p>
      }
    >
      <InfoSection id="what-it-is" title="What MakeItSo is, and is not">
        <p>
          MakeItSo puts Davidson’s public course schedule, a four-year plan a student builds
          themselves{careersOn ? ", career paths" : ""} and campus deadlines in one place.
        </p>
        <ul>
          <li>
            <b>Not a college service.</b> It is run by students. No Davidson office is responsible
            for it.
          </li>
          <li>
            <b>No Davidson passwords.</b> MakeItSo has accounts of its own and never asks for a
            Davidson password.
          </li>
          <li data-testid="staff-records">
            <b>No college records.</b> It is not connected to Banner, Degree Works or WebTree, and
            it stores no letter grades, GPA, transcripts or degree audits. A student’s plan is what
            that student typed in, including a status the student sets for each course (planned,
            registered, in progress, completed, failed, dropped or withdrawn) and whether they chose
            pass/fail.
          </li>
          <li data-testid="staff-unofficial">
            <b>Not the official word.</b> Its requirement tracker is not a degree audit. In a
            student’s plan and on the appointment prep sheet a student may bring to you, it says
            that it is unofficial and to verify in Degree Works. When MakeItSo and the Registrar,
            Degree Works or an office’s own page differ, MakeItSo is the one that is wrong.
          </li>
          <li data-testid="staff-college-data">
            <b>Not approved for college data.</b> MakeItSo is not a college-provided or approved
            tool: do not put Internal, Restricted or Confidential college data in it. It asks
            students not to paste college records into it.
          </li>
        </ul>
      </InfoSection>

      <InfoSection id="what-it-shows" title="What it shows about courses and offices">
        <ul>
          <li>
            <b>Courses and instructors.</b> Sections, meeting times, seats and instructors’ names,
            as Davidson’s public course schedule lists them.
          </li>
          {flags.rmp ? (
            <li data-testid="staff-ratings">
              <b>Professor ratings.</b> Beside an instructor on a course page, MakeItSo shows that
              instructor’s RateMyProfessors rating: the overall score, the number of ratings,
              difficulty, the share who would take the instructor again, tag counts and a link to
              the profile. It stores and shows no review text, and it shows nothing when a name
              cannot be matched with confidence.
              {reviewSummaries ? (
                <span data-testid="staff-review-summaries"> {REVIEW_SUMMARIES_SENTENCE}</span>
              ) : null}
            </li>
          ) : null}
          <li>
            <b>Offices and programs.</b> A hand-typed list of Davidson offices and their programs,
            grants and deadlines, taken from each office’s public pages.
          </li>
          {eventsOn ? (
            <li data-testid="staff-events">
              <b>Events.</b> Public campus events from WildcatSync, the Hurt Hub, the Library and
              the Events Digest, each linked back to its own page.
            </li>
          ) : null}
          {alumniOn ? (
            <li data-testid="staff-alumni">
              <p>
                <b>Alumni.</b> A directory of people confirmed as Davidson alumni from public
                sources, shown on this site only to signed-in students with a verified @davidson.edu
                address. The{" "}
                <Link href={`${routes.privacy()}#alumni`} className="font-semibold link">
                  privacy notice
                </Link>{" "}
                says what is kept about each person.
              </p>
            </li>
          ) : careersOn ? (
            <li data-testid="staff-alumni-off">
              <p>
                <b>Alumni.</b> MakeItSo shows no alumni directory, no list of alumni and no alumni
                profiles. Its career pages link to the alumni channels Davidson’s own pages point to
                instead. The list an earlier version showed is still part of MakeItSo’s public
                source code; the{" "}
                <Link href={`${routes.privacy()}#alumni`} className="font-semibold link">
                  privacy notice
                </Link>{" "}
                says how to have an entry removed.
              </p>
            </li>
          ) : null}
        </ul>
        <p>
          Every source, how often it is read, and your own office’s listing, word for word, are on{" "}
          <Link href={publicPages.sources.href} className="font-semibold link">
            {publicPages.sources.title}
          </Link>
          .
        </p>
      </InfoSection>

      <InfoSection id="what-it-stores" title="What it stores about students">
        <p>For a student who creates an account, MakeItSo stores, in short:</p>
        <ul>
          <li>
            <b>Account:</b> name, email address and a one-way hash of the password.
          </li>
          <li>
            <b>Profile:</b> the majors and minors, graduation year, career interests and goals the
            student chooses.
          </li>
          <li>
            <b>Plan:</b> the courses the student adds, each with a status the student sets
            themselves (planned, registered, in progress, completed, failed, dropped or withdrawn)
            and whether they chose pass/fail, their WebTree list, the deadlines they keep from a
            syllabus and the summer activities they enter. No letter grades, GPA or transcripts.
          </li>
          <li>
            <b>Syllabi:</b> the deadlines found in a syllabus the student pastes, not the pasted
            text.
          </li>
          {flags.moodle ? (
            <li data-testid="staff-moodle">
              <b>Moodle calendar, if the student connects it:</b> the student’s own calendar link,
              stored encrypted, and the due dates it brings in. MakeItSo reads that one calendar
              with the link the student pastes; it never asks for a Moodle password, and from each
              event it keeps only the title, the due date, Moodle’s id for it and the course code.
            </li>
          ) : (
            <li data-testid="staff-moodle-off">
              <b>Moodle calendar, only where a student connected it earlier:</b> the import is
              switched off, so nobody can connect a Moodle calendar and MakeItSo reads none. A
              calendar link saved earlier is still stored, encrypted, until the student disconnects
              it or deletes their account, and the due dates it brought in stay in that student’s
              plan.
            </li>
          )}
        </ul>
        <p>
          There are no advertising or analytics trackers, and nothing is sold or shared for
          marketing. A student can download or delete everything stored about them at any time. The
          full list, with how long each thing is kept, is in the{" "}
          <Link href={routes.privacy()} className="font-semibold link">
            privacy notice
          </Link>
          .
        </p>
      </InfoSection>

      <InfoSection id="ai" title="What is sent to the AI provider">
        {flags.ai ? (
          <>
            <p>
              MakeItSo’s AI features use <b>Claude, a model made by Anthropic</b>, through
              MakeItSo’s own use of Anthropic’s commercial API. This is not an AI platform the
              College provides, and the College has not reviewed it. The features are{" "}
              <b>off until a student turns them on</b> in their profile and confirms they are 18 or
              older.
            </p>
            <p>When a student uses an AI feature, MakeItSo sends only what that feature needs:</p>
            <ul>
              <li>course codes and public catalog information;</li>
              <li>
                the courses in the student’s plan and the requirements they fill, their majors and
                minors, graduation year, class year, career interests and chosen goals;
              </li>
              {alumniOn ? (
                <li>
                  for a cold-email draft, what the alumni directory lists about the person it is
                  addressed to;
                </li>
              ) : null}
              <li>the goal or question the student types into that feature;</li>
              <li>
                the text of a syllabus the student pastes, sent once to find its deadlines and not
                kept.
              </li>
            </ul>
            {reviewSummaries ? (
              <p data-testid="staff-ai-review-summaries">
                One thing is sent that no student asks for. {REVIEW_SUMMARIES_SENTENCE}
              </p>
            ) : null}
            <p>
              It <b>never sends a student’s name, email address, account id or any grades</b>.
              Everything AI writes is marked “AI · verify with your advisor”. The details are in the{" "}
              <Link href={`${routes.privacy()}#ai`} className="font-semibold link">
                privacy notice
              </Link>
              .
            </p>
          </>
        ) : (
          <p data-testid="staff-ai-off">
            <b>AI features are switched off right now.</b> Nothing is sent to an AI provider.
          </p>
        )}
      </InfoSection>

      <InfoSection id="corrections" title="Ask for a correction or a removal">
        <p>
          If MakeItSo says something wrong about your course, your office or you, or shows something
          you want taken down, tell the students who run it.
        </p>
        <ReportCorrection contact={contact} what="To ask:" />
        <ul>
          <li>
            <p>
              <b>An office or program listing:</b> find your office on{" "}
              <Link href={publicPages.sources.href} className="font-semibold link">
                {publicPages.sources.title}
              </Link>
              , where each entry shows the page it was copied from and the day it was checked.
            </p>
          </li>
          <li>
            <b>A course or an instructor’s name:</b> these come straight from the public course
            schedule, so a fix made there reaches MakeItSo at its next sync. Tell us if MakeItSo
            shows it differently from the schedule.
          </li>
          {flags.rmp ? (
            <li>
              <b>A rating beside your name:</b> you can ask for it to be taken off MakeItSo, which
              can be set never to show a rating for a named instructor. MakeItSo cannot change what
              RateMyProfessors itself publishes.
            </li>
          ) : null}
          {alumniOn ? (
            <li>
              <p>
                <b>An entry in the alumni directory:</b> the{" "}
                <Link href={`${routes.privacy()}#alumni`} className="font-semibold link">
                  privacy notice
                </Link>{" "}
                says an entry is removed or corrected when the person asks.
              </p>
            </li>
          ) : null}
        </ul>
        <p>
          Corrections are made by hand by the students who run MakeItSo. Curated listings show the
          day they were last checked, so you can see whether a fix has been made.
        </p>
      </InfoSection>

      <InfoSection id="accessibility" title="Accessibility">
        <p>
          This statement says what MakeItSo’s tests check, and what has not been done. It is not a
          claim of conformance with any standard.
        </p>
        <h3 className="mt-2 font-semibold text-fg">What is tested</h3>
        <dl className="flex flex-col gap-3" data-testid="accessibility-tested">
          {TESTED.map((check) => (
            <div key={check.id}>
              <dt className="font-semibold text-fg">{check.title}</dt>
              <dd>{check.text}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-2 font-semibold text-fg">What is not</h3>
        <ul data-testid="accessibility-not-tested">
          {NOT_TESTED.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <h3 className="mt-2 font-semibold text-fg">Report a barrier</h3>
        <p data-testid="report-barrier">
          If something on MakeItSo is hard or impossible for you to use,{" "}
          <ReportTo contact={contact}>report the barrier</ReportTo>: say which page, what you were
          trying to do, and the browser and any assistive technology you use.
        </p>
      </InfoSection>

      {OWNER_STATEMENTS.length > 0 ? (
        <InfoSection id="from-the-owners" title="From the students who run MakeItSo">
          <p>
            These are commitments made by the students who run MakeItSo, in their own name. They are
            not commitments by Davidson College.
          </p>
          {OWNER_STATEMENTS.map((statement) => (
            <div key={statement.slug} id={statement.slug} data-testid="owner-statement">
              <h3 className="mt-2 font-semibold text-fg">{statement.title}</h3>
              <div className="mt-1 flex flex-col gap-2">
                {statement.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                <p className="text-sm text-fg-3">
                  Decided {formatCheckedDate(statement.decidedOn)}
                </p>
              </div>
            </div>
          ))}
        </InfoSection>
      ) : null}
    </InfoPage>
  );
}
