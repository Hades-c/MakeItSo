import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrepSheet } from "@/app/(hub)/plan/prep/_lib/sheet";

/**
 * /plan/prep routing: the version comes from the URL (?for=), the sheet is loaded for the signed-in student only,
 * and the screen-only controls (the version switch, Print, Back to My plan) sit outside the printed sheet.
 */

const USER = "650000000000000000000001";
const loadPrepSheet = vi.hoisted(() => vi.fn());
const requireUser = vi.hoisted(() => vi.fn());

vi.mock("@/server/auth/session", () => ({ requireUser }));
vi.mock("@/app/(hub)/plan/prep/_lib/load", () => ({ loadPrepSheet }));

const { default: PrepPage, metadata } = await import("@/app/(hub)/plan/prep/page");

function sheet(audience: PrepSheet["audience"]): PrepSheet {
  return {
    audience,
    student: {
      name: "Sam Student",
      classYear: "Class of 2028",
      standing: "Junior (from the graduation year)",
      majors: [],
      minors: [],
    },
    current: { termCode: "202601", label: "Fall 2026", credits: "0 credits", courses: [] },
    next: { termCode: "202602", label: "Spring 2027", credits: "0 credits", courses: [] },
    requirements: {
      open: [{ id: "htrq", name: "Historical Thought (HTRQ)" }],
      thisTerm: [],
      planned: [],
      completedCount: 0,
      total: 12,
      creditsLine:
        "Unofficial count: 0 of 32 credits done, 0 with courses in progress and planned.",
      rulesNote: "Rules of the 2026-2027 Academic Regulations.",
    },
    careers: [],
    goals: [],
    dates: [],
    moreDates: 0,
    datesChecked: "Sep 30, 2026",
    datesUrl:
      "https://www.davidson.edu/offices-and-services/registrar/academic-calendars/2026-2027",
    summers: audience === "career" ? [] : null,
    appointment: null,
    madeOn: "Sep 30, 2026",
  };
}

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: USER, name: "Sam", email: "s@davidson.edu" });
  loadPrepSheet
    .mockReset()
    .mockImplementation(async (_user: string, audience: PrepSheet["audience"]) => ({
      ok: true,
      data: sheet(audience),
    }));
});

async function renderPage(params: Record<string, string | string[]> = {}) {
  return render(await PrepPage({ searchParams: Promise.resolve(params) }));
}

describe("/plan/prep", () => {
  it("is titled after its link and opens the adviser's version by default", async () => {
    expect(metadata.title).toBe("Prepare for an appointment");
    await renderPage();
    expect(
      screen.getByRole("heading", { level: 1, name: "Prepare for an appointment" }),
    ).toBeInTheDocument();
    expect(requireUser).toHaveBeenCalledTimes(1);
    expect(loadPrepSheet).toHaveBeenCalledWith(USER, "adviser");
    expect(
      screen.getByRole("article", { name: "Appointment prep sheet · For your adviser" }),
    ).toBeInTheDocument();
  });

  it("says nothing is saved or sent", async () => {
    await renderPage();
    expect(
      screen.getByText(
        "One page to print or show on your phone, made from what you have typed into MakeItSo. Nothing is saved or sent anywhere.",
      ),
    ).toBeInTheDocument();
  });

  it("?for=career opens the Matthews Center version; anything else is the adviser's", async () => {
    await renderPage({ for: "career" });
    expect(loadPrepSheet).toHaveBeenLastCalledWith(USER, "career");
    expect(
      screen.getByRole("article", { name: "Appointment prep sheet · For the Matthews Center" }),
    ).toBeInTheDocument();
    for (const value of ["registrar", "", ["nope", "career"]]) {
      await renderPage({ for: value });
      expect(loadPrepSheet).toHaveBeenLastCalledWith(USER, "adviser");
    }
  });

  it("only ever loads the signed-in student's sheet, whatever the URL says", async () => {
    await renderPage({ for: "career", user: "650000000000000000000002", id: "x" });
    expect(loadPrepSheet).toHaveBeenCalledTimes(1);
    expect(loadPrepSheet).toHaveBeenCalledWith(USER, "career");
  });

  it("switches version with two links, the current one marked, outside the printed sheet", async () => {
    await renderPage({ for: "career" });
    const versions = screen.getByRole("list", { name: "Version of the sheet" });
    const [adviser, career] = within(versions).getAllByRole("link");
    expect(adviser).toHaveTextContent("For your adviser");
    expect(adviser).toHaveAttribute("href", "/plan/prep");
    expect(adviser).not.toHaveAttribute("aria-current");
    expect(career).toHaveTextContent("For the Matthews Center");
    expect(career).toHaveAttribute("href", "/plan/prep?for=career");
    expect(career).toHaveAttribute("aria-current", "page");
    for (const link of [adviser, career]) expect(link).toHaveClass("min-h-11");
    const article = screen.getByRole("article");
    expect(article).not.toContainElement(versions);
    expect(versions.closest("[data-print-hide]")).not.toBeNull();
  });

  it("has one Print button and a way back, both outside the sheet", async () => {
    await renderPage();
    const print = screen.getByRole("button", { name: "Print" });
    const back = screen.getByRole("link", { name: "Back to My plan" });
    expect(back).toHaveAttribute("href", "/plan");
    const article = screen.getByRole("article");
    expect(article).not.toContainElement(print);
    expect(article).not.toContainElement(back);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("shows why when the sheet cannot be put together, without a Print button", async () => {
    loadPrepSheet.mockResolvedValue({ ok: false, message: "Down for a moment." });
    await renderPage();
    expect(
      screen.getByRole("heading", { name: "Your prep sheet could not load" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Down for a moment.");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Print" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to My plan" })).toBeInTheDocument();
  });
});
