import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/(marketing)/privacy/page";

// connection() needs a request scope; the page only awaits it so the AI rule is read per request.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/privacy", () => {
  it("says what MakeItSo is, stores, sends to AI, keeps, and how to leave", async () => {
    render(await PrivacyPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Privacy at MakeItSo" }),
    ).toBeInTheDocument();
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/independent student project/);
    expect(text).toMatch(/not a Davidson\s+College service/);
    expect(text).toMatch(/Anthropic/);
    expect(text).toMatch(/off until you turn them on/);
    expect(text).toMatch(
      /never sends your name, your email address, your account id or any grades/,
    );
    expect(text).toMatch(/LinkedIn/);
    expect(text).toMatch(/removed or corrected/);
    expect(text).toMatch(/30 days/);
    expect(text).toMatch(/15 minutes/);
    expect(text).toMatch(/deleted automatically 24 hours after it was sent/);
    expect(text).toMatch(/60 days/);
    expect(text).toMatch(/Download my data/);
    expect(text).toMatch(/Delete account/);
    // Review corrections: the cookies NextAuth really sets, the mail provider, the replacement rule's
    // condition, the legacy profile fields, and what the export and deletion cover (server/account/erasers.ts:
    // the earlier version's plan, career goals and AI answers; not its name-keyed cold-email drafts).
    expect(text).toMatch(/three cookies/);
    // With a mail provider (the test default is the console mailer): email is described in the present tense.
    expect(screen.getByTestId("privacy-email")).toHaveTextContent(
      /^Email: Verification and password-reset emails are sent through Resend/,
    );
    expect(text).toMatch(
      /If a sign-up was emailed a code and is still not verified 24 hours later/,
    );
    expect(text).toMatch(/never sent a code is never replaced/);
    expect(text).not.toMatch(
      /once email verification is|while email verification is being set up/i,
    );
    // What a plan holds, in full: every status a student can set, and the pass/fail choice.
    expect(text.replace(/\s+/g, " ")).toMatch(
      /a status you set yourself: planned, registered, in progress, completed, failed, dropped or withdrawn, and whether you chose pass\/fail\)/,
    );
    expect(text.replace(/\s+/g, " ")).toMatch(/No letter grades, GPA or transcripts\./);
    // Davidson's four data classes: every one above Public is named.
    expect(screen.getByTestId("privacy-college-data")).toHaveTextContent(
      "MakeItSo is not a college-provided or approved tool: do not put Internal, Restricted or Confidential college data in it.",
    );
    expect(text).not.toMatch(/not an official/);
    expect(text).toMatch(/a short bio,\s+your year, career interests/);
    expect(text).toMatch(
      /career goals you entered there\s+and the AI answers it generated for you/,
    );
    expect(text).toMatch(/cold-email drafts under your name only/);
    expect(text).not.toMatch(/not yet part of the download/);
    expect(text).not.toMatch(/one session cookie/);
    // What the code stores and sends, said as it is (the audit of 2026-11-30): the statuses a plan can hold
    // (lib/types/plan-constants.ts), no deadline field to type into, the 30-day sign-in record, AI use counts
    // and reports, what deletion leaves, the alumnus fields of a cold-email draft, and where the list lives.
    expect(text).toMatch(/No letter grades\./);
    expect(text.replace(/\s+/g, " ")).toMatch(
      /your WebTree list, the deadlines you keep from a syllabus, the summer activities you enter/,
    );
    expect(text).not.toMatch(/No grades\.|never store grades|Deadlines you type in/);
    expect(text).toMatch(/A deadline you kept from a syllabus says “From your syllabus”/);
    expect(text).toMatch(/hash of the IP\s+address you signed in from is kept for 30 days/);
    expect(text).toMatch(/kept for 90 days under a pseudonym/);
    expect(text).toMatch(/an answer hidden after reports is kept for up to a year/);
    expect(text).toMatch(/deleting and\s+re-creating an account cannot reset the limit/);
    expect(text).toMatch(
      /for a cold-email draft, what the alumni directory lists about the person you are\s+writing to: name, class year, majors, role, organization and the date that role\s+was checked/,
    );
    expect(text).toMatch(/part of MakeItSo's source code, which is public on GitHub/);
    expect(text).toMatch(/MakeItSo is hosted on Vercel/);
    expect(text).not.toMatch(/not an official/);
    for (const id of ["what-we-store", "ai", "alumni", "retention", "your-data", "contact"]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    // AI_ALLOW_UNVERIFIED off (the default): AI needs a verified address.
    expect(text).toMatch(/they need a verified @davidson\.edu account\./);
    // Every AI feature is named, the career pages' summer picks included, with what it sends.
    const ai = (document.getElementById("ai")!.closest("section")!.textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(ai).toMatch(/career plans, summer picks for a career path, cold-email drafts/);
    expect(ai).toMatch(
      /for career plans, summer picks and cold-email drafts, the goals at Davidson/,
    );
    // The notice points to the page that lists every source, and its footer to both information pages.
    expect(
      within(document.getElementById("what-we-store")!.closest("section")!).getByRole("link", {
        name: "Where MakeItSo’s information comes from",
      }),
    ).toHaveAttribute("href", "/sources");
    const about = screen.getByRole("navigation", { name: "About MakeItSo" });
    expect(
      within(about).getByRole("link", { name: "For Davidson faculty and staff" }),
    ).toHaveAttribute("href", "/staff");
    // No SUPPORT_EMAIL (the default): the only published contact is the project's GitHub page, with the warning.
    const contact = screen.getByRole("link", { name: /MakeItSo project on GitHub/ });
    expect(contact).toHaveAttribute("rel", "noopener noreferrer");
    expect(contact.getAttribute("href")).toMatch(/^https:\/\//);
    expect(document.getElementById("contact")!.closest("section")).toHaveTextContent(
      /do not post your password, email address or other private details in a public issue/,
    );
    expect(text).not.toMatch(/mailto:/);
  });

  it("prints the contact address as a mailto link once SUPPORT_EMAIL is set, without the public-issue warning", async () => {
    vi.stubEnv("SUPPORT_EMAIL", "help@makeitso.example");
    render(await PrivacyPage());
    const contact = document.getElementById("contact")!.closest("section")!;
    const link = within(contact).getByRole("link", { name: "help@makeitso.example" });
    expect(link).toHaveAttribute("href", "mailto:help@makeitso.example");
    expect(link).not.toHaveAttribute("target");
    expect(contact).toHaveTextContent(
      "write to the people who run MakeItSo at help@makeitso.example. Please never send your password.",
    );
    expect(contact).not.toHaveTextContent(/GitHub|public issue/);
    expect(document.body.innerHTML).not.toMatch(/github\.com/);
  });

  it("falls back to the GitHub page when SUPPORT_EMAIL is not an address, without failing the page", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SUPPORT_EMAIL", "ask the maintainers");
    render(await PrivacyPage());
    expect(screen.getByRole("link", { name: /MakeItSo project on GitHub/ })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/ask the maintainers/);
    log.mockRestore();
  });

  it("names RateMyProfessors as a source only while ratings are on", async () => {
    const { unmount } = render(await PrivacyPage());
    expect(screen.getByTestId("privacy-sources")).toHaveTextContent(
      /^Course, catalog, rating and event information comes from public sources \(Davidson’s public course schedule, its online catalog, RateMyProfessors and public campus feeds\)\. Each says/,
    );
    unmount();
    vi.stubEnv("RMP_ENABLED", "false");
    render(await PrivacyPage());
    expect(screen.getByTestId("privacy-sources")).toHaveTextContent(
      /^Course, catalog and event information comes from public sources \(Davidson’s public course schedule, its online catalog and public campus feeds\)\. MakeItSo shows no professor ratings\. Each says/,
    );
    expect(document.body.textContent).not.toMatch(/RateMyProfessors|\brating and\b/i);
  });

  it("names events and campus feeds as a source only while Events is on", async () => {
    vi.stubEnv("FEATURE_EVENTS", "false");
    render(await PrivacyPage());
    // No feed is read while Events is off (app/api/cron/feeds): the notice does not name one.
    expect(screen.getByTestId("privacy-sources")).toHaveTextContent(
      /^Course, catalog and rating information comes from public sources \(Davidson’s public course schedule, its online catalog and RateMyProfessors\)\. Each says/,
    );
    expect(screen.getByTestId("privacy-sources")).not.toHaveTextContent(/event|campus feeds/);
  });

  it("says that no email is sent while there is no mail provider, in every sentence about email", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    const { unmount } = render(await PrivacyPage());
    expect(screen.getByTestId("privacy-email")).toHaveTextContent(
      "Email: MakeItSo sends no email right now, so an email address cannot be verified and a password cannot be reset by email. When they are sent, verification and password-reset emails go through Resend (opens in a new tab), an email delivery service, which receives your email address and the message (including its one-time code or reset link). MakeItSo sends no other email.",
    );
    const retention = document.getElementById("retention")!.closest("section")!;
    expect(retention).toHaveTextContent(
      "Only a sign-up that was emailed a code can be replaced: if it is still not verified 24 hours later, a new sign-up with the same address can replace it, and the old account's data is deleted. MakeItSo sends no codes right now, so a sign-up made now is never replaced.",
    );
    // AI_ALLOW_UNVERIFIED off and nobody can verify: the notice says what that means.
    expect(screen.getByTestId("privacy-ai-account")).toHaveTextContent(
      "a verified @davidson.edu account. MakeItSo sends no verification email right now, so an account whose address is not already verified cannot use them.",
    );
    expect(document.body.textContent).not.toMatch(
      /emails are sent through|once email verification|being set up/i,
    );
    unmount();

    // The switch on, still no mail: the address need not be verified, and the notice says why.
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    render(await PrivacyPage());
    expect(screen.getByTestId("privacy-ai-account")).toHaveTextContent(
      "an @davidson.edu account. The address does not have to be verified while MakeItSo sends no verification email, except for cold-email drafts, which need a verified one.",
    );
  });

  it("with a mail provider and the AI switch on, does not describe verification as still being set up", async () => {
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    render(await PrivacyPage());
    expect(screen.getByTestId("privacy-ai-account")).toHaveTextContent(
      /^an @davidson\.edu account\. The address does not have to be verified, except for cold-email drafts, which need a verified one\.$/,
    );
    expect(document.body.textContent).not.toMatch(
      /being set up|verified yet|sends no verification/,
    );
  });

  it("says that review text is sent for AI summaries only while RMP_SUMMARIES_ENABLED is on", async () => {
    const { unmount } = render(await PrivacyPage());
    expect(screen.queryByTestId("privacy-review-summaries")).toBeNull();
    expect(document.body.textContent).not.toMatch(/review text/);
    unmount();
    vi.stubEnv("RMP_SUMMARIES_ENABLED", "true");
    const on = render(await PrivacyPage());
    expect(screen.getByTestId("privacy-review-summaries")).toHaveTextContent(
      "One thing is sent that is not about you and that no student asks for. While AI summaries of reviews are switched on, a job reads the review text of matched instructors with at least 5 ratings from RateMyProfessors and sends it to the AI provider to write a short summary. The review text is not stored.",
    );
    on.unmount();
    // Summaries need ratings and AI: with either off nothing is read, and nothing is said.
    for (const off of ["RMP_ENABLED", "AI_ENABLED"]) {
      vi.stubEnv(off, "false");
      const view = render(await PrivacyPage());
      expect(screen.queryByTestId("privacy-review-summaries")).toBeNull();
      view.unmount();
      vi.stubEnv(off, "true");
    }
  });

  it("describes the alumni directory only while it is on, and cold-email drafts with it", async () => {
    vi.stubEnv("FEATURE_ALUMNI", "false");
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    render(await PrivacyPage());
    const alumni = document.getElementById("alumni")!.closest("section")!;
    expect(screen.getByTestId("privacy-alumni-off")).toHaveTextContent(
      "MakeItSo shows no alumni directory. It shows no list of alumni and no alumni profiles. Its career pages link to the alumni channels Davidson’s own pages point to instead. The list an earlier version of MakeItSo showed, compiled from public sources, is still part of MakeItSo's source code, which is public on GitHub. If you are on that list and have a question or want your entry removed or corrected, contact us (below) and we will remove or fix it.",
    );
    // Switched off on the site is not removed from the repository: the list is still a file of it.
    expect(existsSync(path.join(process.cwd(), "server/content/alumni.ts"))).toBe(true);
    // Never the absolute: program and fund names shown to students carry graduates' names and class years.
    expect(document.body.textContent).not.toMatch(/no information about any graduate/i);
    expect(alumni).not.toHaveTextContent(
      /The alumni directory lists|LinkedIn|shown only to|visible only to/,
    );
    // Cold-email drafts need the directory (server/ai/gate.ts): the AI section stops naming them too. (The
    // earlier version's saved drafts, under "What we store", are history and stay.)
    const ai = (document.getElementById("ai")!.closest("section")!.textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(ai).not.toMatch(/cold-email/i);
    expect(ai).toMatch(/career plans, summer picks for a career path and finding the deadlines/);
    expect(ai).toMatch(/for career plans and summer picks, the goals at Davidson you chose;/);
    expect(ai).toMatch(/The address does not have to be verified\. You can turn them off/);
  });

  it("names no career feature while Careers is off (Alumni is off with it)", async () => {
    vi.stubEnv("FEATURE_CAREERS", "false");
    render(await PrivacyPage());
    const ai = (document.getElementById("ai")!.closest("section")!.textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(ai).toMatch(
      /AI features \(course summaries, plan suggestions and finding the deadlines in a pasted syllabus\)/,
    );
    expect(ai).toMatch(/class year and career interests ;|class year and career interests;/);
    expect(ai).not.toMatch(/career plans|summer picks|cold-email/);
    expect(screen.getByTestId("privacy-alumni-off")).toHaveTextContent(
      "MakeItSo shows no alumni directory. It shows no list of alumni and no alumni profiles. The list an earlier version",
    );
    expect(screen.queryByTestId("privacy-alumni-preview")).toBeNull();
  });

  it("says when AI features are turned off", async () => {
    const { unmount } = render(await PrivacyPage());
    expect(screen.queryByTestId("privacy-ai-off")).toBeNull();
    unmount();
    vi.stubEnv("AI_ENABLED", "false");
    render(await PrivacyPage());
    expect(screen.getByTestId("privacy-ai-off")).toHaveTextContent(
      "AI features are turned off right now. Nothing is sent to Anthropic while they are off.",
    );
  });

  it("says who AI is for while the temporary AI_ALLOW_UNVERIFIED switch is on", async () => {
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    render(await PrivacyPage());
    const ai = document.getElementById("ai")!.closest("section")!;
    const text = (ai.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toMatch(/they need an @davidson\.edu account/);
    expect(text).toMatch(/does not have to be verified, except for cold-email drafts/);
    expect(text).not.toMatch(/need a verified @davidson\.edu account\./);
    // The alumni directory is still for verified addresses only.
    expect(document.body.textContent).toMatch(
      /On this site the directory is shown only to signed-in students with a verified/,
    );
  });

  it("says what a pasted syllabus sends to Anthropic, and what the Moodle import reads and stores", async () => {
    render(await PrivacyPage());
    const ai = (document.getElementById("ai")!.closest("section")!.textContent ?? "").replace(
      /\s+/g,
      " ",
    );
    expect(ai).toMatch(/the syllabus text you paste \(up to 20,000 characters\)/);
    expect(ai).toMatch(/does not keep it or log it/);
    const moodle = (
      document.getElementById("moodle")!.closest("section")!.textContent ?? ""
    ).replace(/\s+/g, " ");
    expect(moodle).toMatch(/stores it encrypted/);
    // What each event keeps, exactly as server/moodle stores it (plan deadline title, dueAt, externalUid, courseCode).
    expect(moodle).toMatch(
      /keeps only the title, the due date and time \(or the date alone\), Moodle's id for the event \(so a later sync can update or remove it\) and, when the course name names a Davidson course, that course's code/,
    );
    expect(moodle).toMatch(/course names and everything else Moodle sends are dropped/);
    expect(moodle).toMatch(/more than six hours after the last sync/);
    expect(moodle).not.toMatch(/not available/);
    expect(moodle).toMatch(/^Moodle calendar import \(optional\)/);
    const stored = document.getElementById("what-we-store")!.closest("section")!.textContent ?? "";
    expect(stored.replace(/\s+/g, " ")).toMatch(/Not the text you pasted/);
    expect(document.body.textContent).not.toMatch(
      /do not paste Degree Works reports, Moodle content/,
    );
  });

  it("reads as not available while the Moodle import is turned off, and says what an earlier connection holds", async () => {
    vi.stubEnv("MOODLE_IMPORT_ENABLED", "false");
    render(await PrivacyPage());
    const moodle = document.getElementById("moodle")!.closest("section")!;
    expect(moodle).toHaveTextContent(/^Moodle calendar import \(not available\)/);
    expect(screen.getByTestId("privacy-moodle-off")).toHaveTextContent(
      "Moodle calendar import is not available right now. Nobody can connect a Moodle calendar, and MakeItSo reads no Moodle calendar while it is off.",
    );
    // Nothing in the present tense about connecting or syncing; what an earlier connection still stores, and
    // how to remove it (the Syllabi page keeps Disconnect while the import is off).
    expect(moodle).not.toHaveTextContent(
      /you can connect|Sync now|six hours|reads the calendar when/,
    );
    expect(moodle).toHaveTextContent(
      /If you connected yours earlier, MakeItSo still stores your calendar link, encrypted/,
    );
    expect(moodle).toHaveTextContent(/Disconnect on the Syllabi page deletes the saved link/);
    const stored = document.getElementById("what-we-store")!.closest("section")!;
    expect(stored).toHaveTextContent(/Moodle calendar \(only if you connected it earlier\):/);
    expect(stored).not.toHaveTextContent(/via Moodle/);
  });

  it("says the alumni directory concept is sample data and not connected, only while it is on", async () => {
    const { unmount } = render(await PrivacyPage());
    const alumni = document.getElementById("alumni")!.closest("section")!;
    expect(screen.getByTestId("privacy-alumni-preview")).toHaveTextContent(
      /^Alumni directory concept\. Careers also has a concept page with sample data.*fictional.*not real alumni.*not connected to Davidson\s+Connect/,
    );
    // The page of fictional profiles no longer carries the platform's name.
    expect(document.body.textContent).not.toMatch(/Davidson Connect preview/);
    expect(alumni).toContainElement(screen.getByTestId("privacy-alumni-preview"));
    unmount();
    vi.stubEnv("FEATURE_ALUMNI_PREVIEW", "false");
    render(await PrivacyPage());
    expect(screen.queryByTestId("privacy-alumni-preview")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Davidson Connect/);
  });

  it("shows a new date whenever the wording changes", async () => {
    // The notice's text in every state its switches give, with the date taken out: the defaults; then
    // AI_ALLOW_UNVERIFIED on with the Moodle import and the alumni directory concept off; then ratings, the alumni
    // directory and AI off with a contact address set; then Careers off; then no mail provider (as production
    // runs until one is set up) with Events off; then no mail provider with AI_ALLOW_UNVERIFIED on; then AI
    // summaries of reviews on. A change to the wording fails here: set LAST_UPDATED in
    // app/(marketing)/privacy/page.tsx to the day of the change and add a line below (a wording that was never
    // published, replaced on the day it was written, keeps its line and takes the new hash).
    const STATES: Record<string, string>[] = [
      {},
      {
        AI_ALLOW_UNVERIFIED: "true",
        MOODLE_IMPORT_ENABLED: "false",
        FEATURE_ALUMNI_PREVIEW: "false",
      },
      {
        RMP_ENABLED: "false",
        FEATURE_ALUMNI: "false",
        AI_ENABLED: "false",
        SUPPORT_EMAIL: "help@makeitso.example",
      },
      { FEATURE_CAREERS: "false" },
      { MAIL_PROVIDER: "none", FEATURE_EVENTS: "false" },
      { MAIL_PROVIDER: "none", AI_ALLOW_UNVERIFIED: "true" },
      { RMP_SUMMARIES_ENABLED: "true" },
    ];
    const texts: string[] = [];
    for (const state of STATES) {
      for (const [name, value] of Object.entries(state)) vi.stubEnv(name, value);
      const { unmount } = render(await PrivacyPage());
      texts.push((document.body.textContent ?? "").replace(/\s+/g, " "));
      unmount();
      vi.unstubAllEnvs();
    }
    const date = /Last updated ([A-Z][a-z]+ \d{1,2}, \d{4})/.exec(texts[0]!)?.[1];
    const sha256 = createHash("sha256")
      .update(texts.map((t) => t.replace(/Last updated [^P]*Privacy at MakeItSo/, "")).join("\n"))
      .digest("hex");
    const WORDINGS = [
      {
        // Two states only (the defaults; AI_ALLOW_UNVERIFIED on, Moodle import and preview off).
        date: "November 2, 2026",
        sha256: "031d08341d3bcf15279a0d26b22c9ba0baef5d282e38e97e179ca8948a425ff5",
      },
      {
        // Every sentence that names a feature or source follows its switch, the mail provider and Events
        // included; the seven states above. The link to /sources in "What we store", and the footer's links to
        // /sources and /staff. Internal, Restricted and Confidential college data. What the code stores and
        // sends, said as it is (every plan status and no letter grades, deadlines from a syllabus, the 30-day
        // sign-in record, AI use counts and reports, what deletion leaves, the alumnus fields of a cold-email
        // draft, the alumni list in the public source code in either state of the directory, hosting on
        // Vercel) and the footer's "not a Davidson College service". One notice date, so one line.
        date: "November 30, 2026",
        sha256: "bf6a1fe3a0cf3b8bd237cec756134949bc7468d43933fd54ab69875bc645cce0",
      },
    ];
    expect(new Set(WORDINGS.map((w) => w.date)).size).toBe(WORDINGS.length);
    expect({ date, sha256 }).toEqual(WORDINGS.at(-1));
  });
});
