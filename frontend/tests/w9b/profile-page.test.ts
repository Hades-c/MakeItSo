import type { Session } from "next-auth";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestDb, type TestDb } from "../helpers/db";
import { insertUser, sessionFor, stubAuthEnv } from "../w3/helpers";
import ProfilePage, { metadata } from "@/app/(hub)/profile/page";
import { loadProfilePage } from "@/app/(hub)/profile/_lib/load";
import { GOALS } from "@/lib/goals";
import { unlistedPrograms } from "@/lib/unlisted-programs";
import { CAREERS } from "@/server/content/careers";
import { getDb } from "@/server/db";
import { officialProgramNames } from "@/server/programs";
import { compareOfferingNames } from "@/server/programs/names";

/**
 * /profile against the real session, profile and programs code (in-memory MongoDB, fixtures mode): the loader's
 * data, and the page rendered to HTML with its client islands (server-side render, as Next.js does first).
 */

const auth = vi.hoisted(() => ({ session: null as Session | null }));
vi.mock("next-auth", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getServerSession: async () => auth.session,
}));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => undefined,
}));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

let testDb: TestDb;

beforeAll(async () => {
  testDb = await startTestDb();
  await getDb();
});

beforeEach(() => stubAuthEnv());

afterEach(async () => {
  auth.session = null;
  await testDb.clear();
});

afterAll(async () => {
  await testDb.stop();
});

async function signIn(raw: Record<string, unknown> = {}, email = "casey@davidson.edu") {
  const user = await insertUser({
    name: "Casey Wildcat",
    email,
    raw: { emailVerifiedAt: null, sessionVersion: 0, graduationYear: 2029, ...raw },
  });
  auth.session = await sessionFor(user);
  return user;
}

async function renderPage(): Promise<string> {
  return renderToStaticMarkup(createElement("div", null, await ProfilePage()));
}

describe("loadProfilePage", () => {
  it("reads the profile, the official names, the career taxonomy and the server's now", async () => {
    const user = await signIn({ majors: ["Major in Economics (A.B. Degree)"], interests: ["law"] });
    const data = await loadProfilePage(user.id);
    expect(data.profile).toMatchObject({
      id: user.id,
      name: "Casey Wildcat",
      email: "casey@davidson.edu",
      davidson: true,
      emailVerifiedAt: null,
      majors: ["Major in Economics (A.B. Degree)"],
      minors: [],
      graduationYear: 2029,
      firstTerm: null,
      standingOverride: null,
      interests: ["law"],
      aiConsentAt: null,
      adultAttestedAt: null,
    });
    expect(data.profile).not.toHaveProperty("standing");
    // The official names, then the programs without an Acalog offering (a CIS major, the MES minor).
    expect(data.majors).toEqual([
      ...(await officialProgramNames("major")),
      ...unlistedPrograms("major").map((program) => program.name),
    ]);
    // Minors and interdisciplinary minors in one list by subject (Data Science after Dance), then the unlisted.
    expect(data.minors).toEqual([
      ...[
        ...(await officialProgramNames("minor")),
        ...(await officialProgramNames("interdisciplinary-minor")),
      ].sort(compareOfferingNames),
      ...unlistedPrograms("minor").map((program) => program.name),
    ]);
    expect(data.minors.indexOf("Interdisciplinary Minor in Data Science")).toBe(
      data.minors.indexOf("Minor in Dance") + 1,
    );
    expect(data.careers).toEqual(
      CAREERS.map(({ slug, name, cluster }) => ({ slug, name, cluster })),
    );
    expect(data.flags).toEqual({ ai: true });
    expect(data.verifiedDavidson).toBe(false);
    expect(data.now).toBe("2026-09-30T16:00:00.000Z");
  });

  it("knows a verified Davidson account, and the AI flag", async () => {
    vi.stubEnv("AI_ENABLED", "false");
    const user = await signIn({ emailVerifiedAt: new Date("2026-09-29T15:00:00Z") });
    const data = await loadProfilePage(user.id);
    expect(data.verifiedDavidson).toBe(true);
    expect(data.flags.ai).toBe(false);
  });

  it("never counts a verified legacy non-Davidson address as verified Davidson", async () => {
    const user = await signIn(
      { emailVerifiedAt: new Date("2026-09-29T15:00:00Z") },
      "old@gmail.com",
    );
    const data = await loadProfilePage(user.id);
    expect(data.profile.davidson).toBe(false);
    expect(data.verifiedDavidson).toBe(false);
  });
});

