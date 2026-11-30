import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  checkedWords,
  OnCampusCard,
  summerLabel,
  SummersCard,
} from "@/app/(hub)/careers/_components/career-activities";
import { resolveSummers, verifiedRange } from "@/app/(hub)/careers/_lib/activities";
import type { CareerOnCampus, CareerSummer } from "@/lib/types/content";
import { CAREERS, getCareer } from "@/server/content/careers";
import { getProgram, OFFICES, PROGRAMS } from "@/server/content/offices";

/**
 * The career page's "On campus" and "Summers" cards (owner request, 2026-10-29): quiet provenance per the adopted
 * rule (one SourceLine for a single-source list, "via …" per run of rows in a mixed one), new-tab links that say so,
 * office programs shown with their own published audience and deadlines, and no card when a path has none.
 */

const SE = getCareer("software-engineering")!;
const CAREERS_WITH_OUTSIDE = CAREERS.filter((career) =>
  (career.summer ?? []).some((entry) => entry.kind === "outside"),
);

describe("resolveSummers", () => {
  it("resolves an office program to its own record and keeps an outside program's fields", () => {
    const views = resolveSummers(SE.summer, PROGRAMS, OFFICES);
    expect(views.length).toBe(SE.summer!.length);
    const locke = views.find((v) => v.key === "program:locke-white-jr-internship-fund")!;
    const program = getProgram("locke-white-jr-internship-fund")!;
    expect(locke).toMatchObject({
      name: program.name,
      url: program.url,
      audience: program.audience,
      source: "matthews-center",
      officeName: null,
      by: null,
      verifiedAt: program.verifiedAt,
    });
    const reu = views.find((v) => v.name.startsWith("NSF Research Experiences"))!;
    expect(reu).toMatchObject({
      source: null,
      by: "National Science Foundation",
      timing: { label: "Timing", text: expect.stringContaining("January–March") },
    });
  });

  it("names the office for a DAVIDSON OFFICES program and shows its deadlines as published", () => {
    const entries: CareerSummer[] = [
      { kind: "program", program: "abernethy-endowment-grant", description: "Research grant." },
    ];
    const [view] = resolveSummers(entries, PROGRAMS, OFFICES);
    expect(view).toMatchObject({
      source: "davidson-offices",
      officeName: "Undergraduate Research",
      timing: { label: "Deadlines", text: getProgram("abernethy-endowment-grant")!.deadlineText },
    });
    expect(summerLabel(view!)).toBe("via Undergraduate Research");
  });

  it("marks an office program whose pinned deadline days are all behind today; never an outside program", () => {
    const law = getCareer("law")!;
    const diw = (today?: string) =>
      resolveSummers(law.summer, PROGRAMS, OFFICES, today).find(
        (v) => v.key === "program:davidson-in-washington-diw",
      )!;
    // Davidson in Washington: "Friday, November 6, 2026 by 5 p.m.", pinned to 2026-11-06.
    expect(diw("2026-11-06").deadlinePassed).toBe(false);
    expect(diw("2026-12-03")).toMatchObject({
      timing: { label: "Deadlines", text: "Friday, November 6, 2026 by 5 p.m." },
      deadlinePassed: true,
    });
    // Without a day (the AI summer catalog) nothing is marked.
    expect(diw().deadlinePassed).toBe(false);
    // An outside program's timing is free text: no day to compare, so no mark whatever the day.
    const outside = CAREERS_WITH_OUTSIDE.flatMap((career) =>
      resolveSummers(career.summer, PROGRAMS, OFFICES, "2030-01-01").filter(
        (v) => v.source === null,
      ),
    );
    expect(outside.length).toBeGreaterThan(5);
    expect(outside.every((v) => !v.deadlinePassed)).toBe(true);
  });

  it("renders nothing for a slug no program has, and nothing for no entries", () => {
    expect(
      resolveSummers(
        [{ kind: "program", program: "no-such-program", description: "x" }],
        PROGRAMS,
        OFFICES,
      ),
    ).toEqual([]);
    expect(resolveSummers(undefined, PROGRAMS, OFFICES)).toEqual([]);
  });

  it("states one check day, or the range", () => {
    expect(verifiedRange([])).toBeNull();
    expect(checkedWords([{ verifiedAt: "2026-10-29" }, { verifiedAt: "2026-10-29" }])).toBe(
      "checked Oct 29, 2026",
    );
    expect(checkedWords([{ verifiedAt: "2026-10-29" }, { verifiedAt: "2026-09-30" }])).toBe(
      "checked between Sep 30, 2026 and Oct 29, 2026",
    );
  });
});

