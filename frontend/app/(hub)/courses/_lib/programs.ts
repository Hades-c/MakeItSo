import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { ProgramOfferingKind } from "@/lib/types/catalog";
import { normalizeCourseCode } from "@/lib/course-code";
import { MissingFixtureError } from "@/server/http/fixtures";
import { programPublicUrl } from "@/server/programs/catalog-info";
import { catalogRowsForRequest, type CatalogRow } from "@/server/programs/service";

/**
 * A course page's "Majors and minors" line (PLAN §3 /courses/[term]/[code]): the official Acalog offerings whose
 * requirement text MENTIONS the course (W1b stores each offering's `courseCodes`, server/programs/codes.ts). It is
 * a list of mentions, never of what counts: the requirement text also names prerequisites and the courses a
 * program excepts ("POL courses numbered 200, 300, or 400 (Except POL 385 and POL 389.)" gives POL 385), and
 * telling those apart needs a reader, not a pattern (tests/programs/mentions.test.ts keeps the recorded cases).
 * So the page says "Mentioned in the catalog's requirements for" and links each program's own catalog page.
 * Read from the stored program pages only (catalogRows: the database, never the network), so a course page never
 * fans out to 50 Acalog requests; the line says how many program pages it is based on while the weekly sync has
 * not read them all. contractRequest: a `programsForCourse(codes)` in server/programs (and a `url` on
 * AcademicProgramSummary).
 */

export interface CourseProgramMatch {
  /** Official offering name ("Major in Computer Science (B.S. Degree)"). */
  name: string;
  kind: ProgramOfferingKind;
  /** Public catalog page of the program. */
  url: string;
}

export interface CoursePrograms {
  matches: CourseProgramMatch[];
  /** Program pages whose offerings have been read (detailFetchedAt set). */
  pagesRead: number;
  /** Program pages the catalog lists. */
  pagesTotal: number;
}

type Row = Pick<CatalogRow, "legacyId" | "doc">;

/** Pure: the offerings of the read program pages that list any of `codes`. */
export function programsForCodes(rows: readonly Row[], codes: readonly string[]): CoursePrograms {
  const wanted = new Set(codes.map(normalizeCourseCode));
  const matches: CourseProgramMatch[] = [];
  const seen = new Set<string>();
  let pagesRead = 0;
  for (const row of rows) {
    const doc = row.doc;
    if (!doc?.detailFetchedAt) continue;
    pagesRead += 1;
    for (const offering of doc.offerings ?? []) {
      const listed = (offering.courseCodes ?? []).some((code) =>
        wanted.has(normalizeCourseCode(code)),
      );
      if (!listed || seen.has(offering.name)) continue;
      seen.add(offering.name);
      matches.push({
        name: offering.name,
        kind: offering.kind as ProgramOfferingKind,
        url: programPublicUrl(row.legacyId),
      });
    }
  }
  matches.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
  return { matches, pagesRead, pagesTotal: rows.length };
}

/** The programs whose requirement text mentions a course; null when the program store cannot be read. */
export async function loadCoursePrograms(codes: readonly string[]): Promise<CoursePrograms | null> {
  try {
    return programsForCodes(await catalogRowsForRequest(), codes);
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof MissingFixtureError) throw error;
    console.error("[courses] could not read the programs:", error);
    return null;
  }
}
