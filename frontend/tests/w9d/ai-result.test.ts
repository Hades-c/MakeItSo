import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  aiErrorCopy,
  aiFailureCopy,
  REGENERATION_HINT,
  type AiStepLinks,
} from "@/app/(hub)/careers/[slug]/_components/ai-result";
import { ApiClientError } from "@/lib/api/client";
import {
  AI_FAILURE_KINDS,
  AI_FAILURE_MESSAGES,
  aiFailure,
  type AiFailureKind,
} from "@/lib/types/ai";

/** Every AiResult failure kind's words and next step on the career page (W9a-ai). */

const LINKS: AiStepLinks = {
  verify: "/verify?reason=davidson&next=%2Fcareers%2Fsoftware-engineering",
  consent: "/profile#ai-features",
  signIn: "/login?callbackUrl=%2Fcareers%2Fsoftware-engineering",
};

const EXPECTED: Record<AiFailureKind, { tone: "info" | "error"; next: string }> = {
  refused: { tone: "error", next: "none" },
  truncated: { tone: "error", next: "retry" },
  invalid: { tone: "error", next: "retry" },
  quota: { tone: "info", next: "none" },
  budget: { tone: "info", next: "none" },
  timeout: { tone: "error", next: "retry" },
  unavailable: { tone: "error", next: "retry" },
  not_configured: { tone: "info", next: "none" },
  disabled: { tone: "info", next: "none" },
  consent_required: { tone: "info", next: "link:/profile#ai-features" },
  unverified: { tone: "info", next: `link:${LINKS.verify}` },
};

function nextOf(copy: ReturnType<typeof aiFailureCopy>): string {
  return copy.next.kind === "link" ? `link:${copy.next.href}` : copy.next.kind;
}

describe("aiFailureCopy", () => {
  it.each(AI_FAILURE_KINDS)("%s: a title, the default message and the right next step", (kind) => {
    const copy = aiFailureCopy(aiFailure(kind), LINKS);
    expect(copy.title.length).toBeGreaterThan(5);
    expect(copy.message).toBe(AI_FAILURE_MESSAGES[kind]);
    expect(copy.tone).toBe(EXPECTED[kind].tone);
    expect(nextOf(copy)).toBe(EXPECTED[kind].next);
  });

  it("keeps the server's own message when it sends one", () => {
    const copy = aiFailureCopy(
      { kind: "invalid", message: "MakeItSo found no upcoming catalog courses for this path." },
      LINKS,
    );
    expect(copy.message).toBe("MakeItSo found no upcoming catalog courses for this path.");
    expect(aiFailureCopy({ kind: "quota", message: "  " }, LINKS).message).toBe(
      AI_FAILURE_MESSAGES.quota,
    );
  });

  it("offers no verify link when verifying would not help (legacy address, or no mail provider)", () => {
    const copy = aiFailureCopy(aiFailure("unverified"), { ...LINKS, verify: null });
    expect(copy.next).toEqual({ kind: "none" });
  });

  it("never offers a retry for a refusal", () => {
    expect(aiFailureCopy(aiFailure("refused"), LINKS).next.kind).toBe("none");
  });
});

describe("aiErrorCopy (errors outside the AiResult wire format)", () => {
  it("401: sign in again, back to this page", () => {
    const copy = aiErrorCopy(new ApiClientError(401, "unauthorized", "Sign in"), LINKS);
    expect(copy.next).toEqual({ kind: "link", href: LINKS.signIn, label: "Sign in" });
  });

  it("429 route limit and network failures: retry", () => {
    expect(aiErrorCopy(new ApiClientError(429, "rate_limited", "Slow"), LINKS).next.kind).toBe(
      "retry",
    );
    const network = aiErrorCopy(new ApiClientError(0, "network", "Could not reach"), LINKS);
    expect(network).toMatchObject({ title: "Could not reach MakeItSo", next: { kind: "retry" } });
  });

  it("404 (an alumnus no longer contactable): the server's words, no retry", () => {
    const copy = aiErrorCopy(
      new ApiClientError(404, "not_found", "That alumnus is not available for a cold e-mail."),
      LINKS,
    );
    expect(copy).toMatchObject({
      message: "That alumnus is not available for a cold e-mail.",
      next: { kind: "none" },
    });
  });

  it.each([
    [400, "validation_failed"],
    [403, "forbidden"],
  ] as const)("%s (%s): no retry that would fail the same way, reload the page", (status, code) => {
    const copy = aiErrorCopy(new ApiClientError(status, code, "Bad request"), LINKS);
    expect(copy).toMatchObject({ tone: "error", next: { kind: "none" } });
    expect(copy.message).toMatch(/Reload the page/);
  });

  it("anything else: a generic failure with retry", () => {
    expect(aiErrorCopy(new Error("boom"), LINKS)).toMatchObject({
      tone: "error",
      title: "Something went wrong",
      next: { kind: "retry" },
    });
    expect(aiErrorCopy(new ApiClientError(500, "internal", "x"), LINKS).next.kind).toBe("retry");
  });
});

describe("REGENERATION_HINT", () => {
  it("says the 3 daily regenerations are shared by plans, emails and summer picks (server/ai/usage.ts)", () => {
    expect(REGENERATION_HINT).toMatch(/3/);
    expect(REGENERATION_HINT).toMatch(/plan/);
    expect(REGENERATION_HINT).toMatch(/email/);
    expect(REGENERATION_HINT).toMatch(/summer/);
    // One name for the action whatever the panel's button says ("Draft a new plan", "Pick again").
    expect(REGENERATION_HINT).not.toMatch(/draft/i);
  });
});

describe("ai-result.tsx", () => {
  // The panels that render it are client islands, and lib/types/ai builds zod schemas: one value imported from it
  // put all of zod (32 KB gzipped) in the career page's first-load JavaScript (docs/CONTRACTS.md, lib/api/*.ts).
  it("takes only types from lib/types/ai; its constants come from the zod-free lib/types/ai-constants", () => {
    const source = readFileSync(
      path.join(process.cwd(), "app/(hub)/careers/[slug]/_components/ai-result.tsx"),
      "utf8",
    );
    const fromSchemas = source
      .split("\n")
      .filter((line) => line.startsWith("import ") && line.endsWith('from "@/lib/types/ai";'));
    expect(fromSchemas).toEqual(['import type { AiFailure } from "@/lib/types/ai";']);
    expect(source).toContain(
      'import { AI_FAILURE_MESSAGES, type AiFailureKind } from "@/lib/types/ai-constants";',
    );
  });
});
