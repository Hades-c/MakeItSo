import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { SupportLink } from "@/app/(auth)/_components/support-link";
import { FooterLinks } from "@/app/(marketing)/_components/footer-links";
import { InfoSection as Section } from "@/app/(marketing)/_components/info-page";
import { joinWords } from "@/app/(marketing)/_lib/claims";
import { publicPages } from "@/app/(marketing)/_lib/pages";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { MAX_SYLLABUS_CHARS } from "@/lib/syllabus-text";
import { loadAiAllowsUnverified } from "@/server/ai/access";
import { alumniPreviewEnabled, featureEnabled, loadFlags } from "@/server/features";
import { loadSupportContact } from "@/server/support";

const SYLLABUS_LIMIT = MAX_SYLLABUS_CHARS.toLocaleString("en-US");

export const metadata: Metadata = {
  title: "Privacy",
  // Names no feature a switch can turn off (the Moodle import, the alumni directory): the notice itself says
  // which of them are on.
  description:
    "What MakeItSo stores, what its optional AI features send to Anthropic, where its information comes from, how long anything is kept, and how to export or delete your data.",
};

/** When this notice last changed (update it with every change to the text). */
const LAST_UPDATED = "November 30, 2026";

/**
 * /privacy (PLAN §3, §6.1 W3): the Lakeside privacy notice. Rendered per request only because of the owner's
 * temporary AI_ALLOW_UNVERIFIED switch (server/ai/access.ts), which changes who may use AI: the notice says which
 * accounts the AI features need in either state. Every statement here must stay true: the
 * retention periods match the models (verification codes valid 15 min and deleted after 24 h, per-user AI cache
 * 30 days, feed items 60 days, rate limits by window, the "signed in from this IP before" record 30 days
 * (server/auth/rate-limits.ts KNOWN_SIGN_IN_MS), AI usage counts 90 days under a pseudonym and the daily quota
 * counters about two days under a keyed hash of the mailbox, which deletion does not erase (server/ai/usage.ts,
 * server/ai/account-data.ts), reports with their shared answer, a hidden one up to a year (server/ai/reports.ts)),
 * the plan statuses and the pass/fail flag (lib/types/plan-constants.ts: outcomes the student records, never a
 * letter grade), the AI payload allow-list (server/ai/payloads.ts, the alumnus fields of a cold-email draft
 * included), that the alumni list is part of the public source code (server/content/alumni.ts), the
 * account data registry (server/account/erasers.ts: the built-in legacy erasers cover `courseplans`,
 * `careergoals` and the personal `aicaches` rows; legacy cold-email rows are keyed by name only and are not
 * covered), the cookies NextAuth sets, the mail adapter (server/auth/mailer.ts: Resend), pasted syllabi
 * (lib/syllabus-text.ts limit, server/syllabi: the text is sent once and never stored) and the Moodle import
 * (server/moodle: the encrypted feed URL, what is read from each event, the 6-hour sync). Change the text in the
 * same commit as the behaviour.
 *
 * Every sentence that names a feature or a data source follows that feature's switch, so the notice never
 * describes as current something that is turned off:
 *   - RMP_ENABLED: RateMyProfessors is named as a source only while ratings are on. Off, the notice says that no
 *     professor ratings are shown (nothing about what is or is not stored: that is the owner's to state);
 *   - FEATURE_ALUMNI (with Careers): the alumni directory's paragraphs, and "the alumni network" among the things
 *     cold-email drafts use. Off, the section says there is no alumni directory and that career pages only link
 *     Davidson's own channels (server/content/alumni-channels.ts), and still says how a person listed earlier asks
 *     for removal;
 *   - MOODLE_IMPORT_ENABLED: on, how the import works, in the present tense; off, that it is not available, what
 *     an earlier connection still holds, and how to remove it. The "what we store" and retention rows about the
 *     saved link stay in both states, because a link saved earlier is still stored until the student disconnects;
 *   - FEATURE_ALUMNI_PREVIEW: the Davidson Connect preview paragraph (sample profiles only: no real person's data,
 *     nothing sent);
 *   - SUPPORT_EMAIL: the Contact section prints the address as a mailto link; without it, the project's public
 *     GitHub page with the warning not to post private details there.
 * tests/w3/privacy-page.test.tsx pins the text of every state.
 *
 * The sections are InfoSection (../_components/info-page.tsx), shared with the information pages the notice and
 * its footer link: /sources (every source, and each office's listing) and /staff (for Davidson faculty and staff).
 */

function Retention({ what, how }: { what: string; how: string }) {
  return (
    <div className="grid gap-1 py-2.5 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-4">
      <dt className="font-semibold text-fg">{what}</dt>
      <dd className="text-fg-2">{how}</dd>
    </div>
  );
}

