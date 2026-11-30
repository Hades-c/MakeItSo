import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PrepSheetView } from "@/app/(hub)/plan/prep/_components/prep-sheet";
import {
  PREP_QUESTION_LINES,
  PREP_SCOPE_LINE,
  type PrepSheet,
} from "@/app/(hub)/plan/prep/_lib/sheet";

/**
 * The appointment prep sheet as rendered (app/(hub)/plan/prep/_components/prep-sheet.tsx): the two versions, a
 * typical student and a brand-new account, and the wording rules a sheet read by an adviser or the Registrar has
 * to keep (the scope line first and in body-size type, sources on what is not the student's own, never the words
 * of a degree audit).
 */

const REGISTRAR_CALENDAR =
  "https://www.davidson.edu/offices-and-services/registrar/academic-calendars/2026-2027";

function sheet(over: Partial<PrepSheet> = {}): PrepSheet {
  return {
    audience: "adviser",
    student: {
      name: "Avery Lakeside",
      classYear: "Class of 2028",
      standing: "Junior (from the graduation year)",
      majors: ["Major in Computer Science (B.S. Degree)"],
      minors: ["Minor in Economics"],
    },
    current: {
      termCode: "202601",
      label: "Fall 2026",
      credits: "4 credits",
      courses: [
        { id: "a1", code: "CSC 221", title: "Data Structures", status: "In progress" },
        { id: "a2", code: "ECO 232", title: "Econometrics", status: "In progress" },
      ],
    },
    next: {
      termCode: "202602",
      label: "Spring 2027",
      credits: "1 credit",
      courses: [{ id: "b1", code: "HIS 357", title: "The Civil War", status: "Planned" }],
    },
    requirements: {
      open: [
        { id: "nsrq", name: "Natural Science (NSRQ)" },
        { id: "pe", name: "Physical Education (PE)" },
      ],
      thisTerm: [
        { id: "ssrq", name: "Social-Scientific Thought (SSRQ)", course: "ECO 232, Fall 2026" },
      ],
      planned: [{ id: "htrq", name: "Historical Thought (HTRQ)", course: "HIS 357, Spring 2027" }],
      completedCount: 8,
      total: 12,
      creditsLine:
        "Unofficial count: 16 of 32 credits done, 21 with courses in progress and planned.",
      rulesNote: "Rules of the 2025-2026 Academic Regulations.",
    },
    careers: ["Software Engineering", "Data Science & Analytics"],
    goals: ["Land an internship"],
    dates: [
      {
        id: "calendar:f26-minor",
        title: "Deadline to Declare a Minor",
        when: "Thu, Oct 1",
        dateTime: "2026-10-01",
        source: "registrar",
        url: REGISTRAR_CALENDAR,
      },
      {
        id: "calendar:f26-webtree",
        title: "WebTree Open: Submit Spring 2027 Course Preferences",
        when: "Mon, Oct 12, 7:00a – Tue, Nov 3, 5:00p",
        dateTime: "2026-10-12T07:00",
        source: "registrar",
        url: REGISTRAR_CALENDAR,
      },
    ],
    moreDates: 3,
    datesChecked: "Sep 30, 2026",
    datesUrl: REGISTRAR_CALENDAR,
    summers: null,
    appointment: null,
    madeOn: "Sep 30, 2026",
    ...over,
  };
}

const CAREER: Partial<PrepSheet> = {
  audience: "career",
  summers: [
    {
      id: "s1",
      term: "Summer 2027",
      kind: "Internship",
      title: "Software internship",
      organization: "A regional bank",
    },
    { id: "s2", term: "Summer 2028", kind: "Research", title: "Lab assistant", organization: null },
  ],
  appointment: {
    name: "Career Advising Appointments (Handshake)",
    url: "https://davidson.joinhandshake.com/appointments",
    printedUrl: "davidson.joinhandshake.com/appointments",
    publishedAt:
      "https://www.davidson.edu/offices-and-services/matthews-center-career-development/student-career-advising",
    checked: "Nov 30, 2026",
  },
};

const EMPTY: Partial<PrepSheet> = {
  student: {
    name: "",
    classYear: "Class of 2030",
    standing: "First-year (from the graduation year)",
    majors: [],
    minors: [],
  },
  current: { termCode: "202601", label: "Fall 2026", credits: "0 credits", courses: [] },
  next: { termCode: "202602", label: "Spring 2027", credits: "0 credits", courses: [] },
  requirements: {
    open: Array.from({ length: 12 }, (_, i) => ({ id: `slot-${i}`, name: `Requirement ${i + 1}` })),
    thisTerm: [],
    planned: [],
    completedCount: 0,
    total: 12,
    creditsLine: "Unofficial count: 0 of 32 credits done, 0 with courses in progress and planned.",
    rulesNote: "Rules of the 2026-2027 Academic Regulations.",
  },
  careers: [],
  goals: [],
  dates: [],
  moreDates: 0,
};

