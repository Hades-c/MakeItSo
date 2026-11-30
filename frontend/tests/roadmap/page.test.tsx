import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ROADMAP_COLUMN, ROADMAP_TITLE } from "@/app/(hub)/proposed/_components/roadmap-notice";
import { ROADMAP_COLUMNS } from "@/app/(hub)/proposed/_components/roadmap-row";
import { ROADMAP } from "@/server/content/roadmap";

/**
 * /proposed, "What Davidson's support would add", with FEATURE_ROADMAP on (off, the page answers 404:
 * tests/server/features.test.ts): the notice first and without a close button, six rows of three labelled columns,
 * every proposed line prefixed "Proposed" and followed by "Not connected. Not built." (the Moodle row, whose
 * import exists, by "Built. T&I has not reviewed or approved it."), "Live today" linking to the real feature only
 * while that feature is on and true in every state of the switches and the mail provider, a quiet sourced line
 * per row, and nothing but words.
 */

const next = vi.hoisted(() => ({ connection: vi.fn(async () => undefined) }));
vi.mock("@/server/auth/session", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireUser: async () => ({
    id: "0123456789abcdef01234567",
    email: "sam@davidson.edu",
    name: "Sam Student",
  }),
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  connection: next.connection,
}));

const roadmapPage = await import("@/app/(hub)/proposed/page");

const rows = () => screen.getAllByRole("region");
const row = (topic: string) => screen.getByRole("region", { name: new RegExp(`^${topic}`) });

afterEach(() => {
  vi.unstubAllEnvs();
  next.connection.mockClear();
});

async function open(env: Record<string, string> = {}) {
  vi.stubEnv("FEATURE_ROADMAP", "true");
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  render(await roadmapPage.default());
}

