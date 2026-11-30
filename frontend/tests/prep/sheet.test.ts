import { describe, expect, it } from "vitest";
import { item } from "../plan/factories";
import {
  contentDayText,
  PREP_DATES_SHOWN,
  PREP_NOT_CHECKED,
  PREP_SCOPE_LINE,
  prepAppointment,
  prepDates,
  prepGoals,
  prepRequirements,
  prepStudent,
  prepSummers,
  prepTerm,
  type PrepDateInput,
} from "@/app/(hub)/plan/prep/_lib/sheet";
import { slotLabels } from "@/app/(hub)/plan/_lib/load";
import {
  DEFAULT_PREP_AUDIENCE,
  parsePrepAudience,
  PREP_AUDIENCE_LABELS,
  PREP_AUDIENCES,
  PREP_LINK_LABEL,
  prepHref,
} from "@/lib/prep";
import type { SummerActivity } from "@/lib/types/plan";
import { REQUIREMENT_SLOTS } from "@/lib/types/plan";
import { evaluateRequirements } from "@/server/plan/requirements";

/**
 * The appointment prep sheet's view model (app/(hub)/plan/prep/_lib/sheet.ts) and its URL (lib/prep.ts): pure
 * functions over what the student typed. The sheet must never read like a degree audit, so the wording rules are
 * tested here as rules.
 */

const NOW = new Date("2026-09-30T12:00:00-04:00");
const MANUAL = { languageExempt: false, pe: { lifetimeActivities: 0, teamSport: false } };

describe("lib/prep", () => {
  it("has two versions, the adviser's by default", () => {
    expect(PREP_AUDIENCES).toEqual(["adviser", "career"]);
    expect(DEFAULT_PREP_AUDIENCE).toBe("adviser");
    expect(PREP_AUDIENCE_LABELS).toEqual({
      adviser: "For your advisor",
      career: "For the Matthews Center",
    });
    expect(PREP_LINK_LABEL).toBe("Prepare for an appointment");
  });

  it("reads the version from ?for=, and anything else is the adviser's", () => {
    expect(parsePrepAudience("career")).toBe("career");
    expect(parsePrepAudience("adviser")).toBe("adviser");
    expect(parsePrepAudience(["career", "adviser"])).toBe("career");
    for (const value of [undefined, null, "", "CAREER", "registrar", "../today", []]) {
      expect(parsePrepAudience(value)).toBe("adviser");
    }
  });

  it("builds the two links, and each parses back to its version", () => {
    expect(prepHref()).toBe("/plan/prep");
    expect(prepHref("adviser")).toBe("/plan/prep");
    expect(prepHref("career")).toBe("/plan/prep?for=career");
    for (const audience of PREP_AUDIENCES) {
      const url = new URL(prepHref(audience), "http://localhost");
      expect(url.pathname).toBe("/plan/prep");
      expect(parsePrepAudience(url.searchParams.get("for"))).toBe(audience);
    }
  });
});

describe("the scope line", () => {
  it("says unofficial, typed by the student, general requirements only, and names the college's degree audit", () => {
    expect(PREP_SCOPE_LINE).toMatch(/^Unofficial\./);
    expect(PREP_SCOPE_LINE).toContain("The student typed everything on this sheet into MakeItSo");
    expect(PREP_SCOPE_LINE).toContain("nothing here comes from college records");
    expect(PREP_SCOPE_LINE).toContain("general graduation requirements only");
    expect(PREP_SCOPE_LINE).toMatch(/Degree Works is the college’s degree audit\.$/);
    // The Registrar's page calls it a "degree audit program", never "official": neither does the sheet.
    expect(PREP_SCOPE_LINE).not.toMatch(/official audit/);
  });

  it("names what the tracker does not check, for the line beside the requirement list", () => {
    expect(PREP_NOT_CHECKED).toBe("Not checked: major, minor, GPA, waivers, substitutions.");
  });

  it("says whose project MakeItSo is, in the words every signed-out page uses", () => {
    expect(PREP_SCOPE_LINE).toContain(
      "MakeItSo, an independent student project, not a Davidson College service",
    );
  });
});