/** The sheet's section headings, in order. */
function sectionTitles(): string[] {
  return screen
    .getAllByRole("heading", { level: 3 })
    .map((heading) => heading.textContent?.replace(/\s+/g, " ").trim() ?? "");
}

describe("the prep sheet for an adviser", () => {
  it("is one labelled article that the print rules single out", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const article = screen.getByRole("article", {
      name: "Appointment prep sheet · For your advisor",
    });
    expect(article).toHaveAttribute("data-plan-print");
    expect(article).toHaveAttribute("data-prep-sheet", "adviser");
    // print.css hides these elements wherever they are, so the sheet uses none of them.
    expect(article.querySelector("header, nav, aside")).toBeNull();
  });

  it("puts the scope line first, in body-size type", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const scope = screen.getByTestId("prep-scope");
    expect(scope).toHaveTextContent(PREP_SCOPE_LINE);
    expect(scope).toHaveTextContent("general graduation requirements only");
    expect(scope).toHaveClass("text-base");
    expect(scope.className).not.toMatch(/text-(?:xs|sm)\b/);
    // Straight after the title row (the title and the day), before anything about the student.
    const title = screen.getByRole("heading", { level: 2 });
    expect(title.parentElement?.nextElementSibling).toBe(scope);
    expect(title.parentElement).toContainElement(screen.getByTestId("prep-made"));
    expect(screen.getByTestId("prep-made")).toHaveTextContent(/^Made on Sep 30, 2026$/);
    const student = screen.getByTestId("prep-student");
    expect(scope.compareDocumentPosition(student) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("says who the student is, as typed", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const student = within(screen.getByTestId("prep-student"));
    const pairs = student
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(pairs).toEqual([
      ["Name", "Avery Lakeside"],
      ["Class year", "Class of 2028 · Junior (from the graduation year)"],
      ["Majors", "Major in Computer Science (B.S. Degree)"],
      ["Minors", "Minor in Economics"],
    ]);
  });

  it("orders the sections for an advising meeting and leaves the career-only ones out", () => {
    render(<PrepSheetView sheet={sheet()} />);
    expect(sectionTitles()).toEqual([
      "This term · Fall 2026 · 4 credits",
      "Next term · Spring 2027 · 1 credit",
      "General graduation requirements: open items",
      "Career paths and goals",
      "Upcoming Registrar dates · next 60 days",
      "Questions I want to ask",
    ]);
    expect(screen.queryByTestId("prep-summers")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prep-summer")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prep-appointment")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Handshake/ })).not.toBeInTheDocument();
  });

  it("lists each term's courses with the code in the mono face and the status in words", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const rows = within(screen.getByTestId("prep-this-term")).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "CSC 221Data StructuresIn progress",
      "ECO 232EconometricsIn progress",
    ]);
    expect(within(rows[0]!).getByText("CSC 221")).toHaveClass("font-mono");
    expect(within(screen.getByTestId("prep-next-term")).getByRole("listitem")).toHaveTextContent(
      "HIS 357The Civil WarPlanned",
    );
  });

  it("lists the tracker's open items by what is missing, and only counts the rest", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const section = screen.getByTestId("prep-requirements");
    const groups = within(section)
      .getAllByRole("term")
      .map((term) => term.textContent?.replace(/\s+/g, " ").trim());
    // What the tracker does not look at, in the sheet's own text size, right under the heading.
    // And where to check: the words the tracker itself carries in My plan, for the adviser reading the paper.
    const note = within(section).getByText(
      "Unofficial. Verify in Degree Works. Not checked: major, minor, GPA, waivers, substitutions.",
    );
    expect(note).toHaveClass("text-sm");
    expect(within(section).getByRole("heading").nextElementSibling).toBe(note);
    expect(groups).toEqual([
      "Nothing in the plan yet (2):",
      "In progress this term (1):",
      "Planned for a later term (1):",
    ]);
    // Each group is one flowing line of entries, a real list for screen readers.
    const lists = within(section).getAllByRole("list");
    expect(lists).toHaveLength(3);
    expect(within(lists[0]!).getAllByRole("listitem")).toHaveLength(2);
    expect(section).toHaveTextContent("Natural Science (NSRQ) · Physical Education (PE)");
    expect(section).toHaveTextContent("Social-Scientific Thought (SSRQ) (ECO 232, Fall 2026)");
    expect(section).toHaveTextContent("Historical Thought (HTRQ) (HIS 357, Spring 2027)");
    expect(section).toHaveTextContent(
      "Not listed: 8 of the 12 that a course typed as completed is tagged for. Unofficial count: 16 of 32 credits done, 21 with courses in progress and planned. Rules of the 2025-2026 Academic Regulations.",
    );
  });

  it("names the chosen career paths and goals, each on one flowing line", () => {
    render(<PrepSheetView sheet={sheet()} />);
    expect(screen.getByTestId("prep-careers")).toHaveTextContent(
      "Career paths: Software Engineering · Data Science & Analytics",
    );
    expect(within(screen.getByTestId("prep-careers")).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("prep-goals")).toHaveTextContent("Goals: Land an internship");
    // Nothing left to choose: no screen-only link.
    expect(within(screen.getByTestId("prep-paths")).queryByRole("link")).not.toBeInTheDocument();
  });

  it("lists the Registrar's dates as one sourced list: each row tagged, the source said once", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const section = screen.getByTestId("prep-dates");
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toHaveAttribute("data-source", "registrar");
    expect(rows[0]).toHaveTextContent(/^Thu, Oct 1 · Deadline to Declare a Minor$/);
    expect(rows[1]).toHaveTextContent(
      "Mon, Oct 12, 7:00a – Tue, Nov 3, 5:00p · WebTree Open: Submit Spring 2027 Course Preferences",
    );
    expect(within(rows[1]!).getByText(/Mon, Oct 12/).tagName).toBe("TIME");
    const container = section.querySelector("[data-provenance]");
    expect(container).toHaveAttribute("data-provenance", "registrar");
    const line = container?.querySelector(".l0");
    expect(line).toHaveTextContent(
      "From the Registrar’s academic calendar (opens in a new tab), checked by MakeItSo on Sep 30, 2026; 3 more in that time are listed there, some for other class years or particular situations. Dates can change: the Registrar’s page is the authority.",
    );
    const link = within(section).getByRole("link", {
      name: "the Registrar’s academic calendar (opens in a new tab)",
    });
    expect(link).toHaveAttribute("href", REGISTRAR_CALENDAR);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("ends with blank ruled lines for the student's own questions", () => {
    render(<PrepSheetView sheet={sheet()} />);
    const section = screen.getByTestId("prep-questions");
    const lines = section.querySelectorAll("[data-prep-lines] > div");
    expect(lines).toHaveLength(PREP_QUESTION_LINES);
    for (const line of lines) expect(line).toHaveClass("border-b", "border-line-strong");
    expect(section.querySelector("[data-prep-lines]")).toHaveAttribute("aria-hidden", "true");
    // No field to type into: nothing new is stored.
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(document.querySelector("form, input, textarea, button")).toBeNull();
    // The last thing on the sheet.
    expect(screen.getByRole("article").lastElementChild).toBe(section);
  });

  it("never reads like a degree audit, and names no grade", () => {
    for (const version of [sheet(), sheet(CAREER), sheet(EMPTY), sheet({ ...EMPTY, ...CAREER })]) {
      const { container, unmount } = render(<PrepSheetView sheet={version} />);
      const text = container.textContent ?? "";
      expect(text).not.toMatch(/\b(?:met|on track|cleared|satisfied|fulfilled)\b/i);
      expect(text).not.toMatch(/\bgrades?\b|\bGPA \d/i);
      expect(text).not.toMatch(/official (?:Davidson|college) (?:sheet|record|audit)/i);
      // Degree Works in the Registrar's own words: "official" is not MakeItSo's word to use about it.
      expect(text).toContain("Degree Works is the college’s degree audit.");
      expect(text).toContain("Unofficial. Verify in Degree Works.");
      expect(text).not.toMatch(/\bofficial audit\b/i);
      unmount();
    }
  });
});