export default async function PrivacyPage() {
  // Read per request, never at build time.
  await connection();
  const aiWithoutVerifying = loadAiAllowsUnverified();
  const flags = loadFlags();
  const moodleOn = flags.moodle;
  const ratingsOn = flags.rmp;
  const alumniOn = featureEnabled(flags, "alumni");
  const alumniPreviewOn = alumniPreviewEnabled(flags);
  const contact = loadSupportContact();
  // The AI features a student could use with these switches (server/ai/gate.ts aiFeatureEnabled): the career ones
  // need Careers, cold-email drafts the alumni directory.
  const careersOn = featureEnabled(flags, "careers");
  const aiOn = flags.ai;
  const careerAiNames = [
    ...(careersOn ? ["career plans", "summer picks"] : []),
    ...(alumniOn ? ["cold-email drafts"] : []),
  ];
  const aiFeatureNames = [
    "course summaries",
    "plan suggestions",
    ...(careersOn ? ["career plans", "summer picks for a career path"] : []),
    ...(alumniOn ? ["cold-email drafts"] : []),
    "finding the deadlines in a pasted syllabus",
  ];
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 md:px-6">
          <Link
            href={routes.home()}
            aria-label="MakeItSo home"
            className="-m-1 inline-flex min-h-11 items-center rounded-md p-1"
          >
            <Wordmark />
          </Link>
          <Button asChild variant="ghost">
            <Link href={routes.login()}>Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 md:px-6 md:py-14">
        <p className="mb-3 text-xs font-medium tracking-label text-fg-3 uppercase">
          Last updated {LAST_UPDATED}
        </p>
        <h1 className="font-display text-xl font-strong text-fg md:text-2xl">
          Privacy at MakeItSo
        </h1>
        <p className="mt-4 text-base text-fg-2 md:text-lg">
          MakeItSo is an <b className="font-semibold text-fg">independent student project</b> for
          Davidson College students. It is{" "}
          <b className="font-semibold text-fg">not a Davidson College service</b>: the College does
          not run, review or endorse it, and it will never ask for your Davidson password.
        </p>

        <section
          className="mt-8 rounded-xl border border-line bg-surface p-5 shadow-card md:p-6"
          aria-labelledby="short-version"
        >
          <h2 id="short-version" className="text-xs font-medium tracking-label text-fg-3 uppercase">
            The short version
          </h2>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm text-fg md:text-base">
            <li>
              We store your account, your profile and your plan so the app works. No letter grades.
            </li>
            <li>
              AI features are off until you turn them on. When on, they send course and plan details
              to Anthropic, never your name, email or grades.
            </li>
            <li>No ads, no analytics trackers, and nothing is sold or shared for marketing.</li>
            <li>You can download everything we store about you, or delete it, at any time.</li>
          </ul>
        </section>

        <div className="mt-10 flex flex-col gap-10">
          <Section id="what-we-store" title="What we store">
            <p>When you create an account and use MakeItSo, we store:</p>
            <ul>
              <li>
                <b>Account:</b> your name, your email address, a one-way hash of your password
                (never the password itself), when your email was verified, and a session counter
                that lets you sign out on every device.
              </li>
              <li>
                <b>Profile:</b> the majors and minors, graduation year, first term, class standing,
                career interests and goals at Davidson you choose, whether you finished onboarding,
                and when you turned AI features on and confirmed you are 18 or older.
              </li>
              <li>
                <b>Your plan:</b> the courses you add (term, course, credits, whether you marked it
                pass/fail, and the status you give it: planned, registered, in progress or
                completed, or dropped, withdrawn or failed if you record that), your WebTree list,
                the deadlines you keep from a syllabus, the summer activities you enter, and plan
                suggestions you asked for. We never store letter grades.
              </li>
              <li>
                <b>Syllabi:</b> for each syllabus you paste, its course, term, when you added it and
                the deadlines MakeItSo found in it. Not the text you pasted (see AI features). The
                deadlines you choose to keep are part of your plan.
              </li>
              <li>
                <b>AI use (if you turn AI features on):</b> the AI results made for you, and daily
                counts of your AI requests (how many, for which feature, and how much text was
                processed), which enforce the daily limits. The counts are kept under a pseudonym
                made from your account id, not under your name or email address. If you report a
                shared AI answer (&ldquo;Report this summary&rdquo;), your account id, a keyed hash
                of your email address, the time and the reason, if you give one, are stored with
                that answer.
              </li>
              <li>
                {moodleOn ? (
                  <b>Moodle calendar (if you connect it):</b>
                ) : (
                  <b>Moodle calendar (only if you connected it earlier):</b>
                )}{" "}
                your Moodle calendar link, encrypted, when you connected it and when it last synced,
                and the due dates it brought in, which are part of your plan (see Moodle calendar
                import).
              </li>
              <li>
                <b>Security records:</b> one-time email codes and password-reset links (stored only
                as a hash), and short-lived counters that limit sign-in and sign-up attempts. Those
                counters hold your IP address or a hash of your email address. After a successful
                sign-in, a record that pairs a hash of your email address with a hash of the IP
                address you signed in from is kept for 30 days, so your own sign-ins keep working
                while someone else is guessing at your password.
              </li>
              <li>
                <b>From the earlier version of MakeItSo:</b> if you used the hackathon version, the
                plan you saved there, and the profile fields it kept on your account (a short bio,
                your year, career interests, a picture address and a credit total), are kept
                (read-only) so they can be carried over. So are the career goals you entered there
                and the AI answers it generated for you (course plans, career plans and course
                recommendations). All of these are in your download and deleted with your account.
                That version also saved cold-email drafts under your name only, not linked to your
                account, so we cannot find them reliably: ask us (see Contact) and we will delete
                them.
              </li>
            </ul>
            <p>
              Signing in sets three cookies from the sign-in library: the session cookie, which
              keeps you signed in for up to 14 days, a security token that protects the sign-in
              form, and the page to return to after signing in. Your light or dark theme choice is
              saved in your own browser. There are no advertising or analytics trackers, and our
              fonts are served by MakeItSo itself.
            </p>
            <p>
              <b>Email:</b> once email verification is turned on, verification and password-reset
              emails are sent through{" "}
              <a
                href="https://resend.com/legal/privacy-policy"
                className="font-semibold link"
                rel="noopener noreferrer"
                target="_blank"
              >
                Resend<span className="sr-only">&nbsp;(opens in a new tab)</span>
              </a>
              , an email delivery service, which receives your email address and the message
              (including its one-time code or reset link). MakeItSo sends no other email.
            </p>
            <p>
              MakeItSo is not an approved Davidson tool for Internal or Restricted college data.
              Please do not paste Degree Works reports, grades or other college records into it: the
              Syllabi page is for a course syllabus, the kind of schedule your instructor hands out.
            </p>
            <p data-testid="privacy-sources">
              {ratingsOn ? (
                <>
                  Course, catalog, rating and event information comes from public sources
                  (Davidson&apos;s public course schedule and catalog, RateMyProfessors, and public
                  campus feeds).
                </>
              ) : (
                <>
                  Course, catalog and event information comes from public sources (Davidson&apos;s
                  public course schedule and catalog, and public campus feeds). MakeItSo shows no
                  professor ratings.
                </>
              )}{" "}
              Each says where it came from: once for a list from one source (&ldquo;Course schedule
              &middot; seats as of &hellip;&rdquo;), or on the item itself where a list mixes
              sources (&ldquo;via Registrar&rdquo;
              {moodleOn ? <>, &ldquo;via Moodle&rdquo;</> : null}
              ). A deadline you kept from a syllabus says &ldquo;From your syllabus&rdquo;, and
              anything an AI wrote or read carries the AI mark. Every source, how often it is read
              and when that last worked is listed on{" "}
              <Link href={publicPages.sources.href} className="font-semibold link">
                {publicPages.sources.title}
              </Link>
              .
            </p>
          </Section>

          <Section id="ai" title="AI features (optional)">
            {aiOn ? null : (
              <p data-testid="privacy-ai-off">
                <b>AI features are turned off right now.</b> Nothing is sent to Anthropic while they
                are off. The rest of this section says how they work when they are on.
              </p>
            )}
            <p>
              MakeItSo&apos;s AI features ({joinWords(aiFeatureNames)}) use{" "}
              <b>Claude, a model made by Anthropic</b>. They are <b>off until you turn them on</b>{" "}
              in your profile, which asks you to confirm that you are 18 or older, and they need{" "}
              {aiWithoutVerifying ? (
                <>
                  an @davidson.edu account. For now, while email verification is being set up, the
                  address does not have to be verified yet
                  {alumniOn ? ", except for cold-email drafts, which need a verified one" : null}.
                </>
              ) : (
                "a verified @davidson.edu account."
              )}{" "}
              You can turn them off again at any time.
            </p>
            <p>
              When you use an AI feature, MakeItSo sends Anthropic only what that feature needs:
            </p>
            <ul>
              <li>course codes and public catalog information;</li>
              <li>
                the courses in your plan and which requirements they fill, your majors and minors,
                graduation year, class year and career interests
                {careerAiNames.length > 0
                  ? `, and for ${joinWords(careerAiNames)}, the goals at Davidson you chose`
                  : null}
                ;
              </li>
              {alumniOn ? (
                <li>
                  for a cold-email draft, what the alumni directory lists about the person you are
                  writing to: name, class year, majors, role, organization and the date that role
                  was checked;
                </li>
              ) : null}
              <li>the goal or question you type into that feature;</li>
              <li>
                on Syllabi, the syllabus text you paste (up to {SYLLABUS_LIMIT} characters) with its
                course code and term, to find its deadlines. MakeItSo sends it once and does not
                keep it or log it; only the deadlines it finds are stored, and you review them
                before any reach your plan.
              </li>
            </ul>
            <p>
              It <b>never sends your name, your email address, your account id or any grades</b>.{" "}
              {alumniOn
                ? "Cold-email drafts use a placeholder that your browser fills in with your name after the draft comes back. "
                : null}
              Anthropic handles these requests under its commercial API terms and{" "}
              <a
                href="https://www.anthropic.com/legal/privacy"
                className="font-semibold link"
                rel="noopener noreferrer"
                target="_blank"
              >
                privacy policy<span className="sr-only">&nbsp;(opens in a new tab)</span>
              </a>
              . AI answers are marked &quot;AI · verify with your advisor&quot;.
            </p>
          </Section>

          <Section
            id="moodle"
            title={
              moodleOn
                ? "Moodle calendar import (optional)"
                : "Moodle calendar import (not available)"
            }
          >
            {moodleOn ? (
              <>
                <p>
                  On the Syllabi page you can connect your Moodle calendar by pasting the calendar
                  link Moodle gives you (Calendar, Import or export calendars, Export calendar, Get
                  calendar URL). That link works without a password, so anyone who has it can read
                  your Moodle calendar: MakeItSo <b>stores it encrypted</b>, never shows it again,
                  never logs it, and leaves it out of your data download. MakeItSo never asks for
                  your Moodle or Davidson password.
                </p>
                <p>
                  MakeItSo reads the calendar when you connect, when you choose Sync now, and when
                  you open Today or Syllabi more than six hours after the last sync. From each event
                  it keeps only the <b>title</b>, the <b>due date and time</b> (or the date alone),{" "}
                  <b>Moodle&apos;s id for the event</b> (so a later sync can update or remove it)
                  and, when the course name names a Davidson course, <b>that course&apos;s code</b>.
                  Descriptions, locations, course names and everything else Moodle sends are
                  dropped. The due dates become deadlines in your plan, marked Moodle, and are
                  updated or removed when Moodle changes them. Nothing is sent to Anthropic or
                  anyone else.
                </p>
                <p>
                  <b>Disconnect</b> on the Syllabi page deletes the saved link right away, and can
                  also remove the deadlines it brought in. Deleting your account deletes both.
                </p>
              </>
            ) : (
              <>
                <p data-testid="privacy-moodle-off">
                  <b>Moodle calendar import is not available right now.</b> Nobody can connect a
                  Moodle calendar, and MakeItSo reads no Moodle calendar while it is off.
                </p>
                <p>
                  If you connected yours earlier, MakeItSo still stores your calendar link,
                  encrypted, and the due dates it brought in are still in your plan. MakeItSo never
                  shows the link again, never logs it and leaves it out of your data download.{" "}
                  <b>Disconnect</b> on the Syllabi page deletes the saved link right away, and can
                  also remove those deadlines. Deleting your account deletes both.
                </p>
              </>
            )}
          </Section>

          <Section id="alumni" title="Alumni information">
            {alumniOn ? (
              <>
                <p>
                  The alumni directory lists only people confirmed as Davidson alumni from public
                  sources, such as Davidson College publications and news, and employer or
                  organization websites. Each fact shown (class year, major, role, organization) has
                  at least one source other than LinkedIn; a LinkedIn profile address is typed in by
                  hand and never fetched by MakeItSo. We keep only name, class year, majors, role,
                  organization, the date that role was checked, the LinkedIn address, related career
                  paths, whether a cold email is appropriate, and the sources. No location,
                  biography or contact details.
                </p>
                <p>
                  On this site the directory is shown only to signed-in students with a verified
                  @davidson.edu address. The list itself, compiled from those public sources, is
                  part of MakeItSo&apos;s source code, which is public on GitHub. Every entry says
                  where it came from and when it was checked.{" "}
                  <b>If you are listed and want to be removed or corrected</b>, contact us (below)
                  and we will remove or fix the entry.
                </p>
              </>
            ) : (
              <p data-testid="privacy-alumni-off">
                <b>MakeItSo shows no alumni directory.</b>{" "}
                {careersOn
                  ? "Its career pages link to Davidson’s own alumni channels instead, and no information about any graduate is shown on this site. "
                  : "No information about any graduate is shown on this site. "}
                If an earlier version of MakeItSo listed you and you have a question or want
                something removed, contact us (below).
              </p>
            )}
            {alumniPreviewOn ? (
              <p data-testid="privacy-alumni-preview">
                <b>Davidson Connect preview.</b> Careers also has a preview with sample data of how
                Davidson Connect, the college’s alumni platform, could appear here. Its profiles are
                fictional and say so; they are not real alumni. MakeItSo is not connected to
                Davidson Connect and receives none of its data, and the preview sends nothing to
                anyone.
              </p>
            ) : null}
          </Section>

          <Section id="retention" title="How long we keep things">
            <dl className="divide-y divide-line text-sm md:text-base">
              <Retention what="Account, profile, plan" how="Until you delete your account." />
              <Retention
                what="Syllabi"
                how="Until you delete the syllabus or your account. The text you pasted is never kept."
              />
              <Retention
                what="Moodle calendar link"
                how="Encrypted, until you disconnect Moodle or delete your account."
              />
              <Retention
                what="Your AI results"
                how="Saved for you for 30 days, then deleted. Shared course summaries contain no personal information."
              />
              <Retention
                what="AI use counts"
                how="The daily counts are kept for 90 days under a pseudonym, then deleted. The counter behind the daily AI limit is kept for up to about two days, under a keyed hash of your email address."
              />
              <Retention
                what="Reports on AI answers"
                how="Kept with the answer you reported for as long as MakeItSo keeps that answer; an answer hidden after reports is kept for up to a year. Removed when you delete your account."
              />
              <Retention
                what="Email codes and reset links"
                how="Work for 15 minutes (a reset link once). The record (only a hash of the code and link) is deleted automatically 24 hours after it was sent."
              />
              <Retention
                what="Unverified sign-ups"
                how="Once email verification is available: if a sign-up was emailed a code and is still not verified 24 hours later, a new sign-up with the same address can replace it, and the old account's data is deleted. A sign-up that was never sent a code is never replaced."
              />
              <Retention
                what="Rate-limit counters"
                how="Only for their time window: 15 minutes to one day. A streak of failed sign-ins is forgotten 24 hours after the last failure. The record of an IP address you signed in from before is kept for 30 days."
              />
              <Retention
                what="Campus feed items"
                how="Public events and news are kept for 60 days."
              />
            </dl>
            <p>
              MakeItSo is hosted on Vercel, which keeps short-lived technical request logs to run
              the service.
            </p>
          </Section>

          <Section id="your-data" title="Export or delete your data">
            <ul>
              <li>
                <b>Download my data</b> on your{" "}
                <Link href={routes.profile()} className="font-semibold link">
                  profile
                </Link>{" "}
                gives you a JSON file of everything MakeItSo stores about you (up to 5 times a day),
                except the earlier version&apos;s cold-email drafts described above and your Moodle
                calendar link (it says the link is stored, not what it is).
              </li>
              <li>
                <b>Delete account</b> asks for your password, then immediately deletes your account
                and everything tied to it: profile, plan, syllabi, Moodle connection, AI results,
                codes and counters, and the earlier version&apos;s plan, career goals and AI answers
                (for its cold-email drafts, ask us). This cannot be undone. Two things are not tied
                to your account and stay: the counter behind the daily AI limit, kept for up to
                about two days under a keyed hash of your email address so that deleting and
                re-creating an account cannot reset the limit, and your AI use counts, which are
                folded into daily totals that name no one.
              </li>
              <li>
                <b>Turn off AI features</b> and <b>sign out everywhere</b> are on your profile too.
              </li>
            </ul>
          </Section>

          <Section id="contact" title="Contact">
            {contact.kind === "email" ? (
              <p>
                Questions, removal or correction requests: write to the people who run MakeItSo at{" "}
                <SupportLink contact={contact} />. Please never send your password.
              </p>
            ) : (
              <p>
                Questions, removal or correction requests: reach the people who run MakeItSo through{" "}
                <SupportLink contact={contact} />. Please do not post your password, email address
                or other private details in a public issue: ask for a private way to get in touch
                instead.
              </p>
            )}
          </Section>
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 text-xs text-fg-3 md:px-6">
          <span>An independent student project, not a Davidson College service.</span>
          <FooterLinks />
        </div>
      </footer>
    </div>
  );
}
