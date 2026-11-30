import "server-only";
import type { Office, Program, ProgramSource } from "@/lib/types/content";
import { programSourceForOffice } from "@/lib/types/content";
import { latestVerifiedAt } from "@/server/content/define";
import { getOffice, OFFICES, PROGRAMS } from "@/server/content/offices";

/**
 * /sources, part 2: what MakeItSo says about each Davidson office (server/content/offices.ts), grouped by the
 * office that runs each program, so a member of staff can read, print and correct their own office's listing.
 * Nothing is rewritten here: the pages show the stored records word for word, each with the pages it was checked
 * against (`sources`) and the day it was checked (`verifiedAt`).
 */
export interface OfficeListing {
  office: Office;
  /** The office's programs, in the office's own order (Office.programSlugs), then any others filed under it. */
  programs: Program[];
  /** The source every entry of this office carries (lib/types/content.ts programSourceForOffice). */
  source: ProgramSource;
  /** The latest day any entry of the listing was checked ("YYYY-MM-DD"). */
  checkedAt: string;
}

function listingFor(office: Office): OfficeListing {
  const filed = PROGRAMS.filter((program) => program.officeSlug === office.slug);
  const order = new Map(office.programSlugs.map((slug, index) => [slug, index]));
  const programs = [...filed].sort(
    (a, b) => (order.get(a.slug) ?? order.size) - (order.get(b.slug) ?? order.size),
  );
  return {
    office,
    programs,
    source: programSourceForOffice(office.slug),
    checkedAt: latestVerifiedAt([office, ...programs]),
  };
}

/** Every office's listing, in the content's order. */
export function officeListings(): OfficeListing[] {
  return OFFICES.map(listingFor);
}

export function officeListing(slug: string): OfficeListing | undefined {
  const office = getOffice(slug);
  return office ? listingFor(office) : undefined;
}

/** "www.davidson.edu/offices-and-services/registrar": a page address as the listing prints it, without "https://". */
export function addressWords(url: string): string {
  return url.replace(/^https:\/\//, "").replace(/\/$/, "");
}