describe("OnCampusCard", () => {
  it("lists WildcatSync organizations under one source line, links opening in a new tab", () => {
    render(<OnCampusCard entries={SE.onCampus} />);
    const card = screen.getByRole("region", { name: "On campus" });
    expect(within(card).getByRole("heading", { level: 2, name: "On campus" })).toHaveClass(
      "font-display",
    );
    const rows = within(card).getByTestId("career-on-campus").querySelectorAll("li");
    expect(rows).toHaveLength(SE.onCampus!.length);
    for (const row of rows) {
      expect(row).toHaveAttribute("data-source", "wildcatsync");
      // Single source: no per-row note.
      expect(row.querySelector("[data-source] [data-source]")).toBeNull();
    }
    const acm = within(card).getByRole("link", {
      name: /^Davidson College ACM Student Chapter\s?\(opens in a new tab\)$/,
    });
    expect(acm).toHaveAttribute("href", "https://wildcatsync.davidson.edu/organization/acm");
    expect(acm).toHaveAttribute("target", "_blank");
    expect(acm).toHaveAttribute("rel", "noopener noreferrer");
    // 44px on phones, inline from 720px.
    expect(acm).toHaveClass("min-h-11", "md:min-h-0");
    expect(card.querySelector("[data-provenance]")).toHaveAttribute(
      "data-provenance",
      "wildcatsync",
    );
    expect(within(card).getByTestId("on-campus-source")).toHaveTextContent(
      "From WildcatSync, Davidson’s student organization directory · checked Oct 29, 2026",
    );
  });

  it("names the source per run in a mixed list", () => {
    const entries: CareerOnCampus[] = [
      { ...SE.onCampus![0]! },
      { ...SE.onCampus![1]! },
      {
        name: "Some office group",
        url: "https://www.davidson.edu/offices-and-services/student-activities",
        description: "An office-run group.",
        source: "davidson-offices",
        verifiedAt: "2026-10-29",
      },
    ];
    render(<OnCampusCard entries={entries} />);
    const card = screen.getByRole("region", { name: "On campus" });
    expect(card.querySelector("[data-provenance]")).toBeNull();
    const notes = [...card.querySelectorAll("li [data-source]")];
    expect(notes.map((n) => n.textContent)).toEqual([
      "Source: via WildcatSync",
      "Source: via WildcatSync",
      "Source: via Davidson offices",
    ]);
    expect(notes[1]).toHaveClass("sr-only");
    expect(notes[2]).not.toHaveClass("sr-only");
  });

  it("is left out when a path has none", () => {
    const { container } = render(<OnCampusCard entries={undefined} />);
    expect(container).toBeEmptyDOMElement();
    render(<OnCampusCard entries={[]} />);
    expect(screen.queryByRole("region", { name: "On campus" })).toBeNull();
  });
});