describe("the prep sheet for the Matthews Center", () => {
  it("adds the summer plans and ends, before the questions, with the appointment link", () => {
    render(<PrepSheetView sheet={sheet(CAREER)} />);
    expect(
      screen.getByRole("article", { name: "Appointment prep sheet · For the Matthews Center" }),
    ).toHaveAttribute("data-prep-sheet", "career");
    expect(sectionTitles()).toEqual([
      "This term · Fall 2026 · 4 credits",
      "Next term · Spring 2027 · 1 credit",
      "General graduation requirements: open items",
      "Career paths, goals and summer plans",
      "Upcoming Registrar dates · next 60 days",
      "Book the appointment:",
      "Questions I want to ask",
    ]);
    // Each summer is a labelled line after the paths and the goals.
    expect(screen.getAllByTestId("prep-summer").map((row) => row.textContent)).toEqual([
      "Summer 2027: Internship, Software internship (A regional bank)",
      "Summer 2028: Research, Lab assistant",
    ]);
    const paths = screen.getByTestId("prep-paths");
    expect(
      within(paths)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["Career paths:", "Goals:", "Summer 2027:", "Summer 2028:"]);
  });

  it("names Handshake as the link itself, prints the address, and says who publishes it and when it was checked", () => {
    render(<PrepSheetView sheet={sheet(CAREER)} />);
    const section = screen.getByTestId("prep-appointment");
    const link = within(section).getByRole("link", {
      name: "Source: Handshake, Career Advising Appointments (Handshake) (opens in a new tab)",
    });
    expect(link).toHaveAttribute("href", "https://davidson.joinhandshake.com/appointments");
    expect(link).toHaveAttribute("data-source", "handshake");
    // The address in words too: a link cannot be followed on paper.
    expect(section).toHaveTextContent(
      "Book the appointment: career advising appointments with the Matthews Center are booked in Source: Handshake (login required), at davidson.joinhandshake.com/appointments",
    );
    expect(section).toHaveTextContent(
      "The Matthews Center publishes this link on its Student Career Advising page (opens in a new tab); MakeItSo checked it on Nov 30, 2026.",
    );
    expect(
      within(section).getByRole("link", { name: /its Student Career Advising page/ }),
    ).toHaveAttribute(
      "href",
      "https://www.davidson.edu/offices-and-services/matthews-center-career-development/student-career-advising",
    );
  });

  it("never implies the Matthews Center or the college made the sheet", () => {
    const { container } = render(<PrepSheetView sheet={sheet(CAREER)} />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/from the Matthews Center|by the Matthews Center|Davidson College’s/i);
    expect(text).toContain("an independent student project, not a Davidson College service");
  });
});

