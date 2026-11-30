import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ROADMAP } from "@/server/content/roadmap";

/**
 * /proposed, "With Davidson's support", with FEATURE_ROADMAP on (off, the page answers 404:
 * tests/server/features.test.ts): the notice first and without a close button, six rows of three labelled columns,
 * every proposed line prefixed "Proposed" and followed by "Not connected. Not built.", "Live today" linking to the
 * real feature only while that feature is on, a quiet sourced line per row, and nothing but words.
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
  it("opens with the notice: nothing proposed is built or agreed, and no office has endorsed it", async () => {
    await open();
    expect(
      screen.getByRole("heading", { level: 1, name: "With Davidson’s support" }),
    ).toBeVisible();
    const notice = screen.getByRole("note", { name: "Proposed, not built" });
    expect(notice).toHaveTextContent(
      "Nothing in the “With Davidson’s support” column is built, connected or agreed.",
    );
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
      ).toEqual(["Live today", "With Davidson’s support", "The ask"]);
      const proposed = within(section).getByTestId("roadmap-proposed");
      expect(proposed.querySelector("dd")?.textContent).toMatch(/^Proposed(:|, long term)/);
      expect(proposed).toHaveTextContent("Not connected. Not built.");
      expect(within(section).getByTestId("roadmap-ask")).toHaveTextContent(/Office to ask: \S/);
    }
  });

  it("marks Degree Works as long term, not today’s ask, in the heading and in the proposed line", async () => {
    await open();
    const degreeWorks = row("Requirements and Degree Works");
    expect(within(degreeWorks).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Long term, not today’s ask",
    );
    expect(within(degreeWorks).getByTestId("roadmap-proposed")).toHaveTextContent(
      /^With Davidson’s supportProposed, long term, not today’s ask: /,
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
    await open();
    expect(document.querySelector("img, picture, video, canvas, iframe, form, input")).toBeNull();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Print"]);
    // The sign-in row describes signing in; nothing on the page offers to do it.
    expect(screen.queryByRole("link", { name: /sign in|log in/i })).toBeNull();
    expect(document.body.textContent).not.toMatch(/\bsample\b/i);
  });
});
