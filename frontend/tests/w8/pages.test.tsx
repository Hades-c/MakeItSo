import { render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { SearchView } from "@/app/(hub)/courses/_lib/search";
import type { CoursePageData, ResolvedCoursePage } from "@/app/(hub)/courses/_lib/course";
import type { ResolvedTerms } from "@/lib/types/catalog";
import { course } from "./helpers";

/**
 * Route-level tests for /courses and /courses/[term]/[code]: URL params reach the services, the empty / error /
 * past-the-last-page states, and the course page's real 404s (notFound() before anything renders, also from
 * generateMetadata). The data loaders are replaced here; tests/w8/pages-data.test.ts runs them for real.
 */

const state = vi.hoisted(() => ({
  search: null as unknown,
  searchCalls: [] as unknown[],
  resolved: null as unknown,
  resolveCalls: [] as unknown[],
  page: null as unknown,
  loadCalls: [] as unknown[],
  email: "s@davidson.edu",
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/server/auth/session", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireUser: async () => ({ id: "0123456789abcdef01234567", name: "S", email: state.email }),
}));
vi.mock("@/app/(hub)/courses/_lib/student", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadStudentPlan: async () => null,
}));
vi.mock("@/app/(hub)/courses/_lib/search", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadSearch: async (query: unknown) => {
    state.searchCalls.push(query);
    return state.search;
  },
}));
vi.mock("@/app/(hub)/courses/_lib/course", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  resolveCoursePage: async (params: unknown) => {
    state.resolveCalls.push(params);
    return state.resolved;
  },
  loadCoursePage: async (page: unknown, options: unknown) => {
    state.loadCalls.push(options);
    return { ...(page as object), ...(state.page as object) };
  },
}));

const coursesPage = await import("@/app/(hub)/courses/page");
const coursePage = await import("@/app/(hub)/courses/[term]/[code]/page");

const render = (ui: React.ReactElement) => rtlRender(<TooltipProvider>{ui}</TooltipProvider>);
const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };

function view(patch: Partial<SearchView> = {}): SearchView {
  return {
    term: "202602",
    termOptions: [{ code: "202602", label: "Spring 2027 (registration)" }],
    window: { current: "202601", registration: "202602" },
    filters: { term: "202602", departments: [], requirements: [] },
    result: { term: "202602", items: [], total: 0, page: 1, pageSize: 20, asOf: null },
    rows: [],
    error: null,
    unavailableBefore: null,
    ...patch,
  };
}

beforeEach(() => {
  state.searchCalls = [];
  state.resolveCalls = [];
  state.loadCalls = [];
  state.email = "s@davidson.edu";
});

const search = (params: Record<string, string | string[]>) => ({
  searchParams: Promise.resolve(params),
});