describe("the prep sheet for a new account", () => {
  it("says plainly what has not been typed yet, section by section", () => {
    render(<PrepSheetView sheet={sheet({ ...EMPTY, ...CAREER, summers: [] })} />);
    const student = screen.getByTestId("prep-student");
    expect(student).toHaveTextContent("No name typed");
    expect(student).toHaveTextContent("None chosen yet");
    expect(student).toHaveTextContent("None chosen");
    expect(screen.getByTestId("prep-this-term")).toHaveTextContent(
      "No courses typed for Fall 2026 yet.",
    );
    expect(screen.getByTestId("prep-next-term")).toHaveTextContent(
      "No courses typed for Spring 2027 yet.",
    );
    // An empty term's heading names the term and no credit total.
    expect(within(screen.getByTestId("prep-this-term")).getByRole("heading")).toHaveTextContent(
      /^This term · Fall 2026$/,
    );
    expect(screen.getByTestId("prep-careers")).toHaveTextContent("Career paths: none chosen yet");
    expect(screen.getByTestId("prep-goals")).toHaveTextContent("Goals: none chosen yet");
    expect(screen.getByTestId("prep-summers")).toHaveTextContent("Summer plans: none typed yet");
    expect(screen.getByTestId("prep-dates")).toHaveTextContent(
      "No Registrar deadlines or registration dates for this student in the next 60 days.",
    );
    // Even then the source is named, for whoever wants to check.
    expect(screen.getByTestId("prep-dates")).toHaveTextContent(
      "From the Registrar’s academic calendar (opens in a new tab), checked by MakeItSo on Sep 30, 2026. Dates can change",
    );
    const requirements = screen.getByTestId("prep-requirements");
    expect(within(requirements).getByRole("term")).toHaveTextContent(
      "Nothing in the plan yet (12):",
    );
    expect(requirements).not.toHaveTextContent("Not listed:");
  });

  it("offers the way to type each missing thing on screen only", () => {
    render(<PrepSheetView sheet={sheet({ ...EMPTY, ...CAREER, summers: [] })} />);
    const links = [
      ["Add courses in My plan", "/plan?tab=four-year"],
      ["Choose paths and goals in your profile", "/profile"],
      ["Add summer plans in My plan", "/plan?tab=summer"],
    ] as const;
    for (const [name, href] of links) {
      for (const link of screen.getAllByRole("link", { name })) {
        expect(link).toHaveAttribute("href", href);
        // Left off the paper (print.css hides [data-print-hide]).
        expect(link.closest("[data-print-hide]")).not.toBeNull();
        expect(link).toHaveClass("min-h-11");
      }
    }
    expect(screen.getAllByRole("link", { name: "Add courses in My plan" })).toHaveLength(2);
  });

  it("with every requirement tagged by completed work it says so without calling anything met", () => {
    render(
      <PrepSheetView
        sheet={sheet({
          requirements: {
            open: [],
            thisTerm: [],
            planned: [],
            completedCount: 12,
            total: 12,
            creditsLine:
              "Unofficial count: 32 of 32 credits done, 32 with courses in progress and planned.",
            rulesNote: "Rules of the 2026-2027 Academic Regulations.",
          },
        })}
      />,
    );
    const section = screen.getByTestId("prep-requirements");
    expect(section).toHaveTextContent(
      "No open items: a course typed as completed is tagged for each of the 12.",
    );
    expect(within(section).queryByRole("term")).not.toBeInTheDocument();
    expect(section).not.toHaveTextContent("Not listed:");
  });
});