describe("prepStudent", () => {
  const profile = {
    name: "  Avery  Lakeside ",
    graduationYear: 2028,
    majors: ["Major in Computer Science (B.S. Degree)"],
    minors: [],
    standing: { standing: "junior", estimated: true },
  } as const;

  it("keeps the name as typed (trimmed at the ends only) and words the class year", () => {
    expect(prepStudent(profile)).toEqual({
      name: "Avery  Lakeside",
      classYear: "Class of 2028",
      standing: "Junior (from the graduation year)",
      majors: ["Major in Computer Science (B.S. Degree)"],
      minors: [],
    });
  });

  it("says when the student set the standing themselves", () => {
    expect(
      prepStudent({ ...profile, standing: { standing: "sophomore", estimated: false } }).standing,
    ).toBe("Sophomore (set by the student)");
  });
});

describe("prepTerm", () => {
  const items = [
    item({
      courseCode: "ECO 232",
      termCode: "202601",
      status: "in-progress",
      title: "Econometrics",
    }),
    item({
      courseCode: "CSC 221",
      termCode: "202601",
      status: "registered",
      title: "Data Structures",
    }),
    item({ courseCode: "MUS 155", termCode: "202601", status: "in-progress", credits: 0.5 }),
    item({ courseCode: "CHE 115", termCode: "202601", status: "dropped" }),
    item({ courseCode: "PHY 120", termCode: "202601", status: "withdrawn" }),
    item({ courseCode: "BIO 111", termCode: "202601", status: "failed" }),
    item({ courseCode: "HIS 357", termCode: "202602", status: "planned" }),
    item({ courseCode: "MAT 113", termCode: null, source: "ap" }),
  ];

  it("lists the term's active courses by code, with their status and the credits together", () => {
    const term = prepTerm("202601", items);
    expect(term.label).toBe("Fall 2026");
    expect(term.credits).toBe("2.5 credits");
    expect(term.courses.map((course) => [course.code, course.title, course.status])).toEqual([
      ["CSC 221", "Data Structures", "Registered"],
      ["ECO 232", "Econometrics", "In progress"],
      ["MUS 155", "MUS 155", "In progress"],
    ]);
  });

  it("leaves failed, dropped and withdrawn courses off the paper", () => {
    const codes = prepTerm("202601", items).courses.map((course) => course.code);
    for (const code of ["CHE 115", "PHY 120", "BIO 111"]) expect(codes).not.toContain(code);
    expect(JSON.stringify(prepTerm("202601", items))).not.toMatch(/failed|dropped|withdrawn/i);
  });

  it("an empty term is an empty list with its label", () => {
    expect(prepTerm("202701", items)).toEqual({
      termCode: "202701",
      label: "Fall 2027",
      credits: "0 credits",
      courses: [],
    });
  });
});

