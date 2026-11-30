import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { PREP_LINK_LABEL, prepHref } from "@/lib/prep";
import { routes } from "@/lib/routes";
import { now } from "@/server/clock";
import { davidsonDay } from "@/server/content/define";
import { HANDSHAKE } from "@/server/content/links";
import { OFFICES, PROGRAMS } from "@/server/content/offices";
import { getCareer } from "@/server/content/careers";
import { requireUser } from "@/server/auth/session";
import { featureMetadata, requireFeature } from "@/server/features";
import { careersHref } from "../_lib/filters";
import { formatContentDate } from "../_lib/format";
import { resolveResources } from "../_lib/resources";
import { resolveSummers } from "../_lib/activities";
import { OnCampusCard, SummersCard } from "../_components/career-activities";
import { CareerAlumni } from "../_components/career-alumni";
import { CareerAlumniPreview } from "../_components/career-alumni-preview";
import { CareerCourses } from "../_components/career-courses";
import { CareerAiPanels } from "./_components/ai-panels";
import { CareerAiSummers } from "./_components/ai-summers-panel";
import { CareerPrograms } from "../_components/career-programs";
import {
  DavidsonResourcesCard,
  ExternalResourcesCard,
  HandshakeCard,
  PayCard,
  WhatYouDoCard,
} from "../_components/career-sections";

type Params = Promise<{ slug: string }>;

/**
 * /careers/[slug] (PLAN §3): one of the 24 career paths; any other slug is a 404 (notFound(), inside the shell).
 *
 *   overview + what you do · pay (BLS: median, period, projected growth, source) · the real Davidson courses with
 *   live availability per term and Add to plan · related departments and official Acalog programs · Davidson
 *   resources and office programs (amounts and deadlines as published, tagged) · Handshake (base URL + search words)
 *   · summers (office programs by slug, outside programs) and student organizations on campus (WildcatSync), each
 *   card left out when the path has none · the AI summer picks (signed-in students, AI on) · verified alumni
 *   (verified @davidson.edu + FEATURE_ALUMNI only) · the alumni directory concept link (sample profiles,
 *   FEATURE_ALUMNI_PREVIEW) · outside resources. The header links the appointment prep sheet for the Matthews
 *   Center ("Prepare for an appointment", /plan/prep?for=career).
 *
 * The page itself only resolves the career (so an unknown slug answers 404 before anything streams); the parts that
 * read the catalog, the programs, the plan or the session render in their own Suspense boundaries. Behind
 * FEATURE_CAREERS: generateMetadata and the page both go through the gate first. No loading.tsx on purpose (it
 * would start streaming before notFound() could answer 404).
 */
export async function generateMetadata(props?: { params: Params }): Promise<Metadata> {
  if (!props) return featureMetadata("careers", { title: "Career path" });
  await requireFeature("careers");
  const career = getCareer((await props.params).slug);
  if (!career) notFound();
  return { title: career.name, description: career.summary };
}

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p role="status" className="sr-only">
        Loading…
      </p>
      <Skeleton className="h-full min-h-40 rounded-xl" />
    </div>
  );
}

/** Breadcrumb links: 44px tall below 720px (PLAN §7 tap targets), compact from there. */
const CRUMB = "inline-flex min-h-11 items-center rounded-sm font-semibold link md:min-h-0";
const GRID = "grid items-start gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]";
const STACK = "flex min-w-0 flex-col gap-5";

export default async function CareerPage({ params }: { params: Params }) {
  await requireFeature("careers");
  // Its own sign-in check: the hub layout renders in parallel with the page, so a page relying on the layout
  // alone streams its content into the signed-out visitor's redirect.
  await requireUser();
  const { slug } = await params;
  const career = getCareer(slug);
  if (!career) notFound();

  // The Davidson day of this request: a program whose pinned deadline days are all behind it reads "Passed".
  const today = davidsonDay(now());
  const resources = resolveResources(career.davidsonResources, OFFICES, PROGRAMS, today);
  const summers = resolveSummers(career.summer, PROGRAMS, OFFICES, today);
  const onCampus = career.onCampus ?? [];

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-1 md:mb-2">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-fg-3">
          <li>
            <Link href={routes.careers()} className={CRUMB}>
              Careers
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={careersHref({ cluster: career.cluster })} className={CRUMB}>
              {career.cluster}
            </Link>
          </li>
        </ol>
      </nav>
      <PageHeader
        title={career.name}
        subtitle={career.summary}
        actions={
          // The appointment prep sheet in its Matthews Center version (/plan/prep?for=career): a quiet text link.
          <Link
            href={prepHref("career")}
            className="inline-flex min-h-11 items-center text-sm font-semibold link md:min-h-0"
          >
            {PREP_LINK_LABEL}
          </Link>
        }
      />

      <div className="flex flex-col gap-5">
        <div className={GRID}>
          <WhatYouDoCard career={career} />
          <PayCard pay={career.pay} />
        </div>

        <Suspense fallback={<CardSkeleton className="h-96" />}>
          <CareerCourses career={career} />
        </Suspense>

        <div className={GRID}>
          <div className={STACK}>
            <DavidsonResourcesCard resources={resources} verifiedAt={career.verifiedAt} />
          </div>
          <div className={STACK}>
            <Suspense fallback={<CardSkeleton className="h-48" />}>
              <CareerPrograms career={career} />
            </Suspense>
            {/* The documented base URL only: Handshake publishes no keyword-search URL, so none is built. */}
            <HandshakeCard baseUrl={HANDSHAKE.baseUrl} query={career.handshakeQuery} />
          </div>
        </div>

        {summers.length > 0 && onCampus.length > 0 ? (
          <div className={GRID}>
            <SummersCard views={summers} />
            <OnCampusCard entries={onCampus} />
          </div>
        ) : (
          <>
            <SummersCard views={summers} />
            <OnCampusCard entries={onCampus} />
          </>
        )}

        {/* AI summer picks: signed-in students with AI on; left out while the account is gated, since the
            "AI for this path" card below gives the same notice (said once). */}
        <Suspense fallback={null}>
          <CareerAiSummers career={career} />
        </Suspense>

        <Suspense fallback={<CardSkeleton className="h-48" />}>
          <CareerAlumni career={career} />
        </Suspense>
        {/* The alumni directory concept (fictional sample profiles), apart from the verified alumni above. */}
        <CareerAlumniPreview career={career} />

        {/* AI career plan + cold e-mail (W9a-ai): signed-in students only, gated per AI_ENABLED and the account. */}
        <Suspense fallback={null}>
          <CareerAiPanels career={career} />
        </Suspense>

        <ExternalResourcesCard resources={career.externalResources} />
        <p className="text-xs text-fg-3">
          Career information checked{" "}
          <time dateTime={career.verifiedAt}>{formatContentDate(career.verifiedAt)}</time> against
          Davidson and federal sources. Always confirm details with the office or program.
        </p>
      </div>
    </>
  );
}
