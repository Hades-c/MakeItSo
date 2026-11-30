import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import OfficeListingPage, { generateMetadata } from "@/app/(marketing)/sources/[office]/page";
import SourcesPage from "@/app/(marketing)/sources/page";
import {
  careerSentences,
  officeListing,
  officeListings,
} from "@/app/(marketing)/sources/_lib/offices";
import { SUPPORT_CONTACT } from "@/app/(auth)/_lib/support";
import { resolveSummers } from "@/app/(hub)/careers/_lib/activities";
import { resolveResources } from "@/app/(hub)/careers/_lib/resources";
import { viaLabel } from "@/components/ui/source-tag";
import { SOURCE_IDS } from "@/lib/sources";
import { programSourceForOffice } from "@/lib/types/content";
import { SUMMER_OFFICE_PROGRAMS } from "@/server/content/career-activities";
import { CAREERS } from "@/server/content/careers";
import { getOffice, officeShortName, OFFICES, PROGRAMS } from "@/server/content/offices";
import type { SourceStatus } from "@/server/sync";

/**
 * /sources and /sources/<office> (app/(marketing)/sources): every source with how it is read and when that last
 * worked, and what MakeItSo says about each Davidson office, word for word.
 */

// connection() needs a request scope; the page only awaits it so flags and sync times are read per request.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));

class NotFound extends Error {}
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notFound: () => {
    throw new NotFound("not found");
  },
}));

// The sync statuses come from the database: each test says what the read returns, or that it fails.
const statuses = vi.hoisted(() => ({
  read: (async () => []) as (now?: Date) => Promise<unknown[]>,
}));
vi.mock("@/server/sync", () => ({
  getSourceStatuses: (now?: Date) => statuses.read(now),
}));

afterEach(() => {
  statuses.read = async () => [];
  vi.unstubAllEnvs();
});

function row(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(
    `[data-testid="source-rows"] > [data-source="${id}"]`,
  );
  if (!el) throw new Error(`no row for ${id}`);
  return el;
}

const normal = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

