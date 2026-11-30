import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StaffPage from "@/app/(marketing)/staff/page";
import { NOT_TESTED, TESTED } from "@/app/(marketing)/staff/_lib/accessibility";
import { SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import { STATUS_LABELS } from "@/app/(hub)/plan/_lib/labels";
import { PREP_UNOFFICIAL } from "@/app/(hub)/plan/prep/_lib/sheet";
import { PROGRAMS } from "@/server/content/offices";

/**
 * /staff (app/(marketing)/staff): for Davidson faculty and staff. What MakeItSo is and is not, what it stores and
 * sends to its AI provider (the privacy notice's facts), corrections, and an accessibility statement that says
 * only what is tested. Nothing about the project's future unless the owners have written it.
 */

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));

// The owners' statements: empty as shipped; one test fills the list to see the section.
const owners = vi.hoisted(() => ({ statements: [] as unknown[] }));
vi.mock("@/server/content/owner-statements", () => ({
  get OWNER_STATEMENTS() {
    return owners.statements;
  },
}));

afterEach(() => {
  owners.statements = [];
  vi.unstubAllEnvs();
});

const section = (id: string) =>
  (document.getElementById(id)!.closest("section")!.textContent ?? "").replace(/\s+/g, " ");

describe("/staff", () => {
  it("says what MakeItSo is and is not", async () => {
    render(await StaffPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "For Davidson faculty and staff" }),
    ).toBeInTheDocument();
    const text = (document.body.textContent ?? "").replace(/\s+/g, " ");
    expect(text).toMatch(/independent student project, not a Davidson College service/);
    expect(text).toMatch(/the College does not run, review or endorse it/);
    const is = section("what-it-is");
    expect(is).toMatch(/No Davidson office is responsible for it/);
    expect(is).toMatch(/never asks for a Davidson password/);
    expect(is).toMatch(/not connected to Banner, Degree Works or WebTree/);
    expect(is).toMatch(/not a degree audit/);
    expect(is).toMatch(/MakeItSo is the one that is wrong/);
  });

  it("says what a plan really holds: every status a student can set, and pass/fail, never just “no grades”", async () => {
    render(await StaffPage());
    // A registrar counts a self-reported "failed" or "withdrawn" and a pass/fail election as grade information.
    const statuses = Object.values(STATUS_LABELS).map((label) => label.toLowerCase());
    expect(statuses).toEqual([
      "planned",
      "registered",
      "in progress",
      "completed",
      "failed",
      "dropped",
      "withdrawn",
    ]);
    const listed = "planned, registered, in progress, completed, failed, dropped or withdrawn";
    expect(screen.getByTestId("staff-records")).toHaveTextContent(
      `No college records. It is not connected to Banner, Degree Works or WebTree, and it stores no letter grades, GPA, transcripts or degree audits. A student’s plan is what that student typed in, including a status the student sets for each course (${listed}) and whether they chose pass/fail.`,
    );
    expect(section("what-it-stores")).toContain(
      `Plan: the courses the student adds, each with a status the student sets themselves (${listed}) and whether they chose pass/fail, their WebTree list, the deadlines they keep from a syllabus and the summer activities they enter. No letter grades, GPA or transcripts.`,
    );
    const text = (document.body.textContent ?? "").replace(/\s+/g, " ");
    expect(text).not.toMatch(/Never grades|stores no grades|No grades and no/);
  });

  it("names every class of college data above Public: Internal, Restricted and Confidential", async () => {
    render(await StaffPage());
    expect(screen.getByTestId("staff-college-data")).toHaveTextContent(
      "Not approved for college data. MakeItSo is not a college-provided or approved tool: do not put Internal, Restricted or Confidential college data in it. It asks students not to paste college records into it.",
    );
  });

  it("says where the tracker says it is unofficial, and no more than that", async () => {
    render(await StaffPage());
    expect(screen.getByTestId("staff-unofficial")).toHaveTextContent(
      "Not the official word. Its requirement tracker is not a degree audit. In a student’s plan and on the appointment prep sheet a student may bring to you, it says that it is unofficial and to verify in Degree Works.",
    );
    // The two places it names carry those words: the tracker's own note, and the prep sheet's requirement list.
    const tracker = readFileSync(
      path.join(process.cwd(), "components/domain/requirement-slots.tsx"),
      "utf8",
    );
    expect(tracker).toContain("Unofficial — verify in Degree Works.");
    expect(PREP_UNOFFICIAL).toBe("Unofficial. Verify in Degree Works.");
    expect(document.body.textContent).not.toMatch(/wherever it appears/);
  });

  it("never says or implies the College runs, endorses or is connected to it", async () => {
    render(await StaffPage());
    const all = (document.body.textContent ?? "").replace(/\s+/g, " ");
    // The footer says it in the words of the page itself: never "not an official … service", which can be read
    // as an unofficial Davidson service.
    expect(document.querySelector("footer")).toHaveTextContent(
      "An independent student project, not a Davidson College service.",
    );
    const text = all;
    expect(text).not.toMatch(/official (Davidson|college|partner)/i);
    expect(text).not.toMatch(
      /\b(partner(ship|ed)?|endorsed by|approved by|in collaboration with)\b/i,
    );
    expect(all).not.toMatch(/Davidson College(’s|'s) MakeItSo/i);
  });

  it("states what is stored and what is sent to the AI provider, as the privacy notice does", async () => {
    render(await StaffPage());
    const stored = section("what-it-stores");
    expect(stored).toMatch(/one-way hash of the password/);
    // As the privacy notice says it: no page has a field to type a deadline into.
    expect(stored).toMatch(/the deadlines they keep from a syllabus/);
    expect(stored).toMatch(/not the pasted text/);
    expect(stored).toMatch(/stored encrypted/);
    expect(stored).toMatch(/no advertising or analytics trackers/);
    const ai = section("ai");
    expect(ai).toMatch(/Claude, a model made by Anthropic/);
    expect(ai).toMatch(/off until a student turns them on/);
    expect(ai).toMatch(
      /not an AI platform the College provides, and the College has not reviewed it/,
    );
    expect(ai).toMatch(/never sends a student’s name, email address, account id or any grades/);
    expect(ai).toMatch(/sent once to find its deadlines and not kept/);
    // A cold-email draft names the person it is addressed to (server/ai/payloads.ts alumnusPayload).
    expect(ai).toMatch(
      /for a cold-email draft, what the alumni directory lists about the person it is addressed to;/,
    );
    const privacyLinks = screen
      .getAllByRole("link", { name: "privacy notice" })
      .map((a) => a.getAttribute("href"));
    expect(privacyLinks).toEqual(expect.arrayContaining(["/privacy", "/privacy#ai"]));
  });

  it("describes a flagged feature only while it is on", async () => {
    const { unmount } = render(await StaffPage());
    expect(screen.getByTestId("staff-ratings")).toHaveTextContent(
      /It stores and shows no review text, and it shows nothing when a name cannot be matched with confidence\.$/,
    );
    // RMP_SUMMARIES_ENABLED is off by default: nothing about review text being read or sent.
    expect(screen.queryByTestId("staff-review-summaries")).toBeNull();
    expect(screen.queryByTestId("staff-ai-review-summaries")).toBeNull();
    expect(screen.getByTestId("staff-moodle")).toHaveTextContent(
      /never asks for a Moodle password/,
    );
    expect(screen.getByTestId("staff-alumni")).toBeInTheDocument();
    expect(screen.getByTestId("staff-events")).toBeInTheDocument();
    expect(section("corrections")).toMatch(/A rating beside your name/);
    unmount();

    vi.stubEnv("RMP_ENABLED", "false");
    vi.stubEnv("MOODLE_IMPORT_ENABLED", "false");
    vi.stubEnv("AI_ENABLED", "false");
    vi.stubEnv("FEATURE_ALUMNI", "false");
    vi.stubEnv("FEATURE_EVENTS", "false");
    vi.stubEnv("FEATURE_CAREERS", "false");
    render(await StaffPage());
    for (const id of [
      "staff-ratings",
      "staff-moodle",
      "staff-alumni",
      "staff-alumni-off",
      "staff-events",
    ]) {
      expect(screen.queryByTestId(id)).toBeNull();
    }
    // The Moodle import off: nothing in the present tense, only what an earlier connection still holds (as the
    // privacy notice says it).
    const moodleOff = screen.getByTestId("staff-moodle-off");
    expect(moodleOff).toHaveTextContent(
      "Moodle calendar, only where a student connected it earlier: the import is switched off, so nobody can connect a Moodle calendar and MakeItSo reads none.",
    );
    expect(moodleOff).toHaveTextContent(
      /saved earlier is still stored, encrypted, until the student disconnects it or deletes their account, and the due dates it brought in stay in that student’s plan\./,
    );
    const text = (document.body.textContent ?? "")
      .replace(moodleOff.textContent ?? "", "")
      .replace(/\s+/g, " ");
    expect(text).not.toMatch(/RateMyProfessors|Moodle|alumni directory|career paths/);
    expect(screen.getByTestId("staff-ai-off")).toHaveTextContent(
      "AI features are switched off right now. Nothing is sent to an AI provider.",
    );
    expect(text).not.toMatch(/Anthropic/);
  });

  it("with the alumni directory off and Careers on, says there is none and what career pages link instead", async () => {
    vi.stubEnv("FEATURE_ALUMNI", "false");
    render(await StaffPage());
    expect(screen.queryByTestId("staff-alumni")).toBeNull();
    expect(screen.getByTestId("staff-alumni-off")).toHaveTextContent(
      "Alumni. MakeItSo shows no alumni directory, no list of alumni and no alumni profiles. Its career pages link to the alumni channels Davidson’s own pages point to instead. The list an earlier version showed is still part of MakeItSo’s public source code; the privacy notice says how to have an entry removed.",
    );
    // Off on the site is not gone from the repository (server/content/alumni.ts): said, with the way to removal.
    expect(
      within(screen.getByTestId("staff-alumni-off")).getByRole("link", { name: "privacy notice" }),
    ).toHaveAttribute("href", "/privacy#alumni");
    // Not the absolute: program and fund names shown to students name graduates with their class years.
    expect(document.body.textContent).not.toMatch(/no information about any graduate/i);
    expect(PROGRAMS.some((program) => /’\d{2}\b|'\d{2}\b/.test(program.name))).toBe(true);
    expect(section("corrections")).not.toMatch(/alumni directory/);
  });

  it("says that review text is read and sent for AI summaries while RMP_SUMMARIES_ENABLED is on", async () => {
    vi.stubEnv("RMP_SUMMARIES_ENABLED", "true");
    const on = render(await StaffPage());
    expect(screen.getByTestId("staff-ratings")).toHaveTextContent(
      "It stores and shows no review text, and it shows nothing when a name cannot be matched with confidence. While AI summaries of reviews are switched on, a job reads the review text of matched instructors with at least 5 ratings from RateMyProfessors and sends it to the AI provider to write a short summary. The review text is not stored.",
    );
    expect(screen.getByTestId("staff-ai-review-summaries")).toHaveTextContent(
      /^One thing is sent that no student asks for\. While AI summaries of reviews are switched on, a job reads the review text/,
    );
    on.unmount();
    // The summaries need AI: with it off, nothing is sent and nothing is said.
    vi.stubEnv("AI_ENABLED", "false");
    render(await StaffPage());
    expect(screen.queryByTestId("staff-review-summaries")).toBeNull();
    expect(screen.getByTestId("staff-ai-off")).toBeInTheDocument();
  });

  it("sends corrections and barrier reports to the published address when SUPPORT_EMAIL is set", async () => {
    vi.stubEnv("SUPPORT_EMAIL", "help@makeitso.example");
    render(await StaffPage());
    const report = screen.getByTestId("report-correction");
    expect(report).toHaveTextContent(
      "To ask: Report a correction to help@makeitso.example: say which entry, what is wrong",
    );
    const barrier = screen.getByTestId("report-barrier");
    expect(barrier).toHaveTextContent(
      /report the barrier to help@makeitso\.example: say which page/,
    );
    for (const block of [report, barrier]) {
      const link = within(block).getByRole("link");
      expect(link).toHaveTextContent(/^help@makeitso\.example$/);
      expect(link).toHaveAttribute("href", "mailto:help@makeitso.example");
      expect(link).not.toHaveAttribute("target");
    }
    expect(document.body.textContent).not.toMatch(/GitHub|public issue/);
  });

  it("says how to ask for a correction or a removal", async () => {
    render(await StaffPage());
    const corrections = document.getElementById("corrections")!.closest("section")!;
    const link = within(corrections).getByRole("link", { name: /^Report a correction/ });
    expect(link).toHaveAttribute("href", SUPPORT_CONTACT.url);
    expect(corrections).toHaveTextContent(/say which entry, what is wrong/);
    expect(
      within(corrections).getByRole("link", { name: "Where MakeItSo’s information comes from" }),
    ).toHaveAttribute("href", "/sources");
    expect(corrections).toHaveTextContent(/made by hand by the students who run MakeItSo/);
  });

  it("carries the accessibility statement: what is tested, what is not, how to report a barrier", async () => {
    render(await StaffPage());
    const tested = screen.getByTestId("accessibility-tested");
    for (const check of TESTED) {
      expect(tested).toHaveTextContent(check.title);
      expect(tested).toHaveTextContent(check.text);
    }
    const not = screen.getByTestId("accessibility-not-tested");
    for (const line of NOT_TESTED) expect(not).toHaveTextContent(line);
    const a11y = section("accessibility");
    expect(a11y).toMatch(/not a claim of conformance with any standard/);
    expect(a11y).not.toMatch(/WCAG[- ](2\.\d )?(AA )?complian|is accessible|fully accessible/i);
    const barrier = screen.getByTestId("report-barrier");
    expect(within(barrier).getByRole("link", { name: /^report the barrier/ })).toHaveAttribute(
      "href",
      SUPPORT_CONTACT.url,
    );
    expect(barrier).toHaveTextContent(/assistive technology you use/);
  });

  it("promises nothing about the project's future while the owners have written nothing", async () => {
    render(await StaffPage());
    expect(document.getElementById("from-the-owners")).toBeNull();
    expect(screen.queryByTestId("owner-statement")).toBeNull();
    const text = (document.body.textContent ?? "").replace(/\s+/g, " ");
    expect(text).not.toMatch(
      /graduat(e|es|ion) in|wind[- ]?down|shut ?down|will be deleted by|maintainer|hand(ed)? over|inherit|within \d+ (business )?days/i,
    );
  });

  it("shows the owners' statements, as theirs, once they exist", async () => {
    owners.statements = [
      {
        slug: "test-statement",
        title: "A statement the owners wrote",
        body: ["First paragraph.", "Second paragraph."],
        decidedOn: "2026-12-01",
      },
    ];
    render(await StaffPage());
    const owned = document.getElementById("from-the-owners")!.closest("section")!;
    expect(owned).toHaveTextContent("From the students who run MakeItSo");
    expect(owned).toHaveTextContent("They are not commitments by Davidson College.");
    const statement = within(owned).getByTestId("owner-statement");
    expect(statement).toHaveTextContent("A statement the owners wrote");
    expect(statement).toHaveTextContent("First paragraph.Second paragraph.");
    expect(statement).toHaveTextContent("Decided Dec 1, 2026");
    expect(statement).toHaveAttribute("id", "test-statement");
  });
});