describe("/proposed", () => {
  it("has a name that cannot be quoted as a claim of support: a conditional, in the title, the tab and the column", async () => {
    await open();
    expect(ROADMAP_TITLE).toBe("What Davidson’s support would add");
    // Read on its own (a tab, a screenshot of the page head, the Profile link) it must not state that MakeItSo
    // has the college's support.
    expect(ROADMAP_TITLE).toMatch(/\bwould\b/);
    expect(ROADMAP_TITLE).not.toMatch(/^with\b/i);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(ROADMAP_TITLE);
    await expect(roadmapPage.generateMetadata()).resolves.toMatchObject({ title: ROADMAP_TITLE });
    expect(document.body.textContent).not.toMatch(/With Davidson’s support/);
    // The column label on every row is the same conditional, without the college's name (it has to fit one line
    // of a third-width column on paper).
    expect(ROADMAP_COLUMN).toBe("What support would add");
    expect(ROADMAP_COLUMNS.proposed).toBe(ROADMAP_COLUMN);
  });

  it("opens with the notice: nothing proposed is agreed, only the Moodle import is built, and no office has endorsed it", async () => {
    await open();
    expect(
      screen.getByRole("heading", { level: 1, name: "What Davidson’s support would add" }),
    ).toBeVisible();
    const notice = screen.getByRole("note", { name: "Proposed, not agreed" });
    expect(notice).toHaveTextContent(
      "Nothing in the “What support would add” column is agreed. None of it is built or connected, except the Moodle calendar import, which is built and which T&I has not reviewed or approved.",
    );
    // The notice's one exception is exactly the rows that say they are built.
    expect(ROADMAP.filter((r) => r.builtNote !== null).map((r) => r.slug)).toEqual([
      "moodle-deadlines",
    ]);
    expect(notice).toHaveTextContent(
      "No Davidson College office has reviewed, approved or endorsed anything on this page.",
    );
    expect(notice).toHaveTextContent("not a Davidson College service");
    // Nothing closes it, and it comes before every row.
    expect(within(notice).queryByRole("button")).toBeNull();
    for (const section of rows()) {
      expect(
        notice.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    // Per request, never at build time.
    expect(next.connection).toHaveBeenCalled();
  });

  it("has six rows, each with the three columns by name", async () => {
    await open();
    expect(rows().map((section) => section.getAttribute("data-roadmap-row"))).toEqual(
      ROADMAP.map((r) => r.slug),
    );
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(6);
    for (const section of rows()) {
      expect(
        within(section)
          .getAllByRole("term")
          .map((term) => term.textContent),
      ).toEqual(["Live today", "What support would add", "The ask"]);
      const proposed = within(section).getByTestId("roadmap-proposed");
      expect(proposed.querySelector("dd")?.textContent).toMatch(/^Proposed(:|, long term)/);
      const built = within(section).getByTestId("roadmap-built");
      if (section.getAttribute("data-roadmap-row") === "moodle-deadlines") {
        expect(built).toHaveTextContent(/^Built\. T&I has not reviewed or approved it\.$/);
      } else {
        expect(built).toHaveTextContent(/^Not connected\. Not built\.$/);
      }
      expect(within(section).getByTestId("roadmap-ask")).toHaveTextContent(/Office to ask: \S/);
    }
  });

  it("never says “Not built” on the Moodle row, whose import a student can use, in either state of its switch", async () => {
    for (const env of [{}, { MOODLE_IMPORT_ENABLED: "false" }] as Record<string, string>[]) {
      await open(env);
      const moodle = row("Moodle course deadlines");
      expect(moodle).not.toHaveTextContent(/Not connected|Not built/);
      expect(within(moodle).getByTestId("roadmap-built")).toHaveTextContent(
        "Built. T&I has not reviewed or approved it.",
      );
      // The proposal is what is asked of T&I, not a promise about what MakeItSo will do.
      expect(within(moodle).getByTestId("roadmap-proposed")).toHaveTextContent(
        "Proposed: T&I reviews the Moodle calendar import and says whether students may use it.",
      );
      expect(moodle).not.toHaveTextContent(/runs only with/);
      cleanup();
      vi.unstubAllEnvs();
    }
  });

  it("marks Degree Works as long term, not today’s ask, in the heading and in the proposed line", async () => {
    await open();
    const degreeWorks = row("Requirements and Degree Works");
    expect(within(degreeWorks).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Long term, not today’s ask",
    );
    expect(within(degreeWorks).getByTestId("roadmap-proposed")).toHaveTextContent(
      /^What support would addProposed, long term, not today’s ask: /,
    );
    expect(within(degreeWorks).getByTestId("roadmap-ask")).toHaveTextContent("Nothing now.");
    expect(screen.getAllByText("Long term, not today’s ask")).toHaveLength(1);
  });

  it("links every “Live today” line to the real feature", async () => {
    await open();
    const links = rows().map((section) => {
      const link = within(within(section).getByTestId("roadmap-live")).getByRole("link");
      return [link.textContent, link.getAttribute("href")];
    });
    expect(links).toEqual([
      ["Open Events", "/events"],
      ["Open Careers", "/careers"],
      ["Open Careers", "/careers"],
      ["Open Profile", "/profile#account"],
      ["Open Syllabi", "/syllabi"],
      ["Open My plan", "/plan?tab=four-year"],
    ]);
  });

  it("adds “Also live today” on the two rows an appointment is part of: the prep sheet, in that office’s version", async () => {
    await open();
    const lines = screen.getAllByTestId("roadmap-prep");
    expect(lines.map((line) => line.closest("section")?.getAttribute("data-roadmap-row"))).toEqual([
      "handshake-feeds",
      "degree-works",
    ]);
    expect(lines[0]).toHaveTextContent(
      "Also live today: The appointment prep sheet for the Matthews Center carries the Handshake appointments link the center publishes.",
    );
    expect(lines[1]).toHaveTextContent(
      "Also live today: The appointment prep sheet lists the requirements not yet finished, for a student to take to their advisor.",
    );
    // Linked by the name My plan and the career pages use for it.
    expect(
      lines.map((line) => {
        const link = within(line).getByRole("link");
        return [link.textContent, link.getAttribute("href")];
      }),
    ).toEqual([
      ["Prepare for an appointment", "/plan/prep?for=career"],
      ["Prepare for an appointment", "/plan/prep"],
    ]);
    // After the three columns, before the source line.
    for (const line of lines) {
      const section = line.closest("section")!;
      const source = within(section).getByTestId("roadmap-source");
      expect(line.compareDocumentPosition(source) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(section.querySelector("dl")!.contains(line)).toBe(false);
    }
  });

  it("says what career pages show for alumni: the directory while it is on, Davidson’s own channels while it is off", async () => {
    await open();
    const on = within(row("Alumni")).getByTestId("roadmap-live");
    expect(on).toHaveTextContent("Career pages list alumni MakeItSo confirmed from public sources");
    expect(on).toHaveTextContent("none of Davidson Connect’s data");
    cleanup();
    await open({ FEATURE_ALUMNI: "false" });
    const off = within(row("Alumni")).getByTestId("roadmap-live");
    expect(off).toHaveTextContent(
      "MakeItSo lists no alumni. Each career page has “Find Davidson alumni”",
    );
    expect(off).not.toHaveTextContent("confirmed from public sources");
    expect(within(off).getByRole("link")).toHaveAttribute("href", "/careers");
    cleanup();
    // Careers off: neither, and no link.
    await open({ FEATURE_ALUMNI: "false", FEATURE_CAREERS: "false" });
    const none = within(row("Alumni")).getByTestId("roadmap-live");
    expect(none).toHaveTextContent(
      /^Live todayMakeItSo has none of Davidson Connect’s data and no connection to it\.$/,
    );
    expect(within(none).queryByRole("link")).toBeNull();
  });

  it("says nobody can open the alumni directory while it is on and no verification email can be sent", async () => {
    // As production runs until a mail provider is set up: every account is unverified and stays so.
    await open({ MAIL_PROVIDER: "none" });
    const live = within(row("Alumni")).getByTestId("roadmap-live");
    expect(live).toHaveTextContent(
      "MakeItSo keeps a list of alumni it confirmed from public sources. It opens only to accounts with a verified Davidson email address, and MakeItSo sends no verification email, so no student can verify an address to open it. MakeItSo has none of Davidson Connect’s data.",
    );
    expect(live).not.toHaveTextContent("Career pages list alumni");
    cleanup();
    // With the directory off the mail provider changes nothing: the card of links needs no verified account.
    await open({ MAIL_PROVIDER: "none", FEATURE_ALUMNI: "false" });
    expect(within(row("Alumni")).getByTestId("roadmap-live")).toHaveTextContent(
      "MakeItSo lists no alumni. Each career page has “Find Davidson alumni”",
    );
  });

  it("says that a page of fictional profiles exists while the alumni directory concept is on, and only then", async () => {
    await open({ FEATURE_ALUMNI: "false" });
    // On a line of its own under the columns, like the prep sheet's, and with no link into the page.
    const line = within(row("Alumni")).getByTestId("roadmap-concept");
    expect(line).toHaveTextContent(
      /^Also live today: A separate page, “Alumni directory concept · sample data”, shows fictional profiles and no real alumni\.$/,
    );
    expect(within(line).queryByRole("link")).toBeNull();
    expect(row("Alumni").querySelector("dl")!.contains(line)).toBe(false);
    expect(screen.getAllByTestId("roadmap-concept")).toHaveLength(1);
    // It is the page's only mention of sample data: the page itself shows none.
    expect((document.body.textContent ?? "").match(/\bsample\b/gi)).toHaveLength(1);
    cleanup();
    await open({ FEATURE_ALUMNI: "false", FEATURE_ALUMNI_PREVIEW: "false" });
    expect(screen.queryByTestId("roadmap-concept")).toBeNull();
    expect(row("Alumni")).not.toHaveTextContent(/concept|sample/);
    expect(document.body.textContent).not.toMatch(/\bsample\b/i);
    cleanup();
    // Careers off: the concept page is off with it.
    await open({ FEATURE_CAREERS: "false" });
    expect(document.body.textContent).not.toMatch(/\bsample\b|concept/i);
  });

  it("says nothing about Events on the student-organizations row: Events has its own switch and its own row", async () => {
    for (const env of [{}, { FEATURE_EVENTS: "false" }] as Record<string, string>[]) {
      await open(env);
      const live = within(row("Student organizations")).getByTestId("roadmap-live");
      expect(live).toHaveTextContent(
        /^Live todayCareer pages list student organizations checked by hand against their public WildcatSync pages\.Open Careers$/,
      );
      expect(live).not.toHaveTextContent(/Events|calendar/);
      cleanup();
      vi.unstubAllEnvs();
    }
  });

  it("says a feature is switched off, and drops its link, while its flag is off", async () => {
    await open({ MOODLE_IMPORT_ENABLED: "false", FEATURE_EVENTS: "false" });
    const moodle = within(row("Moodle course deadlines")).getByTestId("roadmap-live");
    expect(moodle).toHaveTextContent("The Moodle calendar import is built and switched off.");
    expect(moodle).not.toHaveTextContent("can connect");
    expect(within(moodle).queryByRole("link")).toBeNull();
    const events = within(row("Matthews Center events and career fairs")).getByTestId(
      "roadmap-live",
    );
    expect(events).toHaveTextContent("The Events page is switched off right now.");
    expect(within(events).queryByRole("link")).toBeNull();
    // The prep sheet is behind no flag: its line and link stay.
    expect(
      within(
        within(row("Matthews Center events and career fairs")).getByTestId("roadmap-prep"),
      ).getByRole("link"),
    ).toHaveAttribute("href", "/plan/prep?for=career");
    // The others are untouched.
    expect(
      within(within(row("Davidson sign-in")).getByTestId("roadmap-live")).getByRole("link"),
    ).toHaveAttribute("href", "/profile#account");
  });

  it("names each row’s source quietly, with the day it was checked", async () => {
    await open();
    for (const [i, section] of rows().entries()) {
      const line = within(section).getByTestId("roadmap-source");
      expect(line).toHaveTextContent(/^Sources?: /);
      expect(line).toHaveTextContent("· checked Nov 30, 2026");
      expect(line.querySelector("time")).toHaveAttribute("datetime", "2026-11-30");
      const hrefs = within(line)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(hrefs).toEqual(ROADMAP[i]!.sources.map((source) => source.url));
    }
  });

  it("is words only: no image, no form, no sign-in button, one Print button", async () => {
    await open({ FEATURE_ALUMNI_PREVIEW: "false" });
    expect(document.querySelector("img, picture, video, canvas, iframe, form, input")).toBeNull();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Print"]);
    // The sign-in row describes signing in; nothing on the page offers to do it.
    expect(screen.queryByRole("link", { name: /sign in|log in/i })).toBeNull();
    expect(document.body.textContent).not.toMatch(/\bsample\b/i);
  });
});
