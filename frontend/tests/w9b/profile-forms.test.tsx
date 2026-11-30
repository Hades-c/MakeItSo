import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AcademicsForm } from "@/app/(hub)/profile/_components/academics-form";
import { AiConsentPanel } from "@/app/(hub)/profile/_components/ai-consent-panel";
import { DeleteAccount, DownloadData } from "@/app/(hub)/profile/_components/data-controls";
import { GoalsPicker } from "@/app/(hub)/profile/_components/goals-picker";
import { InterestsPicker } from "@/app/(hub)/profile/_components/interests-picker";
import { NameForm } from "@/app/(hub)/profile/_components/name-form";
import { PasswordForm } from "@/app/(hub)/profile/_components/password-form";
import { SignOutEverywhere } from "@/app/(hub)/profile/_components/sign-out-everywhere";
import type { CareerOption } from "@/app/(hub)/profile/_lib/load";
import type { Profile } from "@/lib/api/profile";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
const nextAuth = vi.hoisted(() => ({ signIn: vi.fn() }));
const nav = vi.hoisted(() => ({ hardNavigate: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("next-auth/react", () => ({ signIn: nextAuth.signIn }));
vi.mock("@/app/(hub)/profile/_lib/navigate", () => nav);

// Radix Select flows are many real user events each; the default 5 s is tight on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

const NOW = "2026-09-30T16:00:00.000Z";
const TZ = "America/New_York";

const PROFILE: Profile = {
  id: "0123456789abcdef01234567",
  name: "Casey Wildcat",
  email: "casey@davidson.edu",
  emailVerifiedAt: null,
  davidson: true,
  majors: [],
  minors: [],
  graduationYear: 2029,
  firstTerm: null,
  standingOverride: null,
  interests: [],
  goals: [],
  aiConsentAt: null,
  adultAttestedAt: null,
  onboardedAt: null,
  createdAt: NOW,
};

type FetchCall = { url: string; method: string; body: unknown };
let calls: FetchCall[] = [];

/** Answer callApi's fetches in order with [status, body] pairs (or a promise of one, to hold an answer back). */
function stubFetch(...answers: ([number, unknown] | Promise<[number, unknown]>)[]) {
  calls = [];
  const queue = [...answers];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        method: init.method ?? "GET",
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      });
      const [status, body] = await (queue.shift() ?? [500, {}]);
      return new Response(status === 204 ? null : JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
}

function profileAnswer(patch: Partial<Profile> = {}): [number, unknown] {
  return [200, { profile: { ...PROFILE, ...patch } }];
}

function invalid(issues: { path: string; message: string }[]): [number, unknown] {
  return [
    400,
    { error: { code: "validation_failed", message: "Some fields are invalid.", issues } },
  ];
}

beforeAll(() => {
  // Radix Select measures and captures the pointer; jsdom has neither.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});

beforeEach(() => {
  router.refresh.mockReset();
  nextAuth.signIn.mockReset();
  nav.hardNavigate.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const alertWith = (text: string | RegExp) =>
  screen
    .getAllByRole("alert")
    .find((el) =>
      typeof text === "string" ? el.textContent?.includes(text) : text.test(el.textContent ?? ""),
    );

async function choose(trigger: HTMLElement, option: string) {
  await userEvent.click(trigger);
  await userEvent.click(await screen.findByRole("option", { name: option }));
}

describe("NameForm", () => {
  it("saves the name and refreshes the shell", async () => {
    stubFetch(profileAnswer({ name: "Casey Q. Wildcat" }));
    render(<NameForm initialName="Casey Wildcat" />);
    const save = screen.getByRole("button", { name: "Save name" });
    // Nothing to save yet: marked disabled, but still focusable.
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(save).toBeEnabled();
    const input = screen.getByLabelText("Name");
    await userEvent.clear(input);
    await userEvent.type(input, "Casey Q. Wildcat");
    await userEvent.click(save);
    expect(calls).toEqual([
      { url: "/api/profile", method: "PATCH", body: { name: "Casey Q. Wildcat" } },
    ]);
    const saved = await screen.findByText("Name saved.");
    expect(saved).toHaveAttribute("role", "status");
    // Status green is icon + words, never colour alone.
    expect(saved.querySelector("svg[aria-hidden]")).not.toBeNull();
    expect(router.refresh).toHaveBeenCalled();
    expect(save).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps focus on Save after saving with Enter, and ignores a second Enter", async () => {
    stubFetch(profileAnswer({ name: "Casey Q" }));
    render(<NameForm initialName="Casey" />);
    const input = screen.getByLabelText("Name");
    await userEvent.type(input, " Q");
    await userEvent.tab();
    const save = screen.getByRole("button", { name: "Save name" });
    expect(save).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByText("Name saved.")).toBeInTheDocument();
    expect(save).toHaveFocus();
    expect(save).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Enter}");
    expect(calls).toHaveLength(1);
  });

  it("announces a blank name and focuses the field, without a request", async () => {
    stubFetch();
    render(<NameForm initialName="Casey" />);
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "  ");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(alertWith("Name: Enter your name.")).toBeDefined();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
    expect(calls).toEqual([]);
  });

  it("shows a server field error on the field", async () => {
    stubFetch(invalid([{ path: "name", message: "Too long." }]));
    render(<NameForm initialName="Casey" />);
    await userEvent.type(screen.getByLabelText("Name"), " W");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    await waitFor(() => expect(alertWith("Name: Too long.")).toBeDefined());
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });
});

const MAJORS = [
  "Major in Biology (B.S. Degree)",
  "Major in Computer Science (B.S. Degree)",
  "Major in Economics (A.B. Degree)",
];
const MINORS = ["Minor in Economics", "Interdisciplinary Minor in Data Science"];

function academics(initial: Partial<Profile> = {}) {
  const values = { ...PROFILE, ...initial };
  return render(
    <AcademicsForm
      initial={{
        majors: values.majors,
        minors: values.minors,
        graduationYear: values.graduationYear,
        firstTerm: values.firstTerm,
        standingOverride: values.standingOverride,
      }}
      majorNames={MAJORS}
      minorNames={MINORS}
      now={NOW}
    />,
  );
}

describe("AcademicsForm", () => {
  it("explains the choices without a catalog offering of their own and links their catalog pages", () => {
    academics();
    const majors = within(screen.getByRole("group", { name: "Majors" }));
    expect(majors.getByTestId("unlisted-major")).toHaveTextContent(
      "Student-designed major (Center for Interdisciplinary Studies): A major through the Center for Interdisciplinary Studies is applied for and approved there",
    );
    // jsdom drops the space before the sr-only cue from the computed name; browsers keep it.
    const cis = majors.getByRole("link", {
      name: /^Center for Interdisciplinary Studies in the catalog\s?\(opens in a new tab\)$/,
    });
    expect(cis).toHaveAttribute(
      "href",
      "https://catalog.davidson.edu/preview_program.php?catoid=28&poid=1794",
    );
    // A text link: near-black and underlined (the `link` utility), never red text.
    expect(cis).toHaveClass("link");
    expect(cis).not.toHaveClass("text-primary");
    const minors = within(screen.getByRole("group", { name: "Minors" }));
    expect(
      minors.getByRole("link", { name: /^Arab Studies in the catalog\s?\(opens in a new tab\)$/ }),
    ).toHaveAttribute(
      "href",
      "https://catalog.davidson.edu/preview_program.php?catoid=28&poid=1791",
    );
  });

  it("adds majors and a minor, sets the year, first term and standing, and saves every field", async () => {
    stubFetch(
      profileAnswer({
        majors: ["Major in Computer Science (B.S. Degree)", "Major in Economics (A.B. Degree)"],
        minors: ["Minor in Economics"],
        graduationYear: 2028,
        firstTerm: "202401",
        standingOverride: "junior",
      }),
    );
    academics();
    const save = screen.getByRole("button", { name: "Save academics" });
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("No major chosen.")).toBeInTheDocument();
    expect(screen.getByLabelText("Class standing")).toHaveAccessibleDescription(
      /Now: Sophomore \(from your graduation year\)/,
    );

    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    await choose(screen.getByLabelText("Major 1"), "Major in Computer Science (B.S. Degree)");
    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    // A major already chosen is not offered again.
    await userEvent.click(screen.getByLabelText("Major 2"));
    expect(
      screen.queryByRole("option", { name: "Major in Computer Science (B.S. Degree)" }),
    ).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "Major in Economics (A.B. Degree)" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a minor" }));
    await choose(screen.getByLabelText("Minor 1"), "Minor in Economics");

    await choose(screen.getByLabelText("Graduation year"), "Class of 2028");
    expect(screen.getByLabelText("Class standing")).toHaveAccessibleDescription(
      /Now: Junior \(from/,
    );
    await choose(screen.getByLabelText("First term at Davidson"), "Fall 2024");
    await choose(screen.getByLabelText("Class standing"), "Junior");
    expect(screen.getByLabelText("Class standing")).toHaveAccessibleDescription(
      /Junior \(set by you\)/,
    );

    await userEvent.click(save);
    expect(calls).toEqual([
      {
        url: "/api/profile",
        method: "PATCH",
        body: {
          majors: ["Major in Computer Science (B.S. Degree)", "Major in Economics (A.B. Degree)"],
          minors: ["Minor in Economics"],
          graduationYear: 2028,
          firstTerm: "202401",
          standingOverride: "junior",
        },
      },
    ]);
    expect(await screen.findByText("Academics saved.")).toHaveAttribute("role", "status");
    expect(save).toHaveAttribute("aria-disabled", "true");
    // Focus stays on Save (it is not natively disabled, so it does not drop focus to the page).
    expect(save).toHaveFocus();
  });

  it("clears: removing every major, Not set and From my graduation year send [] and null", async () => {
    stubFetch(profileAnswer());
    academics({
      majors: ["Major in Biology (B.S. Degree)"],
      firstTerm: "202501",
      standingOverride: "senior",
    });
    expect(screen.getByLabelText("First term at Davidson")).toHaveTextContent("Fall 2025");
    await userEvent.click(
      screen.getByRole("button", { name: "Remove Major in Biology (B.S. Degree)" }),
    );
    expect(screen.getByText("No major chosen.")).toBeInTheDocument();
    await choose(screen.getByLabelText("First term at Davidson"), "Not set");
    expect(screen.getByLabelText("First term at Davidson")).toHaveAccessibleDescription(
      "Not set: MakeItSo assumes Fall 2025.",
    );
    await choose(screen.getByLabelText("Class standing"), "From my graduation year (Sophomore)");
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    // Only what changed: the minors and the graduation year were not touched.
    expect(calls[0]?.body).toEqual({
      majors: [],
      firstTerm: null,
      standingOverride: null,
    });
    expect(await screen.findByText("Academics saved.")).toBeInTheDocument();
  });

  it("stops a first term that no longer fits the graduation year before sending", async () => {
    stubFetch();
    academics({ firstTerm: "202601" });
    await choose(screen.getByLabelText("Graduation year"), "Class of 2026");
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    expect(
      alertWith(
        "First term at Davidson: The first term and the graduation year do not fit together.",
      ),
    ).toBeDefined();
    expect(screen.getByLabelText("First term at Davidson")).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it("puts the server's issues on their fields and focuses the first", async () => {
    stubFetch(invalid([{ path: "majors.0", message: "Pick a name from the list of programs." }]));
    academics({ majors: ["Major in Biology (B.S. Degree)"] });
    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    await choose(screen.getByLabelText("Major 2"), "Major in Economics (A.B. Degree)");
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    await waitFor(() =>
      expect(alertWith("Majors: Pick a name from the list of programs.")).toBeDefined(),
    );
    const majors = screen.getByRole("group", { name: "Majors" });
    expect(majors).toHaveFocus();
    expect(majors).toHaveAccessibleDescription("Pick a name from the list of programs.");
  });

  it("sends only what changed, so a stored name the catalog dropped never blocks a save", async () => {
    stubFetch(
      profileAnswer({ majors: ["Major in Old Studies (B.A. Degree)"], graduationYear: 2030 }),
    );
    academics({ majors: ["Major in Old Studies (B.A. Degree)"] });
    const row = screen.getByLabelText("Major 1");
    expect(row).toHaveTextContent("Major in Old Studies (B.A. Degree)");
    expect(row).toHaveAttribute("aria-invalid", "true");
    expect(row).toHaveAccessibleDescription(
      "No longer in the Davidson catalog: choose its current name.",
    );
    await choose(screen.getByLabelText("Graduation year"), "Class of 2030");
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    expect(calls).toEqual([
      { url: "/api/profile", method: "PATCH", body: { graduationYear: 2030 } },
    ]);
    expect(await screen.findByText("Academics saved.")).toBeInTheDocument();
  });

  it("replaces a dropped name with its current one", async () => {
    stubFetch(profileAnswer({ majors: ["Major in Biology (B.S. Degree)"] }));
    academics({ majors: ["Major in Old Studies (B.A. Degree)"] });
    await choose(screen.getByLabelText("Major 1"), "Major in Biology (B.S. Degree)");
    expect(
      screen.queryByText("No longer in the Davidson catalog: choose its current name."),
    ).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    expect(calls[0]?.body).toEqual({ majors: ["Major in Biology (B.S. Degree)"] });
  });

  it("moves focus to each new row's select, and to the last row once Add is gone", async () => {
    academics();
    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    expect(screen.getByLabelText("Major 1")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    expect(screen.getByLabelText("Major 2")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Add a major" }));
    expect(screen.queryByRole("button", { name: "Add a major" })).toBeNull();
    expect(screen.getByText("Up to 3.")).toBeInTheDocument();
    expect(screen.getByLabelText("Major 3")).toHaveFocus();
  });

  it("after Remove, focuses the next row, else the previous one, else Add", async () => {
    academics({ majors: [MAJORS[0]!, MAJORS[1]!, MAJORS[2]!] });
    // The middle row: the next one moves up into its place.
    await userEvent.click(screen.getByRole("button", { name: `Remove ${MAJORS[1]}` }));
    expect(screen.getByLabelText("Major 2")).toHaveFocus();
    expect(screen.getByLabelText("Major 2")).toHaveTextContent(MAJORS[2]!);
    // The last row: the previous one.
    await userEvent.click(screen.getByRole("button", { name: `Remove ${MAJORS[2]}` }));
    expect(screen.getByLabelText("Major 1")).toHaveFocus();
    // The only row: the Add button.
    await userEvent.click(screen.getByRole("button", { name: `Remove ${MAJORS[0]}` }));
    expect(screen.getByText("No major chosen.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a major" })).toHaveFocus();
  });

  it("says when the network fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("offline"))),
    );
    academics({ majors: ["Major in Biology (B.S. Degree)"] });
    await choose(screen.getByLabelText("Graduation year"), "Class of 2030");
    await userEvent.click(screen.getByRole("button", { name: "Save academics" }));
    await waitFor(() => expect(alertWith("Could not reach MakeItSo")).toBeDefined());
  });
});

const CAREERS: CareerOption[] = [
  { slug: "software-engineering", name: "Software Engineering", cluster: "Technology" },
  { slug: "data-science", name: "Data Science & Analytics", cluster: "Technology" },
  { slug: "law", name: "Law", cluster: "Law & Government" },
];

describe("InterestsPicker", () => {
  it("groups the career paths and toggles them at once", async () => {
    stubFetch([200, { profile: { ...PROFILE, interests: ["law"] } }]);
    render(<InterestsPicker initial={[]} careers={CAREERS} />);
    expect(screen.getByRole("group", { name: "Technology" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Law & Government" })).toBeInTheDocument();
    const law = screen.getByRole("button", { name: "Law" });
    expect(law).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(law);
    expect(law).toHaveAttribute("aria-pressed", "true");
    await waitFor(() =>
      expect(screen.getByTestId("interests-status")).toHaveTextContent("1 of 3 chosen, saved."),
    );
    expect(calls).toEqual([{ url: "/api/profile", method: "PATCH", body: { interests: ["law"] } }]);
  });

  it("serialises quick taps: one request at a time, the last one with every choice", async () => {
    let release!: (answer: [number, unknown]) => void;
    const first = new Promise<[number, unknown]>((resolve) => {
      release = resolve;
    });
    stubFetch(first, [
      200,
      { profile: { ...PROFILE, interests: ["software-engineering", "law"] } },
    ]);
    render(<InterestsPicker initial={[]} careers={CAREERS} />);
    await userEvent.click(screen.getByRole("button", { name: "Software Engineering" }));
    await userEvent.click(screen.getByRole("button", { name: "Law" }));
    expect(screen.getByTestId("interests-status")).toHaveTextContent("Saving…");
    expect(calls).toHaveLength(1);
    await act(async () =>
      release([200, { profile: { ...PROFILE, interests: ["software-engineering"] } }]),
    );
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls.map((c) => c.body)).toEqual([
      { interests: ["software-engineering"] },
      { interests: ["software-engineering", "law"] },
    ]);
    await waitFor(() =>
      expect(screen.getByTestId("interests-status")).toHaveTextContent("2 of 3 chosen, saved."),
    );
  });

  it("puts the chips back and says so when a save fails", async () => {
    let release!: (answer: [number, unknown]) => void;
    stubFetch(
      new Promise<[number, unknown]>((resolve) => {
        release = resolve;
      }),
    );
    render(<InterestsPicker initial={["law"]} careers={CAREERS} />);
    const data = screen.getByRole("button", { name: "Data Science & Analytics" });
    await userEvent.click(data);
    // Optimistic: pressed before the server answers.
    expect(data).toHaveAttribute("aria-pressed", "true");
    await act(async () =>
      release([
        429,
        { error: { code: "rate_limited", message: "Too many changes. Wait a minute." } },
      ]),
    );
    await waitFor(() => expect(alertWith("Too many changes. Wait a minute.")).toBeDefined());
    expect(data).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Law" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("interests-status")).toHaveTextContent("1 of 3 chosen.");
  });
});

describe("GoalsPicker", () => {
  it("edits the goals onboarding asked for, saving each tap at once", async () => {
    stubFetch([200, { profile: { ...PROFILE, goals: ["research", "study-abroad"] } }]);
    render(<GoalsPicker initial={["research", "retired-goal"]} />);
    const group = screen.getByRole("group", { name: "Goals at Davidson" });
    // A real list inside the group (no role on the <ul>, so its items stay list items).
    expect(within(group).getByRole("list")).toBeVisible();
    expect(screen.getByRole("button", { name: "Do research with a professor" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Study abroad" }));
    await waitFor(() =>
      expect(screen.getByTestId("goals-status")).toHaveTextContent("2 of 8 chosen, saved."),
    );
    expect(calls).toEqual([
      { url: "/api/profile", method: "PATCH", body: { goals: ["research", "study-abroad"] } },
    ]);
  });
});

function consent(patch: Partial<Parameters<typeof AiConsentPanel>[0]> = {}) {
  return render(
    <AiConsentPanel
      aiConsentAt={null}
      adultAttestedAt={null}
      aiEnabled
      verifiedDavidson
      davidson
      mailAvailable
      timeZone={TZ}
      {...patch}
    />,
  );
}

describe("GoalsPicker: which AI features use the goals", () => {
  const hint = () =>
    screen.getByRole("group", { name: "Goals at Davidson" }).querySelector("p")!.textContent!;

  it("names the features the page passes, and says nothing when none reads the goals", () => {
    const all = render(<GoalsPicker initial={[]} />);
    expect(hint().replace(/\s+/g, " ")).toBe(
      "Optional. What you hope to do while you are here. With AI features on, career plans, summer picks and cold-email drafts use these too.",
    );
    all.unmount();
    // FEATURE_ALUMNI off.
    const some = render(<GoalsPicker initial={[]} usedBy="career plans and summer picks" />);
    expect(hint().replace(/\s+/g, " ")).toBe(
      "Optional. What you hope to do while you are here. With AI features on, career plans and summer picks use these too.",
    );
    some.unmount();
    render(<GoalsPicker initial={[]} usedBy={null} />);
    expect(hint().trim()).toBe("Optional. What you hope to do while you are here.");
  });
});

describe("AiConsentPanel", () => {
  it("states what is sent, to whom, and what never is", () => {
    consent();
    const notice = screen.getByRole("heading", {
      name: /What turning them on means/,
    }).parentElement!;
    expect(notice).toHaveTextContent("Claude, a model made by Anthropic");
    expect(notice).toHaveTextContent("course codes and public catalog information");
    // As the privacy notice lists them (/privacy#ai): the syllabus feature and its pasted text, and what a
    // cold-email draft sends about the person it is addressed to (server/ai/payloads.ts).
    expect(notice).toHaveTextContent(
      "summer picks, cold-email drafts and finding the deadlines in a pasted syllabus",
    );
    expect(notice).toHaveTextContent(
      "on Syllabi, the syllabus text you paste with its course code and term, sent once and not kept.",
    );
    expect(notice).toHaveTextContent(
      "for a cold-email draft, what the alumni directory lists about the person you are writing to: name, class year, majors, role, organization and the date that role was checked;",
    );
    expect(notice).toHaveTextContent(
      "never sends your name, your email address, your account id or any grades",
    );
    expect(
      within(notice).getByRole("link", { name: "More in the privacy notice" }),
    ).toHaveAttribute("href", "/privacy#ai");
    expect(screen.getByTestId("ai-consent-state")).toHaveTextContent("Off");
  });

  it("names only the AI features the switches leave: no cold-email drafts or alumni directory while it is off", () => {
    const noticeText = () =>
      screen
        .getByRole("heading", { name: /What turning them on means/ })
        .parentElement!.textContent!.replace(/\s+/g, " ");
    // FEATURE_ALUMNI off (as /privacy#ai says it for the same switches).
    const { unmount } = consent({ alumniEnabled: false });
    expect(noticeText()).toContain(
      "AI features (course summaries, plan suggestions, career plans, summer picks and finding the deadlines in a pasted syllabus) use",
    );
    expect(noticeText()).toContain(
      "class year and career interests, and for career plans and summer picks, the goals at Davidson you chose;",
    );
    expect(noticeText()).not.toMatch(/cold-email|alumni/i);
    expect(noticeText()).toContain("the goal or question you type into that feature;");
    unmount();
    // Careers off too: the career features are not named either, and nothing reads the goals.
    consent({ careersEnabled: false, alumniEnabled: false });
    expect(noticeText()).toContain(
      "AI features (course summaries, plan suggestions and finding the deadlines in a pasted syllabus) use",
    );
    expect(noticeText()).toContain("class year and career interests;");
    expect(noticeText()).not.toMatch(
      /cold-email|alumni|career plans|summer picks|goals at Davidson/i,
    );
  });

  it("needs the 18+ attestation before anything is sent", async () => {
    stubFetch();
    consent();
    // Outlined: consent is never the page's red call to action (Save academics is).
    expect(screen.getByRole("button", { name: "Turn on AI features" }).className).not.toMatch(
      /\bbg-primary-fill\b/,
    );
    await userEvent.click(screen.getByRole("button", { name: "Turn on AI features" }));
    expect(alertWith("Confirm that you are 18 or older to turn on AI features.")).toBeDefined();
    expect(screen.getByRole("checkbox", { name: "I am 18 or older" })).toHaveFocus();
    expect(calls).toEqual([]);
  });

  it("turns AI on with the attestation, and off again", async () => {
    stubFetch(
      profileAnswer({ aiConsentAt: NOW, adultAttestedAt: NOW }),
      profileAnswer({ aiConsentAt: null, adultAttestedAt: NOW }),
    );
    consent();
    await userEvent.click(screen.getByRole("checkbox", { name: "I am 18 or older" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn on AI features" }));
    expect(await screen.findByText("AI features are on.")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("ai-consent-state")).toHaveTextContent(
      "OnYou turned AI features on Sep 30, 2026.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Turn off AI features" }));
    expect(await screen.findByText("AI features are off.")).toBeInTheDocument();
    expect(screen.getByTestId("ai-consent-state")).toHaveTextContent("Off");
    // The attestation stays, so turning back on is one click.
    expect(screen.getByRole("checkbox", { name: "I am 18 or older" })).toBeChecked();
    expect(calls).toEqual([
      { url: "/api/profile/ai-consent", method: "PUT", body: { adultAttested: true } },
      { url: "/api/profile/ai-consent", method: "DELETE", body: undefined },
    ]);
  });

  it("says what else AI needs: a verified Davidson account, and the feature itself", () => {
    const { unmount } = consent({ verifiedDavidson: false, aiEnabled: false });
    expect(
      screen.getByText(/limited to verified @davidson.edu accounts/, { selector: "div" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Verify your email" })).toHaveAttribute(
      "href",
      "/verify?next=%2Fprofile",
    );
    expect(screen.getByText(/switched off for everyone right now/)).toBeInTheDocument();
    unmount();
    consent({ verifiedDavidson: false, davidson: false });
    expect(screen.queryByRole("link", { name: "Verify your email" })).toBeNull();
  });

  it("moves focus to the button that replaces the one pressed", async () => {
    stubFetch(
      profileAnswer({ aiConsentAt: NOW, adultAttestedAt: NOW }),
      profileAnswer({ aiConsentAt: null, adultAttestedAt: NOW }),
    );
    consent({ adultAttestedAt: NOW });
    const on = screen.getByRole("button", { name: "Turn on AI features" });
    on.focus();
    await userEvent.keyboard("{Enter}");
    const off = await screen.findByRole("button", { name: "Turn off AI features" });
    expect(off).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("button", { name: "Turn on AI features" })).toHaveFocus();
  });

  it("AI_ALLOW_UNVERIFIED on: an unverified Davidson student may consent, and is told only what still needs verifying", async () => {
    stubFetch(profileAnswer({ aiConsentAt: NOW, adultAttestedAt: NOW }));
    consent({
      verifiedDavidson: false,
      aiVerified: true,
      allowUnverifiedAi: true,
      aiOpenWithoutVerifying: true,
      mailAvailable: false,
    });
    const note = screen.getByText(
      /AI features work before your @davidson.edu address is verified/,
      {
        selector: "div",
      },
    );
    expect(note).toHaveTextContent(
      "Cold-email drafts and the alumni network still need a verified address.",
    );
    expect(note).toHaveTextContent("Email verification is not available yet.");
    expect(screen.queryByText(/limited to verified @davidson.edu accounts/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Verify your email" })).toBeNull();
    // Consent and the 18+ attestation work as for anyone.
    await userEvent.click(screen.getByRole("checkbox", { name: "I am 18 or older" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn on AI features" }));
    expect(await screen.findByRole("button", { name: "Turn off AI features" })).toBeVisible();
    expect(calls).toEqual([
      { url: "/api/profile/ai-consent", method: "PUT", body: { adultAttested: true } },
    ]);
  });

  it("AI_ALLOW_UNVERIFIED on with the alumni directory off: nothing is said to still need a verified address", () => {
    consent({
      verifiedDavidson: false,
      aiVerified: true,
      allowUnverifiedAi: true,
      aiOpenWithoutVerifying: true,
      mailAvailable: false,
      alumniEnabled: false,
    });
    const note = screen.getByText(
      /AI features work before your @davidson.edu address is verified\./,
      { selector: "div" },
    );
    expect(note).not.toHaveTextContent(/cold-email|alumni/i);
    expect(note).toHaveTextContent("Email verification is not available yet.");
  });

  it("AI_ALLOW_UNVERIFIED on but AI off or not set up: no promise that AI works, only the rule", () => {
    const unverified = {
      verifiedDavidson: false,
      aiVerified: true,
      allowUnverifiedAi: true,
      mailAvailable: false,
    };
    const rule =
      /^AI features are limited to @davidson.edu accounts, and the alumni network and cold-email drafts to verified ones\./;
    // AI_ENABLED off: the panel says so, and does not also say AI works before verifying.
    const { unmount } = consent({ ...unverified, aiEnabled: false, aiOpenWithoutVerifying: true });
    expect(screen.getByText(/switched off for everyone right now/)).toBeInTheDocument();
    expect(screen.queryByText(/AI features work before/)).toBeNull();
    expect(screen.getByText(rule, { selector: "div" })).toHaveTextContent(
      "Email verification is not available yet.",
    );
    unmount();
    // On, but no provider configured (aiOpenWithoutVerifying false): the rule, no promise.
    consent({ ...unverified, aiOpenWithoutVerifying: false });
    expect(screen.queryByText(/AI features work before/)).toBeNull();
    expect(screen.getByText(rule, { selector: "div" })).toBeInTheDocument();
    // Consent can still be given (it applies once AI works).
    expect(screen.getByRole("button", { name: "Turn on AI features" })).toBeVisible();
  });

  it("AI_ALLOW_UNVERIFIED on: a non-Davidson account is told AI needs an @davidson.edu address", () => {
    consent({
      verifiedDavidson: false,
      aiVerified: false,
      allowUnverifiedAi: true,
      davidson: false,
    });
    expect(
      screen.getByText(
        /^AI features are limited to @davidson.edu accounts, and the alumni network/,
        {
          selector: "div",
        },
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Verify your email" })).toBeNull();
  });

  it("offers no verify link while no mail provider can send the code", () => {
    consent({ verifiedDavidson: false, mailAvailable: false });
    expect(screen.queryByRole("link", { name: "Verify your email" })).toBeNull();
    expect(
      screen.getByText(/limited to verified @davidson.edu accounts/, { selector: "div" }),
    ).toHaveTextContent("Email verification is not available yet.");
  });

  it("shows the server's refusal", async () => {
    stubFetch(
      invalid([
        { path: "aiConsent", message: "Confirm that you are 18 or older to turn on AI features." },
      ]),
    );
    consent({ adultAttestedAt: NOW });
    await userEvent.click(screen.getByRole("button", { name: "Turn on AI features" }));
    await waitFor(() => expect(alertWith("Confirm that you are 18 or older")).toBeDefined());
    expect(screen.getByTestId("ai-consent-state")).toHaveTextContent("Off");
  });
});

describe("PasswordForm", () => {
  async function fill(current: string, next: string, confirm = next) {
    if (current) await userEvent.type(screen.getByLabelText("Current password"), current);
    if (next) await userEvent.type(screen.getByLabelText("New password"), next);
    if (confirm) await userEvent.type(screen.getByLabelText("Confirm new password"), confirm);
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
  }

  it("checks the new password on the client first", async () => {
    stubFetch();
    render(<PasswordForm email="casey@davidson.edu" />);
    await fill("", "short");
    expect(alertWith("Current password: Enter your current password.")).toBeDefined();
    expect(alertWith("New password: Use at least 10 characters")).toBeDefined();
    expect(screen.getByLabelText("Current password")).toHaveFocus();
    await userEvent.clear(screen.getByLabelText("New password"));
    await userEvent.clear(screen.getByLabelText("Confirm new password"));
    await fill("old password 1", "a brand new password", "a brand new passw0rd");
    expect(alertWith("Confirm new password: The two new passwords do not match.")).toBeDefined();
    expect(calls).toEqual([]);
  });

  it("shows the server's verdict on the current password", async () => {
    stubFetch(invalid([{ path: "currentPassword", message: "That password is not right." }]));
    render(<PasswordForm email="casey@davidson.edu" />);
    await fill("wrong password", "a brand new password");
    await waitFor(() =>
      expect(alertWith("Current password: That password is not right.")).toBeDefined(),
    );
    expect(screen.getByLabelText("Current password")).toHaveFocus();
    expect(nextAuth.signIn).not.toHaveBeenCalled();
  });

  it("changes it, signs this browser back in with the new one, and says so", async () => {
    stubFetch([204, null]);
    nextAuth.signIn.mockResolvedValue({ ok: true, error: null });
    render(<PasswordForm email="casey@davidson.edu" />);
    await fill("old password 1", "a brand new password");
    expect(calls).toEqual([
      {
        url: "/api/account/password",
        method: "POST",
        body: { currentPassword: "old password 1", newPassword: "a brand new password" },
      },
    ]);
    await waitFor(() =>
      expect(nextAuth.signIn).toHaveBeenCalledWith("credentials", {
        email: "casey@davidson.edu",
        password: "a brand new password",
        redirect: false,
      }),
    );
    const changed = await screen.findByText(/Password changed\. Every other device was signed out/);
    expect(changed).toHaveAttribute("role", "status");
    expect(changed.querySelector("svg[aria-hidden]")).not.toBeNull();
    expect(router.refresh).toHaveBeenCalled();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(nav.hardNavigate).not.toHaveBeenCalled();
  });

  it("sends the student to sign in when signing back in fails", async () => {
    stubFetch([204, null]);
    nextAuth.signIn.mockResolvedValue({ ok: false, error: "CredentialsSignin" });
    render(<PasswordForm email="casey@davidson.edu" />);
    await fill("old password 1", "a brand new password");
    await waitFor(() =>
      expect(nav.hardNavigate).toHaveBeenCalledWith("/login?callbackUrl=%2Fprofile"),
    );
  });
});

describe("SignOutEverywhere", () => {
  it("confirms in a dialog, revokes every session and goes to /login", async () => {
    stubFetch([204, null]);
    render(<SignOutEverywhere />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    const dialog = screen.getByRole("dialog", { name: "Sign out everywhere?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out everywhere" }),
    );
    expect(calls).toEqual([{ url: "/api/account/sessions", method: "DELETE", body: undefined }]);
    await waitFor(() => expect(nav.hardNavigate).toHaveBeenCalledWith("/login"));
  });

  it("keeps the open dialog in the URL", async () => {
    stubFetch();
    window.history.replaceState(null, "", "/profile#security");
    render(<SignOutEverywhere />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/profile?dialog=sign-out-everywhere#security",
    );
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/profile#security",
    );
    expect(calls).toEqual([]);
  });

  it("keeps the dialog open with the reason when it fails", async () => {
    stubFetch([503, { error: { code: "unavailable", message: "Try again in a moment." } }]);
    render(<SignOutEverywhere />);
    await userEvent.click(screen.getByRole("button", { name: "Sign out everywhere" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out everywhere" }),
    );
    await waitFor(() => expect(alertWith("Try again in a moment.")).toBeDefined());
    expect(nav.hardNavigate).not.toHaveBeenCalled();
  });
});

describe("DownloadData", () => {
  it("downloads the export as a JSON file named for its day", async () => {
    const exported = {
      exportedAt: NOW,
      profile: { email: "casey@davidson.edu" },
      data: { plans: [] },
    };
    stubFetch([200, exported]);
    const blobs: Blob[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(Object.create(URL), {
        createObjectURL: vi.fn((blob: Blob) => {
          blobs.push(blob);
          return "blob:mock";
        }),
        revokeObjectURL: vi.fn(),
      }),
    );
    const clicks: HTMLAnchorElement[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicks.push(this);
    });
    render(<DownloadData />);
    await userEvent.click(screen.getByRole("button", { name: "Download my data" }));
    expect(await screen.findByText("Your download has started.")).toHaveAttribute("role", "status");
    expect(calls).toEqual([{ url: "/api/me/export", method: "GET", body: undefined }]);
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.download).toBe("makeitso-data-2026-09-30.json");
    expect(clicks[0]!.href).toBe("blob:mock");
    expect(JSON.parse(await blobs[0]!.text())).toEqual(exported);
    expect(blobs[0]!.type).toBe("application/json");
    // The temporary link is gone again.
    expect(document.querySelector("a[download]")).toBeNull();
    click.mockRestore();
  });

  it("keeps focus on the button while the file is prepared", async () => {
    let release!: (answer: [number, unknown]) => void;
    stubFetch(
      new Promise<[number, unknown]>((resolve) => {
        release = resolve;
      }),
    );
    render(<DownloadData />);
    const button = screen.getByRole("button", { name: "Download my data" });
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Preparing…" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Preparing…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await userEvent.keyboard("{Enter}");
    expect(calls).toHaveLength(1);
    await act(async () =>
      release([429, { error: { code: "rate_limited", message: "5 times a day." } }]),
    );
    await waitFor(() => expect(alertWith("5 times a day")).toBeDefined());
    expect(screen.getByRole("button", { name: "Download my data" })).toHaveFocus();
  });

  it("points to Privacy for what the download leaves out", () => {
    render(<DownloadData />);
    expect(screen.getByRole("link", { name: "see Privacy" })).toHaveAttribute(
      "href",
      "/privacy#your-data",
    );
    expect(document.body.textContent).not.toMatch(/everything else MakeItSo stores/);
  });

  it("says why when the export is refused", async () => {
    stubFetch([
      429,
      { error: { code: "rate_limited", message: "You can download your data 5 times a day." } },
    ]);
    render(<DownloadData />);
    await userEvent.click(screen.getByRole("button", { name: "Download my data" }));
    await waitFor(() => expect(alertWith("5 times a day")).toBeDefined());
  });
});

describe("DeleteAccount", () => {
  async function open() {
    await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
    return screen.getByRole("dialog", { name: "Delete your account?" });
  }

  it("asks for the password in a dialog and focuses it on a mistake", async () => {
    stubFetch(invalid([{ path: "password", message: "That password is not right." }]));
    render(<DeleteAccount />);
    let dialog = await open();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));
    expect(alertWith("Password: Enter your password to confirm.")).toBeDefined();
    expect(within(dialog).getByLabelText("Password")).toHaveFocus();
    expect(calls).toEqual([]);

    await userEvent.type(within(dialog).getByLabelText("Password"), "not my password");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));
    await waitFor(() => expect(alertWith("Password: That password is not right.")).toBeDefined());
    expect(within(dialog).getByLabelText("Password")).toHaveFocus();
    expect(nav.hardNavigate).not.toHaveBeenCalled();

    // Cancel forgets what was typed.
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    dialog = await open();
    expect(within(dialog).getByLabelText("Password")).toHaveValue("");
  });

  it("promises no more than the account-data registry covers, and points to Privacy", async () => {
    render(<DeleteAccount />);
    expect(document.body).toHaveTextContent(
      "Deletes your account and everything tied to it that MakeItSo can find",
    );
    expect(document.body.textContent).not.toMatch(/saved AI results|Everything MakeItSo stores/);
    expect(screen.getByRole("link", { name: "see Privacy" })).toHaveAttribute(
      "href",
      "/privacy#your-data",
    );
    const dialog = await open();
    expect(dialog.textContent).not.toMatch(/Everything MakeItSo stores/);
    expect(within(dialog).getByRole("link", { name: "see Privacy" })).toHaveAttribute(
      "href",
      "/privacy#your-data",
    );
  });

  it("keeps the open dialog in the URL, and opens from it", async () => {
    stubFetch();
    window.history.replaceState(null, "", "/profile");
    const { unmount } = render(<DeleteAccount />);
    await open();
    expect(window.location.search).toBe("?dialog=delete-account");
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }),
    );
    expect(window.location.search).toBe("");
    unmount();

    // A reload (or a shared link) with the dialog in the URL shows it, and sends nothing by itself.
    window.history.replaceState(null, "", "/profile?dialog=delete-account");
    render(<DeleteAccount />);
    expect(await screen.findByRole("dialog", { name: "Delete your account?" })).toBeVisible();
    expect(calls).toEqual([]);
  });

  it("keeps focus on the confirm button while the deletion runs", async () => {
    let release!: (answer: [number, unknown]) => void;
    stubFetch(
      new Promise<[number, unknown]>((resolve) => {
        release = resolve;
      }),
    );
    render(<DeleteAccount />);
    const dialog = await open();
    await userEvent.type(within(dialog).getByLabelText("Password"), "my real password{Enter}");
    const confirm = within(dialog).getByRole("button", { name: "Deleting…" });
    expect(confirm).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    // Still open: the dialog cannot be closed mid-deletion.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => release([401, { error: { code: "unauthorized", message: "x" } }]));
    await waitFor(() => expect(confirm).not.toHaveAttribute("aria-disabled"));
    expect(calls).toHaveLength(1);
  });

  it("deletes the account and leaves for the home page", async () => {
    stubFetch([204, null]);
    render(<DeleteAccount />);
    const dialog = await open();
    await userEvent.type(within(dialog).getByLabelText("Password"), "my real password");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete my account" }));
    expect(calls).toEqual([
      { url: "/api/me", method: "DELETE", body: { password: "my real password" } },
    ]);
    await waitFor(() => expect(nav.hardNavigate).toHaveBeenCalledWith("/"));
  });
});
