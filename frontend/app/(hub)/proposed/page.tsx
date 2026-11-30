import type { Metadata } from "next";
import { PrintButton } from "@/app/(hub)/plan/_components/print-button";
import { PageHeader } from "@/components/ui/page-header";
import { isMailAvailable } from "@/server/auth/mailer";
import { requireUser } from "@/server/auth/session";
import { ROADMAP } from "@/server/content/roadmap";
import { featureMetadata, loadFlags, requireFeature } from "@/server/features";
import { ROADMAP_TITLE, RoadmapNotice } from "./_components/roadmap-notice";
import { liveLine, RoadmapRow } from "./_components/roadmap-row";
import "./print.css";

/**
 * /proposed, "What Davidson's support would add": the one page where the product itself draws the line between what is live
 * and what is only proposed, for the owners to walk college staff through and to leave behind on paper.
 *
 * - Behind FEATURE_ROADMAP (server/features.ts roadmapEnabled; default OFF, 404 while off): featureMetadata() is
 *   the generateMetadata and requireFeature() the page's first line. Signed-in only. Not a nav section, not in ⌘K
 *   or site search; Profile links to it while it is on.
 * - Words only (server/content/roadmap.ts: six rows, each sourced and dated). No sample data, no picture of a
 *   screen that does not exist, no vendor or college logo, no sign-in button for a sign-in that is not there.
 * - The notice comes first and cannot be dismissed. Every proposed line starts "Proposed" and is followed by "Not
 *   connected. Not built.", except the Moodle row, whose import exists: it says "Built. T&I has not reviewed or
 *   approved it." An office is named as the one to ask, never as having agreed. Nothing here may say or imply
 *   that Davidson College runs, reviewed or endorses MakeItSo; the page's own name is a conditional for that
 *   reason (ROADMAP_TITLE).
 * - "Live today" links to the real feature, and only while that feature is switched on: with its flag off the row
 *   says so instead (liveLine, ./_components/roadmap-row.tsx), so the page stays true whatever the owners switch
 *   off before presenting it. The Alumni row also follows the alumni directory's switch (off, it names the "Find
 *   Davidson alumni" card career pages then show), whether a verification email can be sent (without one, nobody
 *   can open the directory, and the row says so) and the alumni directory concept's switch (on, it says that a
 *   page of fictional profiles exists). Two rows add "Also live today": the appointment prep sheet (/plan/prep),
 *   the Matthews Center's version on its row and the advisor's on the requirements row.
 * - Prints on one or two pages (./print.css): the shell is left out, the notice and all six rows stay.
 */
export async function generateMetadata(): Promise<Metadata> {
  return featureMetadata("roadmap", { title: ROADMAP_TITLE });
}

export default async function RoadmapPage() {
  await requireFeature("roadmap");
  // Its own sign-in check: the hub layout renders in parallel with the page, so a page relying on the layout
  // alone streams its content into the signed-out visitor's redirect.
  await requireUser();
  const state = { flags: loadFlags(), mailAvailable: isMailAvailable() };
  return (
    <div data-roadmap className="max-w-5xl">
      <PageHeader
        title={ROADMAP_TITLE}
        subtitle="What MakeItSo does now, what it could do with the college’s help, and the smallest thing to ask of each office."
        actions={
          <div className="print:hidden">
            <PrintButton />
          </div>
        }
      />
      <RoadmapNotice className="mb-5" />
      <div className="flex flex-col gap-4">
        {ROADMAP.map((row) => (
          <RoadmapRow key={row.slug} row={row} live={liveLine(row.live, state)} />
        ))}
      </div>
    </div>
  );
}