describe("ProfilePage", () => {
  it("is titled Profile and sends signed-out visitors to /login, back here after", async () => {
    expect(metadata).toEqual({ title: "Profile" });
    await expect(ProfilePage()).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/login\?callbackUrl=%2Fprofile;/),
    });
  });

  it("renders every area for a new, unverified student", async () => {
    await signIn();
    const html = await renderPage();
    expect(html).toContain("<h1");
    for (const [id, title] of [
      ["account", "Account"],
      ["academics", "Academics"],
      ["interests", "Interests"],
      ["ai-features", "AI features"],
      ["security", "Security"],
      ["your-data", "Your data"],
    ]) {
      expect(html).toContain(`<section id="${id}" aria-labelledby="${id}-title"`);
      expect(html).toMatch(new RegExp(`<h2 id="${id}-title"[^>]*>${title}</h2>`));
      expect(html).toContain(`href="#${id}"`);
    }
    expect(html).toContain("casey@davidson.edu");
    expect(html).toContain("Not verified");
    expect(html).toContain('href="/verify?next=%2Fprofile"');
    expect(html).toContain('value="Casey Wildcat"');
    // Academics: the derived standing and the default first term.
    expect(html).toContain("Sophomore (from your graduation year)");
    expect(html).toContain("Not set: MakeItSo assumes Fall 2025.");
    expect(html).toContain("No major chosen.");
    // What the academics are used for, truthfully: the plan's terms and rule edition. No major or minor check.
    expect(html).toContain("Major and minor requirements are not checked.");
    expect(html).not.toContain("fill in requirements");
    // Interests: every career path and every goal is a chip.
    expect(html.match(/aria-pressed="(true|false)"/g)).toHaveLength(CAREERS.length + GOALS.length);
    expect(html).toContain("Goals at Davidson");
    // What the choices feed, truthfully: interests the AI plan suggestions, career plans, summer picks and cold
    // e-mails (server/ai/payloads.ts); goals only the last three.
    expect(html).toContain(
      "with AI features on, plan suggestions, career plans, summer picks and cold-email drafts start from these",
    );
    expect(html.replace(/\s+/g, " ")).toContain(
      "With AI features on, career plans, summer picks and cold-email drafts use these too.",
    );
    // AI: off, with the notice and the attestation.
    expect(html).toContain("AI features stay off until you turn them on.");
    expect(html).toContain("Anthropic");
    expect(html).toContain(
      "never sends your name, your email address, your account id or any grades",
    );
    expect(html).toContain("I am 18 or older");
    expect(html).toContain("Turn on AI features");
    expect(html).toContain(
      "The alumni network and AI features are limited to verified @davidson.edu accounts.",
    );
    // Security and data.
    expect(html).toContain("Change password");
    expect(html).toContain("Sign out everywhere");
    expect(html).toContain("Download my data");
    expect(html).toContain("Delete account");
  });

  it("offers no verify link while no mail provider can send a code", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    await signIn();
    const html = await renderPage();
    expect(html).toContain("Not verified");
    expect(html).not.toContain('href="/verify');
    expect(html).not.toContain("Verify your email");
    expect(html.match(/Email verification is not available yet\./g)).toHaveLength(2);
  });

  it("says what verifying still opens while AI_ALLOW_UNVERIFIED is on (no mail provider, as in production)", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    vi.stubEnv("AI_PROVIDER", "mock");
    await signIn();
    const html = await renderPage();
    expect(html).toContain("Not verified");
    expect(html).toContain(
      "A verified @davidson.edu address opens the alumni network and cold-email drafts.",
    );
    expect(html).toContain(
      "For now, AI features work before your @davidson.edu address is verified.",
    );
    expect(html).not.toContain("limited to verified @davidson.edu accounts");
    expect(html).not.toContain('href="/verify');
    expect(html).toContain("Turn on AI features");
  });

  it("with the alumni directory off, names no alumni network and no cold-email drafts (the demo switches)", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("FEATURE_ALUMNI", "false");
    await signIn();
    const html = (await renderPage()).replace(/\s+/g, " ");
    expect(html).not.toMatch(/cold-email|alumni/i);
    // What is left is still said: the career AI features, and that AI works before verifying.
    expect(html).toContain(
      "with AI features on, plan suggestions, career plans and summer picks start from these",
    );
    expect(html).toContain("With AI features on, career plans and summer picks use these too.");
    expect(html).toContain(
      "plan suggestions, career plans, summer picks and finding the deadlines in a pasted syllabus",
    );
    expect(html).toContain(
      "For now, AI features work before your @davidson.edu address is verified.",
    );
    expect(html).toContain("Not verified");

    // The switch off again (AI needs a verified address): verifying opens AI, and only AI.
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "false");
    vi.stubEnv("MAIL_PROVIDER", "mock");
    expect(await renderPage()).toContain("A verified @davidson.edu address opens AI features.");

    // Careers off as well: the career AI features are not named, and nothing is said to read the goals.
    vi.stubEnv("FEATURE_CAREERS", "false");
    const bare = (await renderPage()).replace(/\s+/g, " ");
    expect(bare).toContain("with AI features on, plan suggestions start from these");
    expect(bare).not.toMatch(/career plans|summer picks|use these too/);
  });

  it("promises no AI before verifying while AI is off or not set up, switch or not", async () => {
    vi.stubEnv("MAIL_PROVIDER", "none");
    vi.stubEnv("AI_ALLOW_UNVERIFIED", "true");
    const user = await signIn();
    // No provider configured (vitest sets no key).
    const unconfigured = await loadProfilePage(user.id);
    expect(unconfigured).toMatchObject({ allowUnverifiedAi: true, aiOpenWithoutVerifying: false });
    let html = await renderPage();
    expect(html).not.toContain("AI features work before");
    expect(html).toContain(
      "AI features are limited to @davidson.edu accounts, and the alumni network and cold-email drafts to verified ones.",
    );
    // AI_ENABLED off, provider configured.
    vi.stubEnv("AI_PROVIDER", "mock");
    vi.stubEnv("AI_ENABLED", "false");
    html = await renderPage();
    expect(html).toContain("switched off for everyone right now");
    expect(html).not.toContain("AI features work before");
    // Back on: the promise is true again.
    vi.stubEnv("AI_ENABLED", "true");
    expect((await loadProfilePage(user.id)).aiOpenWithoutVerifying).toBe(true);
    expect(await renderPage()).toContain("AI features work before");
  });

  it("promises no more deletion than the registry covers, and links to Privacy", async () => {
    await signIn();
    const html = await renderPage();
    expect(html).not.toContain("saved AI results");
    expect(html).toContain("everything tied to it that MakeItSo can find");
    expect(html.match(/href="\/privacy#your-data"/g)).toHaveLength(2);
  });

  it("shows what a verified student already chose", async () => {
    await signIn({
      emailVerifiedAt: new Date("2026-09-29T15:00:00Z"),
      majors: ["Major in Computer Science (B.S. Degree)"],
      minors: ["Minor in Economics"],
      firstTerm: "202501",
      standingOverride: "junior",
      interests: ["software-engineering", "data-science"],
      adultAttestedAt: new Date("2026-09-29T15:00:00Z"),
      aiConsentAt: new Date("2026-09-29T15:00:00Z"),
    });
    const html = await renderPage();
    expect(html).toContain("Verified");
    expect(html).toContain("on Sep 29, 2026");
    expect(html).not.toContain("Not verified");
    expect(html).toContain("Major in Computer Science (B.S. Degree)");
    expect(html).toContain("Minor in Economics");
    expect(html).toContain("Fall 2025");
    expect(html).toContain("Junior (set by you)");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toContain("You turned AI features on Sep 29, 2026.");
    expect(html).toContain("Turn off AI features");
    expect(html).not.toContain("limited to verified @davidson.edu accounts");
  });
});