describe("/sources", () => {
  it("lists every source with what, how, how often and when it last worked", async () => {
    const synced: SourceStatus = {
      id: "course-schedule",
      label: "Course schedule",
      lastSync: new Date("2026-09-30T13:05:00Z"),
      lastAttemptAt: new Date("2026-09-30T13:05:00Z"),
      status: "ok",
      count: 800,
      error: null,
    };
    statuses.read = async () => [synced, { ...synced, id: "wildcatsync", status: "stale" }];
    render(await SourcesPage());

    expect(
      screen.getByRole("heading", { level: 1, name: "Where MakeItSo’s information comes from" }),
    ).toBeInTheDocument();
    const rows = within(screen.getByTestId("source-rows")).getAllByRole("listitem");
    expect(rows.map((li) => li.dataset.source)).toEqual([...SOURCE_IDS]);

    const schedule = row("course-schedule");
    expect(within(schedule).getByTestId("source-method")).toHaveTextContent("Public API");
    expect(schedule).toHaveTextContent("What MakeItSo takes");
    expect(schedule).toHaveTextContent("How often");
    expect(within(schedule).getByTestId("source-status")).toHaveTextContent(
      "Sep 30, 2026, 9:05 AM EDT",
    );
    // The source is named once, as the link to its public page, with the provenance words for screen readers.
    const link = within(schedule).getByRole("link");
    expect(link).toHaveAttribute("href", "https://course-schedule.davidson.edu/");
    expect(link).toHaveAccessibleName(
      "Source: Course schedule, its public page (opens in a new tab)",
    );

    // Out of date is said in words, with an icon, not by colour.
    const stale = within(row("wildcatsync")).getByTestId("source-status");
    expect(stale).toHaveTextContent("Out of date.");
    expect(stale).toHaveAttribute("data-problem");
    expect(stale.querySelector("svg")).not.toBeNull();
    // A source nobody has asked for yet is not a failure.
    expect(within(row("hurt-hub")).getByTestId("source-status")).toHaveTextContent(
      "Not synced yet",
    );
    expect(within(row("registrar")).getByTestId("source-status")).toHaveTextContent(
      /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    );
    expect(row("registrar")).toHaveTextContent("Last checked by hand");
    // Moodle is named but never linked; what a student types has no link either.
    expect(within(row("course-site")).queryByRole("link")).toBeNull();
    expect(within(row("my-plan")).queryByRole("link")).toBeNull();
    // What a plan holds, as the privacy notice and /staff say it: never just "No grades", never a typed deadline.
    expect(row("my-plan")).toHaveTextContent(
      "each with a status they set and whether they chose pass/fail, their WebTree list, the deadlines they keep from a syllabus and the summer activities they enter. No letter grades, GPA or transcripts.",
    );
    expect(document.body.textContent).not.toMatch(/No grades\.|deadlines and summer activities/);
    // The time the statuses were read is on the page (FIXTURES_NOW, with its zone).
    expect(document.getElementById("sources")!.closest("section")).toHaveTextContent(
      "Sync times were read when this page loaded, Sep 30, 2026, 12:00 PM EDT.",
    );
  });

  it("says “Status unavailable” when the statuses cannot be read, and still renders everything else", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    statuses.read = async () => {
      throw new Error("database is down");
    };
    render(await SourcesPage());
    expect(within(row("course-schedule")).getByTestId("source-status")).toHaveTextContent(
      "Status unavailable",
    );
    expect(within(row("catalog")).getByTestId("source-status")).toHaveTextContent(
      "Status unavailable",
    );
    // Hand-checked sources do not depend on the database.
    expect(within(row("matthews-center")).getByTestId("source-status")).toHaveTextContent(
      /^[A-Z][a-z]{2} \d{1,2}, \d{4}$/,
    );
    expect(within(screen.getByTestId("office-listings")).getAllByRole("heading")).toHaveLength(
      OFFICES.length,
    );
    expect(logged).toHaveBeenCalledWith(
      "[sources] could not load the source statuses:",
      expect.any(Error),
    );
    // Never an error message from the failure itself.
    expect(document.body.textContent).not.toMatch(/database is down/);
  });

  it("never shows a source whose feature flag is off", async () => {
    vi.stubEnv("RMP_ENABLED", "false");
    vi.stubEnv("MOODLE_IMPORT_ENABLED", "false");
    vi.stubEnv("AI_ENABLED", "false");
    vi.stubEnv("FEATURE_EVENTS", "false");
    render(await SourcesPage());
    const shown = within(screen.getByTestId("source-rows"))
      .getAllByRole("listitem")
      .map((li) => li.dataset.source);
    expect(shown).toEqual([
      "course-schedule",
      "catalog",
      "registrar",
      "matthews-center",
      "hurt-hub-programs",
      "davidson-offices",
      "handshake",
      "davidson-one",
      "athletics",
      "my-plan",
    ]);
    expect(screen.getByTestId("source-rows")).not.toHaveTextContent(/RateMyProfessors|Moodle/);
    // Career pages are named as a place students see the listings only while Careers is on.
    expect(document.getElementById("offices")!.closest("section")).toHaveTextContent(
      /as program deadlines, and on career pages\./,
    );
    // An office's own page is everything only because it also has what career pages add: said here too.
    expect(document.getElementById("offices")!.closest("section")).toHaveTextContent(
      "read its whole listing, word for word, on a page you can print: the entry and each program as stored, and every sentence of MakeItSo’s own that career pages add about that office’s programs.",
    );
    cleanup();
    vi.stubEnv("FEATURE_CAREERS", "false");
    render(await SourcesPage());
    const offices = document.getElementById("offices")!.closest("section")!;
    expect(offices).toHaveTextContent(/as program deadlines\./);
    expect(offices).toHaveTextContent(/the entry and each program as stored\./);
    expect(offices).not.toHaveTextContent(/career pages/);
  });

  it("names every office and every program, each with its source link and checked date", async () => {
    render(await SourcesPage());
    const listings = screen.getByTestId("office-listings");
    const offices = [...listings.querySelectorAll<HTMLElement>(":scope > li")];
    expect(offices.map((li) => li.dataset.office)).toEqual(OFFICES.map((office) => office.slug));

    for (const office of OFFICES) {
      const block = offices.find((li) => li.dataset.office === office.slug)!;
      // The office's name opens its own listing; its one quiet line names the source and the check date.
      expect(within(block).getByRole("link", { name: office.name })).toHaveAttribute(
        "href",
        `/sources/${office.slug}`,
      );
      expect(block.dataset.provenance).toBe(programSourceForOffice(office.slug));
      expect(block.querySelector(".l0")).toHaveTextContent(/last checked Sep 30, 2026$/);
    }
    // Every program appears exactly once, under the office that runs it, linked to its own page.
    const programLinks = [...listings.querySelectorAll<HTMLAnchorElement>("li[data-source] > a")];
    expect(programLinks).toHaveLength(PROGRAMS.length);
    for (const program of PROGRAMS) {
      const block = offices.find((li) => li.dataset.office === program.officeSlug)!;
      const named = within(block)
        .getAllByRole("link")
        .filter((a) => normal(a.textContent) === `${program.name} (opens in a new tab)`);
      expect(named, program.name).toHaveLength(1);
      const link = named[0]!;
      expect(link).toHaveAttribute("href", program.url);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.closest("li")).toHaveTextContent(/Checked [A-Z][a-z]{2} \d{1,2}, \d{4}$/);
      expect(link.closest("li")!.dataset.source).toBe(program.source);
    }
    expect(document.getElementById("offices")!.closest("section")).toHaveTextContent(
      `${OFFICES.length} Davidson offices and ${PROGRAMS.length} of their programs`,
    );
  });

  it("offers “Report a correction” through the support contact, and says what it does not read", async () => {
    render(await SourcesPage());
    const report = screen.getByTestId("report-correction");
    const link = within(report).getByRole("link", { name: /^Report a correction/ });
    expect(link).toHaveAttribute("href", SUPPORT_CONTACT.url);
    expect(report).toHaveTextContent(SUPPORT_CONTACT.label);
    // The address is spelled out for paper, and a public page comes with the warning.
    expect(report).toHaveTextContent(`(${SUPPORT_CONTACT.url})`);
    expect(link).toHaveAttribute("target", "_blank");
    expect(report).toHaveTextContent(/do not put private details in a public issue/);

    const notRead = document.getElementById("not-read")!.closest("section")!;
    expect(notRead).toHaveTextContent("never asks for a Davidson password");
    expect(notRead).toHaveTextContent("holds no letter grades, transcripts or degree audits");
    expect(notRead).toHaveTextContent("reads nothing from it");
    expect(notRead).toHaveTextContent("never fetches LinkedIn pages");

    const text = document.body.textContent ?? "";
    expect(text).toMatch(/independent student project, not a Davidson College service/);
    // The footer links the privacy notice and both information pages.
    const footer = screen.getByRole("navigation", { name: "About MakeItSo" });
    expect(within(footer).getByRole("link", { name: "Privacy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(
      within(footer).getByRole("link", { name: "For Davidson faculty and staff" }),
    ).toHaveAttribute("href", "/staff");
  });
});

