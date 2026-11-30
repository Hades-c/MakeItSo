import { describe, expect, it } from "vitest";
import { OWNER_STATEMENTS, OwnerStatementSchema } from "@/server/content/owner-statements";

/**
 * The owners' own statements for /staff (server/content/owner-statements.ts). Nobody but the owners writes one,
 * so the list ships empty: the first assertion is edited by the owner who adds the first statement.
 */
describe("owner statements", () => {
  it("is empty until the owners decide what to promise", () => {
    expect(OWNER_STATEMENTS).toEqual([]);
  });

  it("accepts a dated statement in plain paragraphs and nothing else", () => {
    const statement = {
      slug: "who-answers",
      title: "Who answers for MakeItSo",
      body: ["A paragraph the owners wrote."],
      decidedOn: "2026-12-01",
    };
    expect(OwnerStatementSchema.safeParse(statement).success).toBe(true);
    expect(OwnerStatementSchema.safeParse({ ...statement, body: [] }).success).toBe(false);
    expect(OwnerStatementSchema.safeParse({ ...statement, decidedOn: "soon" }).success).toBe(false);
    expect(OwnerStatementSchema.safeParse({ ...statement, endorsedBy: "x" }).success).toBe(false);
    expect(OwnerStatementSchema.safeParse({ ...statement, slug: "Not A Slug" }).success).toBe(
      false,
    );
  });
});