describe("SummersCard", () => {
  it("says each row's source in a mixed list, once per run, with audience and timing", () => {
    const arts = getCareer("arts-museum-curation")!;
    render(<SummersCard views={resolveSummers(arts.summer, PROGRAMS, OFFICES)} />);
    const card = screen.getByRole("region", { name: "Summers" });
    expect(within(card).getByRole("heading", { level: 2, name: "Summers" })).toHaveClass(
      "font-display",
    );
    const rows = [
      ...within(card).getByTestId("career-summers").querySelectorAll<HTMLElement>(":scope > li"),
    ];
    expect(rows).toHaveLength(arts.summer!.length);
    // Three Matthews Center grants: the first says it, the next two only to screen readers; then Getty's own.
    const visible = rows.map((row) =>
      [...row.querySelectorAll("span")]
        .filter((s) => /^Source: /.test(s.textContent ?? "") && !s.classList.contains("sr-only"))
        .map((s) => s.textContent),
    );
    expect(visible).toEqual([
      ["Source: via Matthews Center"],
      [],
      [],
      ["Source: via Getty Foundation"],
    ]);
    expect(
      rows[1]!.querySelector('[data-source="matthews-center"][data-source-run]'),
    ).not.toBeNull();
    // The outside program carries no source id (none covers it), only its words.
    expect(rows[3]).not.toHaveAttribute("data-source");
    expect(rows[0]).toHaveAttribute("data-source", "matthews-center");
    expect(within(rows[3]!).getByText("For")).toBeInTheDocument();
    expect(rows[3]).toHaveTextContent("Timing");
    for (const link of within(card).getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAccessibleName(/\(opens in a new tab\)$/);
    }
    expect(card).toHaveTextContent("Confirm on the program’s page before you apply.");
  });

  it("lays out every For / Timing row the same way: label beside value, in one two-column grid", () => {
    render(<SummersCard views={resolveSummers(SE.summer, PROGRAMS, OFFICES)} />);
    const lists = screen.getAllByTestId("summer-facts");
    expect(lists.length).toBeGreaterThan(0);
    for (const dl of lists) {
      expect(dl).toHaveClass("grid", "grid-cols-[auto_minmax(0,1fr)]");
      expect(dl.className).not.toMatch(/flex-wrap/);
      // dt and dd are the grid's own cells, in pairs, so no row can wrap differently from the next.
      const cells = [...dl.children].map((child) => child.tagName);
      expect(cells.length % 2).toBe(0);
      cells.forEach((tag, i) => expect(tag).toBe(i % 2 === 0 ? "DT" : "DD"));
    }
  });

  it("keeps a passed deadline's published text and says Passed beside it", () => {
    const law = getCareer("law")!;
    const { unmount } = render(
      <SummersCard views={resolveSummers(law.summer, PROGRAMS, OFFICES, "2026-12-03")} />,
    );
    const row = screen.getByRole("link", { name: /^Davidson in Washington/ }).closest("li")!;
    expect(row).toHaveTextContent("DeadlinesFriday, November 6, 2026 by 5 p.m. Passed");
    expect(within(row).getByTestId("deadline-passed")).toHaveTextContent("Passed");
    unmount();
    // On the fixtures' day (Sep 30) the same row has no mark.
    render(<SummersCard views={resolveSummers(law.summer, PROGRAMS, OFFICES, "2026-09-30")} />);
    expect(screen.queryByTestId("deadline-passed")).toBeNull();
  });

  it("says a single source once, in a source line", () => {
    const marketing = getCareer("marketing")!;
    render(<SummersCard views={resolveSummers(marketing.summer, PROGRAMS, OFFICES)} />);
    const card = screen.getByRole("region", { name: "Summers" });
    expect(card.querySelector("[data-provenance]")).toHaveAttribute(
      "data-provenance",
      "matthews-center",
    );
    expect(card.querySelectorAll("li [data-source]")).toHaveLength(0);
    expect(within(card).getByTestId("summers-source")).toHaveTextContent(
      /^From Matthews Center · checked Sep 30, 2026\./,
    );
  });

  it("says an outside-only list's organization once", () => {
    const ib = getCareer("investment-banking")!;
    render(<SummersCard views={resolveSummers(ib.summer, PROGRAMS, OFFICES)} />);
    const card = screen.getByRole("region", { name: "Summers" });
    expect(within(card).getByTestId("summers-source")).toHaveTextContent(
      /^From Sponsors for Educational Opportunity · checked Oct 29, 2026\./,
    );
    expect(card.querySelector("[data-provenance]")).toBeNull();
  });

  it("is left out when a path has none", () => {
    expect(getCareer("sports-management")!.summer).toBeUndefined();
    const { container } = render(<SummersCard views={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("career activity lines say what their pages say", () => {
  const onCampus = (career: string, name: string) =>
    getCareer(career)!.onCampus!.find((entry) => entry.name === name)!.description;
  const summer = (career: string, name: string) => {
    const entry = getCareer(career)!.summer!.find(
      (item) => item.kind === "outside" && item.name === name,
    );
    if (!entry || entry.kind !== "outside") throw new Error(`no ${name} on ${career}`);
    return entry;
  };

  it("keeps the clubs' aims as aims, in the tense their WildcatSync pages use", () => {
    expect(onCampus("sports-management", "Sport Management Club")).toMatch(
      /aims to partner with Charlotte-based sports organizations/,
    );
    expect(onCampus("sports-management", "Sport Management Club")).not.toMatch(/partnerships/);
    expect(onCampus("law", "Davidson College Debate Club")).toMatch(
      /plans to compete at invitationals/,
    );
    expect(onCampus("entrepreneurship", "Davidson Blockchain")).toMatch(
      /aims to connect members with companies in the industry/,
    );
  });

  it("says WiCS's purpose and who it is open to as its page does", () => {
    const wics = onCampus("software-engineering", "Women in Computer Science");
    expect(wics).toMatch(/genders underrepresented in computing/);
    expect(wics).toMatch(/open to any student who shares that aim/);
  });

  it("gives SEO's summer-internship review window, not the Edge phase's year-round one", () => {
    const seo = summer("software-engineering", "SEO Career");
    expect(seo.timing).toMatch(/October through April/);
    expect(seo.timing).toMatch(/mid-April/);
    expect(seo.timing).not.toMatch(/year-round/);
  });

  it("says who LSAC's summer pathway programs are for, and that most (not all) state a cost", () => {
    const lsac = summer("law", "Summer pathway programs for prospective law students");
    expect(lsac.eligibility).toMatch(/^Programs for students from underrepresented groups/);
    expect(lsac.eligibility).toMatch(/most say what it costs/);
  });
});