describe("/courses", () => {
  it("passes the URL's search to the catalog and says when nothing matches", async () => {
    state.search = view();
    render(await coursesPage.default(search({ q: "underwater basket weaving", dept: "CSC" })));
    expect(state.searchCalls[0]).toMatchObject({ q: "underwater basket weaving", dept: ["CSC"] });
    expect(
      screen.getByRole("heading", {
        name: "No Spring 2027 courses match “underwater basket weaving”",
      }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/courses?term=202602",
    );
  });

  it("says which link params were ignored", async () => {
    state.search = view();
    render(await coursesPage.default(search({ after: "99:99" })));
    expect(screen.getByTestId("ignored-params")).toBeVisible();
  });

  it("shows the error state when the schedule cannot be searched", async () => {
    state.search = view({ result: null, error: "Schedule data is temporarily unavailable." });
    render(await coursesPage.default(search({})));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Schedule data is temporarily unavailable.",
    );
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/courses?term=202602",
    );
  });

  it("past the last page, offers the first page", async () => {
    state.search = view({
      result: { term: "202602", items: [], total: 30, page: 9, pageSize: 20, asOf: null },
    });
    render(await coursesPage.default(search({ page: "9" })));
    expect(
      screen.getByRole("heading", { name: "There is no page 9 of these results" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Go to the first page" })).toHaveAttribute(
      "href",
      "/courses?term=202602",
    );
  });

  it("lists results with a count and page links that keep the search", async () => {
    const summary = {
      termCode: "202602",
      code: "CSC 221",
      title: "Data Structures",
      topics: false,
      credits: [1],
      reqCodes: [],
      sectionCount: 2,
      openSeats: 48,
      instructorNames: [],
      crossListings: [],
      hasTba: false,
    };
    state.search = view({
      result: { term: "202602", items: [summary], total: 41, page: 2, pageSize: 20, asOf: null },
      rows: [
        {
          summary,
          href: "/courses/202602/CSC-221",
          reqs: [],
          description: null,
          sections: [],
          moreSections: 0,
          add: null,
        },
      ],
    });
    render(await coursesPage.default(search({ q: "data", page: "2" })));
    expect(screen.getByTestId("results-count")).toHaveTextContent(
      "21–40 of 41 courses in Spring 2027",
    );
    const pages = screen.getByRole("navigation", { name: "Result pages" });
    expect(within(pages).getByRole("link", { name: "Previous" })).toHaveAttribute(
      "href",
      "/courses?term=202602&q=data",
    );
    expect(within(pages).getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/courses?term=202602&q=data&page=3",
    );
    expect(within(pages).getByText("Page 2 of 3")).toBeVisible();
  });
});

const params = (term: string, code: string) => ({ params: Promise.resolve({ term, code }) });

function resolved(): ResolvedCoursePage {
  const csc = course("202602", "CSC 221");
  return {
    params: { term: "202602", code: "CSC 221" },
    resolved: {
      terms: [],
      current: "202601",
      registration: "202602",
      asOf: null,
    } satisfies ResolvedTerms,
    course: csc,
    reference: csc,
    history: [{ termCode: "202602", status: "offered", sectionCount: 2 }],
    entry: { termCode: "202602", status: "offered", sectionCount: 2 },
    asOf: null,
  };
}

function pageData(): Partial<CoursePageData> {
  return {
    window: { current: "202601", registration: "202602" },
    departmentName: "Computer Science",
    chosen: course("202602", "CSC 221").sections[0]!,
    ratings: null,
    programs: null,
    week: null,
    add: {
      terms: [{ code: "202602", label: "Spring 2027", availability: "offered", sectionCount: 2 }],
      initialTerm: "202602",
      inPlanTerms: [],
      warnings: {},
      crns: { "202602": "20135" },
      sectionLabels: { "202602": "CSC 221 A" },
      unpublishedNote: null,
    },
    aboutGate: null,
  };
}

describe("/courses/[term]/[code]", () => {
  it("is a 404 for a malformed term or code without reading the catalog", async () => {
    await expect(
      coursePage.default({ ...params("000001", "CSC-221"), searchParams: Promise.resolve({}) }),
    ).rejects.toMatchObject(NOT_FOUND);
    await expect(
      coursePage.default({
        ...params("202602", "not-a-course"),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toMatchObject(NOT_FOUND);
    await expect(coursePage.generateMetadata(params("2026", "CSC-221"))).rejects.toMatchObject(
      NOT_FOUND,
    );
    expect(state.resolveCalls).toEqual([]);
  });

  it("is a 404 when the catalog has no such course", async () => {
    state.resolved = null;
    await expect(
      coursePage.default({ ...params("202602", "XYZ-999"), searchParams: Promise.resolve({}) }),
    ).rejects.toMatchObject(NOT_FOUND);
    expect(state.resolveCalls).toEqual([{ term: "202602", code: "XYZ 999" }]);
  });

  it("renders the course, passing ?crn= through, with metadata", async () => {
    state.resolved = resolved();
    state.page = pageData();
    await expect(coursePage.generateMetadata(params("202602", "csc-221"))).resolves.toEqual({
      title: "CSC 221 · Spring 2027",
      description: "Data Structures",
      alternates: { canonical: "/courses/202602/CSC-221" },
    });
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({ crn: "20136" }),
      }),
    );
    expect(state.loadCalls[0]).toMatchObject({ requestedCrn: "20136" });
    expect(screen.getByRole("heading", { level: 1, name: "Data Structures" })).toBeVisible();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "Computer Science" })).toHaveAttribute(
      "href",
      "/courses?term=202602&dept=CSC",
    );
    expect(screen.getByRole("region", { name: "Add to plan" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Add to Spring 2027" })).toBeVisible();
    expect(screen.getByRole("region", { name: /Sections/ })).toBeVisible();
    expect(screen.getByRole("region", { name: "Other terms" })).toBeVisible();
    // AI off or not configured: no panel at all.
    expect(screen.queryByTestId("course-about-ai")).toBeNull();
  });

  it("redirects other spellings of the code to the canonical URL, keeping ?crn=", async () => {
    state.resolved = resolved();
    state.page = pageData();
    for (const slug of ["csc-221", "CSC%20221", "csc%20221", "CSC221"]) {
      await expect(
        coursePage.default({ ...params("202602", slug), searchParams: Promise.resolve({}) }),
      ).rejects.toMatchObject({
        digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/courses\/202602\/CSC-221;308;/),
      });
    }
    await expect(
      coursePage.default({
        ...params("202602", "csc-221"),
        searchParams: Promise.resolve({ crn: "20136" }),
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining("/courses/202602/CSC-221?crn=20136;308"),
    });
    expect(state.loadCalls).toEqual([]);
  });

  it("ignores a malformed ?crn=", async () => {
    state.resolved = resolved();
    state.page = pageData();
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({ crn: "<script>" }),
      }),
    );
    expect(state.loadCalls[0]).toMatchObject({ requestedCrn: null });
  });

  it("shows the AI panel's gate when AI is on but the student must verify", async () => {
    state.resolved = resolved();
    state.page = { ...pageData(), aboutGate: "unverified" };
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByRole("link", { name: "Verify your Davidson email" })).toHaveAttribute(
      "href",
      "/verify?reason=davidson&next=%2Fcourses%2F202602%2FCSC-221",
    );
  });

  /** The level-2 headings of the rendered page, in document order. */
  const h2s = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent?.trim());

  it("when the AI summary can load, it leads and the official description goes last", async () => {
    // The panel asks for its summary on mount; this answer never settles, so it stays in "loading".
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    try {
      state.resolved = resolved();
      state.page = { ...pageData(), aboutGate: "ready" };
      render(
        await coursePage.default({
          ...params("202602", "CSC-221"),
          searchParams: Promise.resolve({}),
        }),
      );
      const order = h2s();
      const at = (title: string) => order.findIndex((text) => text?.startsWith(title));
      expect(at("About this course")).toBe(0);
      expect(at("Requirements and prerequisites")).toBe(1);
      expect(at("About this course")).toBeLessThan(at("Add to plan"));
      expect(at("Official description")).toBe(order.length - 1);
      expect(at("Other terms")).toBeLessThan(at("Official description"));
      // Exactly one description card, and no "About" card left over at the top.
      expect(order).not.toContain("About");
      expect(screen.getByRole("region", { name: "Official description" })).toHaveAttribute(
        "id",
        "official-description",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** Answers the panel's request with one AiResult, as the route would. */
  const answerWith = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(body), {
            status,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

  const renderReady = async () => {
    state.resolved = resolved();
    state.page = { ...pageData(), aboutGate: "ready" };
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({}),
      }),
    );
  };

  it("when the summary loads, its footer points down to the official text, which stays last", async () => {
    answerWith(200, {
      kind: "ok",
      data: {
        about: { summary: "A tour of data structures.", goodFor: [], topics: [] },
        provenance: {
          model: "m",
          promptVersion: "course-about-v1",
          inputHash: "abc123",
          generatedAt: "2026-09-29T14:00:00.000Z",
        },
      },
      servedModel: "m",
      fallbackUsed: false,
      cached: true,
    });
    try {
      await renderReady();
      const pointer = await screen.findByTestId("about-official-pointer");
      expect(pointer).toHaveTextContent(
        "The requirements and prerequisites below, and the official description at the end of the page, are the official ones.",
      );
      expect(pointer).not.toHaveTextContent(/above/);
      expect(within(pointer).getByRole("link", { name: "official description" })).toHaveAttribute(
        "href",
        "#official-description",
      );
      const order = h2s();
      const at = (title: string) => order.findIndex((text) => text?.startsWith(title));
      expect(at("About this course")).toBe(0);
      expect(at("Requirements and prerequisites")).toBe(1);
      expect(at("Official description")).toBe(order.length - 1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["quota", 429, "You have used today's AI requests. They reset tomorrow."],
    ["budget", 503, "AI is paused for today."],
    ["consent_required", 403, "Turn on AI features in your profile to use this."],
  ])(
    "when the panel ends in %s under gate ready, the official description comes back to the top",
    async (kind, status, message) => {
      answerWith(status, { kind, message });
      try {
        await renderReady();
        expect(await screen.findByText(message)).toBeVisible();
        // The panel reports its outcome in an effect, one render after its notice appears: wait for the move.
        await waitFor(() => expect(h2s()[0]).toBe("Official description"));
        const order = h2s();
        const at = (title: string) => order.findIndex((text) => text?.startsWith(title));
        expect(at("Official description")).toBe(0);
        expect(at("About this course")).toBe(1);
        expect(at("Requirements and prerequisites")).toBe(2);
        // One description card, never one at each end.
        expect(order.filter((text) => text === "Official description")).toHaveLength(1);
        expect(screen.getAllByRole("region", { name: "Official description" })).toHaveLength(1);
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );

  it("when the request itself fails, the official description comes back to the top too", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    try {
      await renderReady();
      expect(
        await screen.findByText("The AI summary could not be loaded. Try again."),
      ).toBeVisible();
      // As above: the outcome is reported in an effect, one render after the notice appears.
      await waitFor(() => expect(h2s()[0]).toBe("Official description"));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("when a verify step comes first, the official About card leads and the panel follows Sections", async () => {
    state.resolved = resolved();
    state.page = { ...pageData(), aboutGate: "unverified" };
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({}),
      }),
    );
    const order = h2s();
    const at = (title: string) => order.findIndex((text) => text?.startsWith(title));
    expect(order[0]).toBe("About");
    expect(at("Sections")).toBeLessThan(at("About this course"));
    expect(at("About this course")).toBeLessThan(at("Other terms"));
    expect(at("Official description")).toBe(-1);
    expect(at("Requirements and prerequisites")).toBe(-1);
  });

  it("with AI off, the official About card leads and no AI panel renders", async () => {
    state.resolved = resolved();
    state.page = pageData();
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({}),
      }),
    );
    const order = h2s();
    expect(order[0]).toBe("About");
    expect(order.some((text) => text?.startsWith("About this course"))).toBe(false);
    expect(order.some((text) => text?.startsWith("Official description"))).toBe(false);
  });

  it("a legacy non-Davidson account gets the explanation without a /verify link", async () => {
    state.email = "student@gmail.com";
    state.resolved = resolved();
    state.page = { ...pageData(), aboutGate: "unverified" };
    render(
      await coursePage.default({
        ...params("202602", "CSC-221"),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByTestId("about-gate")).toHaveTextContent("verified @davidson.edu");
    expect(screen.queryByRole("link", { name: "Verify your Davidson email" })).toBeNull();
  });
});