describe("“Report a correction” with a published address (SUPPORT_EMAIL)", () => {
  it("is a mailto whose text is the address, on /sources and on an office's listing, without the public-issue warning", async () => {
    vi.stubEnv("SUPPORT_EMAIL", "help@makeitso.example");
    for (const open of [
      async () => SourcesPage(),
      async () => OfficeListingPage({ params: Promise.resolve({ office: "matthews-center" }) }),
    ]) {
      render(await open());
      const report = screen.getByTestId("report-correction");
      expect(normal(report.textContent)).toMatch(
        /Report a correction to help@makeitso\.example: say which entry, what is wrong, and the page that shows the right information\.$/,
      );
      const link = within(report).getByRole("link");
      expect(link).toHaveTextContent(/^help@makeitso\.example$/);
      expect(link).toHaveAttribute("href", "mailto:help@makeitso.example");
      expect(link).not.toHaveAttribute("target");
      expect(report).not.toHaveTextContent(/GitHub|public issue/);
      cleanup();
    }
  });

  it("falls back to the GitHub page when the address is malformed", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SUPPORT_EMAIL", "call me maybe");
    render(await SourcesPage());
    expect(
      within(screen.getByTestId("report-correction")).getByRole("link", {
        name: /^Report a correction/,
      }),
    ).toHaveAttribute("href", SUPPORT_CONTACT.url);
    log.mockRestore();
  });
});