describe("prepRequirements", () => {
  const items = [
    item({ courseCode: "WRI 101", termCode: "202501", status: "completed", reqCodes: ["COMP"] }),
    item({ courseCode: "HIS 141", termCode: "202502", status: "completed", reqCodes: ["HTRQ"] }),
    item({ courseCode: "ECO 101", termCode: "202601", status: "in-progress", reqCodes: ["SSRQ"] }),
    item({ courseCode: "ART 100", termCode: "202602", status: "planned", reqCodes: ["VPRQ"] }),
  ];
  const report = evaluateRequirements({ items, manual: MANUAL, firstTerm: "202501", now: NOW });
  const requirements = prepRequirements(report, items, slotLabels());

  it("groups what is not finished: nothing in the plan, in progress, planned", () => {
    expect(requirements.total).toBe(REQUIREMENT_SLOTS.length);
    expect(requirements.thisTerm).toEqual([
      { id: "ssrq", name: "Social-Scientific Thought (SSRQ)", course: "ECO 101, Fall 2026" },
    ]);
    expect(requirements.planned).toEqual([
      { id: "vprq", name: "Visual and Performing Arts (VPRQ)", course: "ART 100, Spring 2027" },
    ]);
    expect(requirements.open.map((row) => row.name)).toEqual([
      "Literary Studies, Creative Writing, and Rhetoric (LTRQ)",
      "Natural Science (NSRQ)",
      "Mathematical and Quantitative Thought (MQRQ)",
      "Philosophical and Religious Perspectives (PRRQ)",
      "Cultural Diversity (CULT)",
      "Justice, Equality, and Community (JEC)",
      "Language",
      "Physical Education (PE)",
    ]);
    for (const row of requirements.open) expect(row.course).toBeUndefined();
  });

  it("counts the slots a completed course is tagged for, and never lists them", () => {
    expect(requirements.completedCount).toBe(2);
    const listed = [...requirements.open, ...requirements.thisTerm, ...requirements.planned];
    expect(listed).toHaveLength(REQUIREMENT_SLOTS.length - 2);
    expect(listed.map((row) => row.name).join(" ")).not.toMatch(
      /Historical Thought|Writing \(Composition\)/,
    );
  });

  it("keeps the tracker's own credit sentence and says which rules were used", () => {
    expect(requirements.creditsLine).toBe(
      "Unofficial count: 2 of 32 credits done, 4 with courses in progress and planned.",
    );
    expect(requirements.rulesNote).toBe(`Rules of the ${report.catalogYear} Academic Regulations.`);
    expect(report.rulesExact).toBe(true);
  });

  it("says so when the student's catalog year has no verified rules", () => {
    const older = evaluateRequirements({ items, manual: MANUAL, firstTerm: "201901", now: NOW });
    expect(older.rulesExact).toBe(false);
    expect(prepRequirements(older, items, slotLabels()).rulesNote).toBe(
      `MakeItSo has not checked the rules for the student’s catalog year; the ${older.catalogYear} rules are shown.`,
    );
  });

  it("a new account has every slot open", () => {
    const empty = evaluateRequirements({
      items: [],
      manual: MANUAL,
      firstTerm: "202601",
      now: NOW,
    });
    const fresh = prepRequirements(empty, [], slotLabels());
    expect(fresh.open).toHaveLength(REQUIREMENT_SLOTS.length);
    expect([fresh.thisTerm, fresh.planned, fresh.completedCount]).toEqual([[], [], 0]);
    expect(fresh.creditsLine).toBe(
      "Unofficial count: 0 of 32 credits done, 0 with courses in progress and planned.",
    );
  });

  it("never words anything like an audit result", () => {
    const text = JSON.stringify([requirements, PREP_SCOPE_LINE]);
    expect(text).not.toMatch(/\b(?:met|on track|cleared|satisfied|fulfilled|complete[sd]? the)\b/i);
    expect(text).not.toMatch(/\bgrades?\b|\bGPA:/i);
  });
});

describe("prepGoals", () => {
  it("words the chosen goals in the profile's order and drops unknown slugs", () => {
    expect(prepGoals(["internship", "nope", "grad-school"])).toEqual([
      "Land an internship",
      "Go to graduate or professional school",
    ]);
    expect(prepGoals([])).toEqual([]);
  });
});

