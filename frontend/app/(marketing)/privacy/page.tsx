import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import { FooterLinks } from "@/app/(marketing)/_components/footer-links";
import { InfoSection as Section } from "@/app/(marketing)/_components/info-page";
import { publicPages } from "@/app/(marketing)/_lib/pages";
import { Wordmark } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";
import { MAX_SYLLABUS_CHARS } from "@/lib/syllabus-text";
import { loadAiAllowsUnverified } from "@/server/ai/access";
import { alumniPreviewEnabled, loadFlags } from "@/server/features";

const SYLLABUS_LIMIT = MAX_SYLLABUS_CHARS.toLocaleString("en-US");

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What MakeItSo stores, what its optional AI features send to Anthropic, what the optional Moodle import reads, where alumni data comes from, how long anything is kept, and how to export or delete your data.",
};

/** When this notice last changed (update it with every change to the text). */
const LAST_UPDATED = "November 30, 2026";

/**
 * /privacy (PLAN §3, §6.1 W3): the Lakeside privacy notice. Rendered per request only because of the owner's
 * temporary AI_ALLOW_UNVERIFIED switch (server/ai/access.ts), which changes who may use AI: the notice says which
 * accounts the AI features need in either state. Every statement here must stay true: the
 * retention periods match the models (verification codes valid 15 min and deleted after 24 h, per-user AI cache
 * 30 days, feed items 60 days, rate limits by window), the AI payload allow-list (server/ai/payloads.ts), the
 * account data registry (server/account/erasers.ts: the built-in legacy erasers cover `courseplans`,
 * `careergoals` and the personal `aicaches` rows; legacy cold-email rows are keyed by name only and are not
 * covered), the cookies NextAuth sets, the mail adapter (server/auth/mailer.ts: Resend), pasted syllabi
 * (lib/syllabus-text.ts limit, server/syllabi: the text is sent once and never stored) and the Moodle import
 * (server/moodle: the encrypted feed URL, what is read from each event, the 6-hour sync). Change the text in the
 * same commit as the behaviour. The Moodle section follows MOODLE_IMPORT_ENABLED, the Davidson Connect preview
 * paragraph FEATURE_ALUMNI_PREVIEW (sample profiles only: no real person's data, nothing sent). The sections are
 * InfoSection (../_components/info-page.tsx), shared with the information pages the notice and its footer link:
 * /sources (every source, and each office's listing) and /staff (for Davidson faculty and staff).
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
  const alumniPreviewOn = alumniPreviewEnabled(flags);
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
            <li>We store your account, your profile and your plan so the app works. No grades.</li>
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
                <b>Your plan:</b> the courses you add (term, course, credits and a status such as
                planned or completed), your WebTree list, the deadlines and summer activities you
                enter, and plan suggestions you asked for. We never store grades.
              </li>
              <li>
                <b>Syllabi:</b> for each syllabus you paste, its course, term, when you added it and
                the deadlines MakeItSo found in it. Not the text you pasted (see AI features). The
                deadlines you choose to keep are part of your plan.
              </li>
              <li>
                <b>Moodle calendar (if you connect it):</b> your Moodle calendar link, encrypted,
                when you connected it and when it last synced, and the due dates it brought in,
                which are part of your plan (see Moodle calendar import).
              </li>
              <li>
                <b>Security records:</b> one-time email codes and password-reset links (stored only
                as a hash), and short-lived counters that limit sign-in and sign-up attempts. Those
                counters hold your IP address or a hash of your email address.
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
            <p>
              Course, catalog, rating and event information comes from public sources
              (Davidson&apos;s public course schedule and catalog, RateMyProfessors, and public
              campus feeds). Each says where it came from: once for a list from one source
              (&ldquo;Course schedule &middot; seats as of &hellip;&rdquo;), or on the item itself
              where a list mixes sources (&ldquo;via Registrar&rdquo;, &ldquo;via Moodle&rdquo;).
              Deadlines you type in are yours and carry no label, and anything an AI wrote or read
              carries the AI mark. Every source, how often it is read and when that last worked is
              listed on{" "}
              <Link href={publicPages.sources.href} className="font-semibold link">
                {publicPages.sources.title}
              </Link>
              .
            </p>
          </Section>

          <Section id="ai" title="AI features (optional)">
            <p>
              MakeItSo&apos;s AI features (course summaries, plan suggestions, career plans, summer
              picks for a career path, cold-email drafts and finding the deadlines in a pasted
              syllabus) use <b>Claude, a model made by Anthropic</b>. They are{" "}
              <b>off until you turn them on</b> in your profile, which asks you to confirm that you
              are 18 or older, and they need{" "}
              {aiWithoutVerifying ? (
                <>
                  an @davidson.edu account. For now, while email verification is being set up, the
                  address does not have to be verified yet, except for cold-email drafts, which need
                  a verified one.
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
                graduation year, class year and career interests, and for career plans, summer picks
                and cold-email drafts, the goals at Davidson you chose;
              </li>
              <li>the goal or question you type into that feature;</li>
              <li>
                on Syllabi, the syllabus text you paste (up to {SYLLABUS_LIMIT} characters) with its
                course code and term, to find its deadlines. MakeItSo sends it once and does not
                keep it or log it; only the deadlines it finds are stored, and you review them
                before any reach your plan.
              </li>
            </ul>
            <p>
              It <b>never sends your name, your email address, your account id or any grades</b>.
              Cold-email drafts use a placeholder that your browser fills in with your name after
              the draft comes back. Anthropic handles these requests under its commercial API terms
              and{" "}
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

          <Section id="moodle" title="Moodle calendar import (optional)">
            {moodleOn ? null : (
              <p>
                <b>Moodle import is turned off right now.</b> If you connected it earlier, you can
                still disconnect on the Syllabi page, and your saved link is deleted with your
                account.
              </p>
            )}
            <p>
              On the Syllabi page you can connect your Moodle calendar by pasting the calendar link
              Moodle gives you (Calendar, Import or export calendars, Export calendar, Get calendar
              URL). That link works without a password, so anyone who has it can read your Moodle
              calendar: MakeItSo <b>stores it encrypted</b>, never shows it again, never logs it,
              and leaves it out of your data download. MakeItSo never asks for your Moodle or
              Davidson password.
            </p>
            <p>
              MakeItSo reads the calendar when you connect, when you choose Sync now, and when you
              open Today or Syllabi more than six hours after the last sync. From each event it
              keeps only the <b>title</b>, the <b>due date and time</b> (or the date alone),{" "}
              <b>Moodle&apos;s id for the event</b> (so a later sync can update or remove it) and,
              when the course name names a Davidson course, <b>that course&apos;s code</b>.
              Descriptions, locations, course names and everything else Moodle sends are dropped.
              The due dates become deadlines in your plan, marked Moodle, and are updated or removed
              when Moodle changes them. Nothing is sent to Anthropic or anyone else.
            </p>
            <p>
              <b>Disconnect</b> on the Syllabi page deletes the saved link right away, and can also
              remove the deadlines it brought in. Deleting your account deletes both.
            </p>
          </Section>

          <Section id="alumni" title="Alumni information">
            <p>
              The alumni directory lists only people confirmed as Davidson alumni from public
              sources, such as Davidson College publications and news, and employer or organization
              websites. Each fact shown (class year, major, role, organization) has at least one
              source other than LinkedIn; a LinkedIn profile address is typed in by hand and never
              fetched by MakeItSo. We keep only name, class year, majors, role, organization, the
              date that role was checked, the LinkedIn address, related career paths, whether a cold
              email is appropriate, and the sources. No location, biography or contact details.
            </p>
            <p>
              The directory is visible only to signed-in students with a verified @davidson.edu
              address. Every entry says where it came from and when it was checked.{" "}
              <b>If you are listed and want to be removed or corrected</b>, contact us (below) and
              we will remove or fix the entry.
            </p>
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
                what="Email codes and reset links"
                how="Work for 15 minutes (a reset link once). The record (only a hash of the code and link) is deleted automatically 24 hours after it was sent."
              />
              <Retention
                what="Unverified sign-ups"
                how="Once email verification is available: if a sign-up was emailed a code and is still not verified 24 hours later, a new sign-up with the same address can replace it, and the old account's data is deleted. A sign-up that was never sent a code is never replaced."
              />
              <Retention
                what="Rate-limit counters"
                how="Only for their time window: 15 minutes to one day. A streak of failed sign-ins is forgotten 24 hours after the last failure."
              />
              <Retention
                what="Campus feed items"
                how="Public events and news are kept for 60 days."
              />
            </dl>
            <p>Our hosting provider keeps short-lived technical request logs to run the service.</p>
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
                (for its cold-email drafts, ask us). This cannot be undone.
              </li>
              <li>
                <b>Turn off AI features</b> and <b>sign out everywhere</b> are on your profile too.
              </li>
            </ul>
          </Section>

          <Section id="contact" title="Contact">
            <p>
              Questions, removal or correction requests: reach the people who run MakeItSo through{" "}
              <a
                href={SUPPORT_CONTACT.url}
                className="font-semibold link"
                rel="noopener noreferrer"
                target="_blank"
              >
                {SUPPORT_CONTACT.label}
                <span className="sr-only">&nbsp;(opens in a new tab)</span>
              </a>
              . Please do not post your password, email address or other private details in a public
              issue: ask for a private way to get in touch instead.
            </p>
          </Section>
        </div>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 text-xs text-fg-3 md:px-6">
          <span>An independent student project, not an official Davidson College service.</span>
          <FooterLinks />
        </div>
      </footer>
    </div>
  );
}
