import "server-only";
import * as z from "zod";
import { IsoDateSchema, SlugSchema } from "@/lib/types/common";
import { defineContent } from "@/server/content/define";

/**
 * What the students who run MakeItSo have decided and want to say in their own name on /staff: who answers for
 * the project, who keeps which content current, what happens to accounts and data if the project stops.
 *
 * EMPTY UNTIL THE OWNERS DECIDE. These are promises, and only the owners can make them: nobody else writes a
 * statement here, and nothing is inferred from notes, plans or drafts. While the list is empty /staff renders no
 * such section at all and says nothing about the project's future.
 *
 * To publish one, add a record:
 *   slug       its anchor on the page ("if-the-project-stops")
 *   title      the heading, in plain words
 *   body       one string per paragraph: what is promised, by whom, and by which date
 *   decidedOn  the day the owners decided it ("YYYY-MM-DD"), shown with the statement
 * A statement must not say or imply that Davidson College, or any of its offices, runs, endorses, will inherit or
 * has agreed to anything, unless the owners hold that agreement in writing.
 */
export const OwnerStatementSchema = z
  .object({
    slug: SlugSchema,
    title: z.string().trim().min(1).max(80),
    body: z.array(z.string().trim().min(1)).min(1),
    decidedOn: IsoDateSchema,
  })
  .strict();
export type OwnerStatement = z.infer<typeof OwnerStatementSchema>;

const OWNER_STATEMENT_RECORDS: z.input<typeof OwnerStatementSchema>[] = [];

export const OWNER_STATEMENTS: readonly OwnerStatement[] = defineContent(
  "owner-statements",
  OwnerStatementSchema,
  OWNER_STATEMENT_RECORDS,
  (statement) => statement.slug,
);