describe("office listings", () => {
  it("files every program under exactly one office", () => {
    const listings = officeListings();
    expect(listings.map((listing) => listing.office.slug)).toEqual(OFFICES.map((o) => o.slug));
    const listed = listings.flatMap((listing) => listing.programs.map((program) => program.slug));
    expect([...listed].sort()).toEqual(PROGRAMS.map((program) => program.slug).sort());
    for (const { office, programs, source, checkedAt } of listings) {
      // The office's own order first.
      expect(
        programs.map((p) => p.slug).filter((slug) => office.programSlugs.includes(slug)),
      ).toEqual(office.programSlugs.filter((slug) => programs.some((p) => p.slug === slug)));
      for (const program of programs) expect(program.source).toBe(source);
      expect(checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(officeListing("no-such-office")).toBeUndefined();
  });
});

describe("/sources/<office>", () => {
  const params = (office: string) => ({ params: Promise.resolve({ office }) });

  it("shows the office's entry and every program word for word", async () => {
    render(await OfficeListingPage(params("matthews-center")));
    const listing = officeListing("matthews-center")!;
    expect(
      screen.getByRole("heading", { level: 1, name: listing.office.name }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("office-source-line")).toHaveTextContent(
      "Matthews Center: typed in by hand from this office’s public pages · last checked Sep 30, 2026",
    );
    // The office: its name is what students see; the description and services are kept, and labelled so.
    const entry = screen.getByTestId("office-entry");
    expect(normal(entry.textContent)).toContain(normal(listing.office.description));
    for (const service of listing.office.services) {
      expect(normal(entry.textContent)).toContain(normal(service));
    }
    expect(entry).toHaveTextContent("Background, not shown to students");
    expect(entry).toHaveTextContent("Services, not shown to students");
    expect(entry).toHaveTextContent("no page shows them to students");

    const entries = screen.getAllByTestId("program-entry");
    expect(entries).toHaveLength(listing.programs.length);
    for (const [i, program] of listing.programs.entries()) {
      const li = entries[i]!;
      const text = normal(li.textContent);
      expect(within(li).getByRole("heading", { level: 3 })).toHaveTextContent(program.name);
      // The description is background: kept, labelled, and said to be read by AI only where it can be.
      expect(normal(within(li).getByTestId("program-background").textContent)).toBe(
        normal(program.description),
      );
      expect(text).toContain("Background, not shown to students");
      expect(within(li).queryAllByTestId("program-ai-note")).toHaveLength(
        SUMMER_OFFICE_PROGRAMS.includes(program.slug) ? 1 : 0,
      );
      if (program.amount) expect(text).toContain(normal(program.amount));
      if (program.deadlineText) expect(text).toContain(normal(program.deadlineText));
      if (program.audience) expect(text).toContain(normal(program.audience));
      expect(text).toContain("Checked Sep 30, 2026 against");
      const hrefs = within(li)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href"));
      expect(hrefs).toEqual([program.url, ...program.sources]);
      expect(li.dataset.source).toBe("matthews-center");
    }
    // The dates Due soon uses are shown as dates.
    expect(entries[0]).toHaveTextContent("Application deadline #1: Mar 1, 2027");
    expect(screen.getByTestId("report-correction")).toHaveTextContent(/Report a correction/);
    expect(screen.getByRole("link", { name: "All offices and sources" })).toHaveAttribute(
      "href",
      "/sources#offices",
    );
    expect(document.body.textContent).toMatch(/the College has\s+not reviewed this listing/);
    // Some Matthews Center programs are summer options the AI picks may read about.
    expect(screen.getAllByTestId("program-ai-note").length).toBeGreaterThan(0);
  });

  /**
   * What a career page puts beside an office's name, read the way the page reads it: the "via …" words of each
   * row of the At Davidson and Summers cards (viaLabel of the resolved source and office name) and the row's
   * description. Independent of careerSentences, which goes by the program's office.
   */
  function shownOnCareerPages(officeSlug: string): { description: string; career: string }[] {
    const office = getOffice(officeSlug)!;
    const source = programSourceForOffice(office.slug);
    const via = viaLabel(source, source === "davidson-offices" ? officeShortName(office) : null);
    const rows: { description: string; career: string }[] = [];
    for (const career of CAREERS) {
      for (const resource of resolveResources(career.davidsonResources, OFFICES, PROGRAMS)) {
        if (!resource.source || !resource.description) continue;
        // A page of davidson.edu that belongs to no listed office says "via Davidson offices": no office's row.
        if (resource.source === "davidson-offices" && !resource.officeName) continue;
        if (viaLabel(resource.source, resource.officeName) === via) {
          rows.push({ description: resource.description, career: career.name });
        }
      }
      for (const view of resolveSummers(career.summer, PROGRAMS, OFFICES)) {
        if (!view.source) continue;
        if (viaLabel(view.source, view.officeName) === via) {
          rows.push({ description: view.description, career: career.name });
        }
      }
    }
    return rows;
  }

  it("lists every sentence career pages show beside the office's name, with the career pages that show it", async () => {
    render(await OfficeListingPage(params("matthews-center")));
    const office = getOffice("matthews-center")!;
    const sentences = careerSentences(office);
    const shown = shownOnCareerPages("matthews-center");
    expect(shown.length).toBeGreaterThan(40);

    const part = screen.getByTestId("career-sentences");
    expect(part).toHaveTextContent(
      "Career pages describe some of this office’s programs and pages in a sentence beside the office’s name. MakeItSo wrote these; they are not the office’s words. Every one is below, with the career pages it appears on.",
    );
    expect(part).not.toHaveTextContent(/switched off/);
    const entries = within(part).getAllByTestId("career-sentence");
    expect(entries).toHaveLength(sentences.length);
    const text = normal(part.textContent);
    // Nothing a career page says about this office is missing from its page, and each names its career page.
    for (const row of shown) {
      const entry = entries.find(
        (li) =>
          normal(within(li).getByTestId("career-sentence-text").textContent) ===
          normal(row.description),
      );
      expect(entry, row.description).toBeDefined();
      expect(normal(entry!.textContent), row.description).toContain(row.career);
    }
    // The two the review named: a Summers line, and an At Davidson resource that names graduates' funds.
    expect(text).toContain(
      "A Matthews Center grant for a summer internship, with preference for students headed for science, technology or medicine.",
    );
    expect(text).toMatch(/Carolyn and George Cretekos ’?'?69 Public Service Internship/);
    const summers = entries.filter((li) => li.dataset.card === "Summers");
    expect(summers.length).toBeGreaterThan(0);
    expect(summers[0]).toHaveTextContent(/^.+In “Summers” on the career pages? .+\.$/);
    // Each entry links the page the career page links.
    for (const [i, sentence] of sentences.entries()) {
      expect(within(entries[i]!).getByRole("link")).toHaveAttribute("href", sentence.url);
    }

    // The lead claims only what the page has: the stored listing, and these sentences, counted.
    const lead = normal(screen.getByTestId("office-lead").textContent);
    expect(lead).toContain(
      `the office’s entry and ${officeListing("matthews-center")!.programs.length} programs as stored, with what students are shown and the background kept with it, and the ${sentences.length} sentences of MakeItSo’s own that career pages add about them.`,
    );
    expect(lead).not.toMatch(/everything MakeItSo holds/);
    expect(normal(screen.getByTestId("office-shown").textContent)).toBe(
      "Where a program appears to students (Today’s deadlines, the career pages), they are shown its name, amount, deadline, audience and link, and on a career page a one-line description written by MakeItSo, listed under “On career pages” below. To keep a copy, print this page from your browser.",
    );
  });

  it("covers every office: what career pages show beside its name is on its page", () => {
    let total = 0;
    for (const office of OFFICES) {
      const onPage = new Set(careerSentences(office).map((s) => normal(s.description)));
      for (const row of shownOnCareerPages(office.slug)) {
        expect(onPage.has(normal(row.description)), `${office.slug}: ${row.description}`).toBe(
          true,
        );
        total += 1;
      }
    }
    expect(total).toBeGreaterThan(90);
  });

  it("says no student sees the career-page sentences while Careers is switched off, and leaves the part out when there are none", async () => {
    vi.stubEnv("FEATURE_CAREERS", "false");
    render(await OfficeListingPage(params("matthews-center")));
    expect(screen.getByTestId("career-sentences")).toHaveTextContent(
      "The Careers pages are switched off right now, so no student sees them.",
    );
    cleanup();
    vi.unstubAllEnvs();

    const none = OFFICES.find((office) => careerSentences(office).length === 0)!;
    render(await OfficeListingPage(params(none.slug)));
    expect(screen.queryByTestId("career-sentences")).toBeNull();
    expect(normal(screen.getByTestId("office-lead").textContent)).not.toMatch(/career pages add/);
    expect(normal(screen.getByTestId("office-shown").textContent)).toBe(
      "Where a program appears to students (Today’s deadlines, the career pages), they are shown its name, amount, deadline, audience and link. To keep a copy, print this page from your browser.",
    );
  });

  it("renders an office without programs, and titles the page after the office", async () => {
    const empty = officeListings().find((listing) => listing.programs.length === 0);
    const any = empty ?? officeListings()[0]!;
    render(await OfficeListingPage(params(any.office.slug)));
    expect(screen.getByRole("heading", { level: 1, name: any.office.name })).toBeInTheDocument();
    expect(screen.queryAllByTestId("program-entry")).toHaveLength(any.programs.length);
    await expect(generateMetadata(params("registrar"))).resolves.toMatchObject({
      title: "What MakeItSo says about Registrar's Office",
    });
  });

  it("answers 404 for an office MakeItSo does not list", async () => {
    await expect(OfficeListingPage(params("no-such-office"))).rejects.toBeInstanceOf(NotFound);
    await expect(generateMetadata(params("no-such-office"))).rejects.toBeInstanceOf(NotFound);
  });
});
