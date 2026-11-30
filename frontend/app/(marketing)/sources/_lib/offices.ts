import "server-only";
import { officeForUrl, resolveResources } from "@/app/(hub)/careers/_lib/resources";
import type { Career, Office, Program, ProgramSource } from "@/lib/types/content";
import { programSourceForOffice } from "@/lib/types/content";
import { CAREERS } from "@/server/content/careers";
import { latestVerifiedAt } from "@/server/content/define";
import { getOffice, OFFICES, PROGRAMS } from "@/server/content/offices";

/**
 * /sources, part 2: what MakeItSo says about each Davidson office (server/content/offices.ts), grouped by the
 * office that runs each program, so a member of staff can read, print and correct their own office's listing.
 * Nothing is rewritten here: the pages show the stored records word for word, each with the pages it was checked
 * against (`sources`) and the day it was checked (`verifiedAt`).
 *
 * The stored records are not everything a student reads about an office. Career pages add sentences of
 * MakeItSo's own, shown beside the office's name ("via Matthews Center"): the one-line description of an office
 * program in a career's "Summers" card (server/content/career-activities.ts `program(slug, description)`), and the
 * description of a career's "At Davidson" resource that is one of the office's programs or a page on the office's
 * site (server/content/careers.ts `davidsonResources`, resolved by the career pages' own resolveResources).
 * `careerSentences` collects every one of them for an office, with the career pages each appears on, so the
 * office's page can show them too: a listing that left them out could not say it is everything.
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

/** A sentence of MakeItSo's own that career pages show beside this office's name. */
export interface CareerSentence {
  /** The career page's card it is in, by the card's title. */
  card: "At Davidson" | "Summers";
  /** The entry's name as the card shows it: the program's own name in Summers, the resource's name in At Davidson. */
  name: string;
  /** The page the entry links to. */
  url: string;
  /** MakeItSo's sentence, as stored. */
  description: string;
  /** The office program the entry is, when it is one (its entry on this page has the same slug as its id). */
  programSlug: string | null;
  /** The career paths whose page shows it, in the content's order. */
  careers: { slug: string; name: string }[];
}

/**
 * Every sentence career pages show about `office`: resolved exactly as the career page resolves them (the same
 * resolveResources and the same program records), so this list and the pages cannot disagree. One entry per
 * distinct card, name, link and sentence, with every career path that shows it. Sorted by card, then name.
 */
export function careerSentences(
  office: Office,
  careers: readonly Career[] = CAREERS,
  offices: readonly Office[] = OFFICES,
  programs: readonly Program[] = PROGRAMS,
): CareerSentence[] {
  const bySlug = new Map(programs.map((program) => [program.slug, program]));
  const found = new Map<string, CareerSentence>();
  const add = (career: Career, sentence: Omit<CareerSentence, "careers">) => {
    if (!sentence.description.trim()) return;
    const key = [sentence.card, sentence.name, sentence.url, sentence.description].join("\u0000");
    const known = found.get(key) ?? { ...sentence, careers: [] };
    if (!known.careers.some((entry) => entry.slug === career.slug)) {
      known.careers.push({ slug: career.slug, name: career.name });
    }
    found.set(key, known);
  };

  for (const career of careers) {
    const resources = resolveResources(career.davidsonResources, offices, programs);
    for (const resource of resources) {
      // The office a resource is attributed to: its program's office, else the office whose site its page is on.
      const program = resource.program ? bySlug.get(resource.program.slug) : undefined;
      const officeSlug = program
        ? program.officeSlug
        : resource.source
          ? officeForUrl(resource.url, offices)?.slug
          : undefined;
      if (officeSlug !== office.slug) continue;
      add(career, {
        card: "At Davidson",
        name: resource.name,
        url: resource.url,
        description: resource.description,
        programSlug: program?.slug ?? null,
      });
    }
    for (const entry of career.summer ?? []) {
      if (entry.kind !== "program") continue;
      const program = bySlug.get(entry.program);
      if (!program || program.officeSlug !== office.slug) continue;
      add(career, {
        card: "Summers",
        name: program.name,
        url: program.url,
        description: entry.description,
        programSlug: program.slug,
      });
    }
  }
  return [...found.values()].sort(
    (a, b) =>
      a.card.localeCompare(b.card) ||
      a.name.localeCompare(b.name) ||
      a.description.localeCompare(b.description),
  );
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
