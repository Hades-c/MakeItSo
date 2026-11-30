import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import {
  parsePrepAudience,
  PREP_AUDIENCE_LABELS,
  PREP_AUDIENCES,
  PREP_LINK_LABEL,
  prepHref,
} from "@/lib/prep";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { requireUser } from "@/server/auth/session";
import { PrintButton } from "../_components/print-button";
import type { SearchParamsRecord } from "../_lib/tabs";
import { PrepSheetView } from "./_components/prep-sheet";
import { loadPrepSheet } from "./_lib/load";

export const metadata: Metadata = { title: PREP_LINK_LABEL };

/**
 * /plan/prep ("Prepare for an appointment"): the appointment prep sheet, a printable one-page summary a student
 * brings to a meeting, in two versions chosen in the URL (lib/prep.ts): "For your advisor" (the default) and "For
 * the Matthews Center" (?for=career), which adds the summer plans and ends with the appointment link the Matthews
 * Center publishes. Reached from a quiet link on My plan and on each career page.
 *
 * A route of its own, rendered on the server from the signed-in student's own data (./_lib/load.ts): it shares
 * nothing with /plan's client islands, so it adds no JavaScript to /plan. Its only script is the Print button.
 * Nothing is stored, no AI is involved and nothing is sent anywhere: the page reads, the student prints.
 *
 * On paper only the sheet is printed (./_components/prep.css and the WebTree print view's print.css); the page
 * title, the version switch and the buttons stay on the screen.
 */
export default async function PrepPage({
  searchParams,
}: { searchParams?: Promise<SearchParamsRecord> } = {}) {
  const user = await requireUser();
  const audience = parsePrepAudience(((await searchParams) ?? {}).for);
  const loaded = await loadPrepSheet(user.id, audience);

  return (
    <>
      <PageHeader
        title={PREP_LINK_LABEL}
        subtitle="One page to print or show on your phone, made from what you have typed into MakeItSo. Nothing is saved or sent anywhere."
      />
      <div
        data-print-hide
        className="mx-auto mb-4 flex w-full max-w-3xl flex-wrap items-center justify-between gap-2.5"
      >
        <ul aria-label="Version of the sheet" className="flex flex-wrap gap-1">
          {PREP_AUDIENCES.map((option) => {
            const current = option === audience;
            return (
              <li key={option}>
                <Link
                  href={prepHref(option)}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full px-3.5 text-sm transition-colors",
                    current
                      ? "bg-primary-wash font-semibold text-primary"
                      : "font-medium text-fg-2 hover:bg-surface-2 hover:text-fg",
                  )}
                >
                  {PREP_AUDIENCE_LABELS[option]}
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2.5">
          {loaded.ok ? <PrintButton /> : null}
          <Link href={routes.plan()} className={buttonVariants({ variant: "secondary" })}>
            <ArrowLeft aria-hidden />
            Back to My plan
          </Link>
        </div>
      </div>
      {loaded.ok ? (
        <PrepSheetView sheet={loaded.data} />
      ) : (
        <ErrorState title="Your prep sheet could not load" description={loaded.message} />
      )}
    </>
  );
}