describe("prepDates", () => {
  function row(id: string, date: string, over: Partial<PrepDateInput> = {}): PrepDateInput {
    return {
      id,
      title: `Row ${id}`,
      date,
      endDate: null,
      time: null,
      source: "registrar",
      url: "https://www.davidson.edu/offices-and-services/registrar/academic-calendars/2026-2027",
      forStudent: true,
      ...over,
    };
  }

  it("lists the rows that are certainly for the student, worded with day, time and window", () => {
    const { dates, more } = prepDates(
      [
        // Another class year's deadline: on the Registrar's page, not on this student's sheet.
        row("a", "2026-10-01", { forStudent: false }),
        row("b", "2026-10-12", { endDate: "2026-11-03", time: "07:00" }),
        row("c", "2026-11-03", { time: "17:00" }),
      ],
      NOW,
      "America/New_York",
      4,
    );
    expect(dates.map((date) => [date.id, date.when])).toEqual([
      // The window closes with the timed row on its last day.
      ["b", "Mon, Oct 12, 7:00a – Tue, Nov 3, 5:00p"],
      ["c", "Tue, Nov 3, 5:00p"],
    ]);
    expect(more).toBe(1);
    expect(dates[0]?.dateTime).toBe("2026-10-12T07:00");
    expect(dates[0]?.source).toBe("registrar");
  });

  it("reads a window's closing time from a row that is not listed itself", () => {
    const { dates } = prepDates(
      [
        row("window", "2026-10-12", { endDate: "2026-11-03", time: "07:00" }),
        row("closes", "2026-11-03", { time: "17:00", forStudent: false }),
      ],
      NOW,
      "America/New_York",
      4,
    );
    expect(dates.map((date) => date.when)).toEqual(["Mon, Oct 12, 7:00a – Tue, Nov 3, 5:00p"]);
  });

  it("lists the first rows that fit the page and counts every row it leaves out", () => {
    const rows = [
      ...Array.from({ length: 7 }, (_, i) =>
        row(String(i), `2026-10-${String(i + 1).padStart(2, "0")}`),
      ),
      row("other", "2026-10-20", { forStudent: false }),
    ];
    // The Matthews Center version has more on it, so it lists one fewer.
    expect(PREP_DATES_SHOWN).toEqual({ adviser: 4, career: 3 });
    const adviser = prepDates(rows, NOW, "America/New_York", PREP_DATES_SHOWN.adviser);
    expect(adviser.dates.map((date) => date.id)).toEqual(["0", "1", "2", "3"]);
    expect(adviser.more).toBe(4);
    const career = prepDates(rows, NOW, "America/New_York", PREP_DATES_SHOWN.career);
    expect(career.dates.map((date) => date.id)).toEqual(["0", "1", "2"]);
    expect(career.more).toBe(5);
    expect(prepDates([], NOW, "America/New_York", 4)).toEqual({ dates: [], more: 0 });
    expect(
      prepDates([row("x", "2026-10-01", { forStudent: false })], NOW, "America/New_York", 4),
    ).toEqual({ dates: [], more: 1 });
  });
});

describe("prepSummers", () => {
  const summers: SummerActivity[] = [
    { id: "1".repeat(24), termCode: "202703", title: "Research assistant", kind: "research" },
    {
      id: "2".repeat(24),
      termCode: "202603",
      title: "Software internship",
      kind: "internship",
      organization: " A regional bank ",
    },
    { id: "3".repeat(24), termCode: "202503", title: "Lifeguard", kind: "job" },
  ];

  it("lists the summers from this academic year's on, oldest first, with kind and organization", () => {
    expect(prepSummers(summers, "202601")).toEqual([
      {
        id: "2".repeat(24),
        term: "Summer 2027",
        kind: "Internship",
        title: "Software internship",
        organization: "A regional bank",
      },
      {
        id: "1".repeat(24),
        term: "Summer 2028",
        kind: "Research",
        title: "Research assistant",
        organization: null,
      },
    ]);
    // In spring the coming summer is still that academic year's.
    expect(prepSummers(summers, "202602").map((summer) => summer.term)).toEqual([
      "Summer 2027",
      "Summer 2028",
    ]);
    expect(prepSummers([], "202601")).toEqual([]);
  });
});

describe("prepAppointment and contentDayText", () => {
  it("prints the link without its scheme and names the page that publishes it", () => {
    expect(
      prepAppointment({
        name: "Career Advising Appointments (Handshake)",
        url: "https://davidson.joinhandshake.com/appointments",
        sources: ["https://www.davidson.edu/roadmap"],
        verifiedAt: "2026-09-30",
      }),
    ).toEqual({
      name: "Career Advising Appointments (Handshake)",
      url: "https://davidson.joinhandshake.com/appointments",
      printedUrl: "davidson.joinhandshake.com/appointments",
      publishedAt: "https://www.davidson.edu/roadmap",
      checked: "Sep 30, 2026",
    });
  });

  it("formats a content day without shifting it", () => {
    expect(contentDayText("2026-11-30")).toBe("Nov 30, 2026");
    expect(contentDayText("2027-01-01")).toBe("Jan 1, 2027");
    expect(contentDayText("soon")).toBe("soon");
  });
});
