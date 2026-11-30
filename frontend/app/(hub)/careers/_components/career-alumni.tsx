import { AlumniGateNotice } from "@/app/(hub)/alumni/_components/alumni-gate-notice";
import { AlumnusCard } from "@/app/(hub)/alumni/_components/alumnus-card";
import { ProvenanceLine } from "@/app/(hub)/alumni/_components/provenance-line";
import { alumniAccessFor, alumniGateCopy } from "@/app/(hub)/alumni/_lib/access";
import { careersOf } from "@/app/(hub)/alumni/_lib/careers";
import { SectionCard } from "@/components/ui/section-card";
import { routes } from "@/lib/routes";
import type { Career } from "@/lib/types/content";
import { isMailAvailable } from "@/server/auth/mailer";
import { getSessionUser } from "@/server/auth/session";
import { ALUMNI_CHECKED_AT, alumniForCareer } from "@/server/content/alumni";
import { ALUMNI_CHANNELS, ALUMNI_CHANNELS_CHECKED_AT } from "@/server/content/alumni-channels";
import { featureEnabled, loadFlags } from "@/server/features";
import { loadSupportEmail } from "@/server/support";
import { CareerAlumniChannels } from "./career-alumni-channels";

/**
 * Alumni on a career page (PLAN §1, §3), by the Alumni section's switch (featureEnabled(loadFlags(), "alumni")):
 *
 * - on: the verified alumni on this path, only for a verified @davidson.edu account; other accounts get a short
 *   explanation and no alumni data. Unchanged by anything below.
 * - off: no alumni data and no link to /alumni. In its place, "Find Davidson alumni": plain links to Davidson's
 *   own channels (career-alumni-channels.tsx, server/content/alumni-channels.ts), for every signed-in student.
 *   The session is not read for it: the card is the same for everyone.
 */
export async function CareerAlumni({ career }: { career: Career }) {
  const flags = loadFlags();
  if (!featureEnabled(flags, "alumni")) {
    return (
      <CareerAlumniChannels channels={ALUMNI_CHANNELS} checkedAt={ALUMNI_CHANNELS_CHECKED_AT} />
    );
  }
  const user = await getSessionUser();
  const access = alumniAccessFor(user, flags, isMailAvailable);
  // Not reached while the section is on; kept so a new "off" reason in alumniAccessFor shows no alumni data.
  if (access.kind === "off") return null;

  if (access.kind !== "open") {
    return (
      <SectionCard id="alumni" title="Alumni on this path">
        <AlumniGateNotice
          {...alumniGateCopy(access, routes.career(career.slug))}
          variant="inline"
        />
      </SectionCard>
    );
  }

  const alumni = alumniForCareer(career.slug);
  return (
    <SectionCard
      id="alumni"
      title="Alumni on this path"
      count={alumni.length}
      link={{ href: routes.alumni({ career: career.slug }), label: "All alumni" }}
    >
      <ProvenanceLine
        checkedAt={ALUMNI_CHECKED_AT}
        supportEmail={loadSupportEmail()}
        className="-mt-1.5 mb-3"
      />
      {alumni.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="career-alumni">
          {alumni.map((alumnus) => (
            <li key={alumnus.id} className="flex min-w-0">
              <AlumnusCard
                alumnus={alumnus}
                careers={careersOf(alumnus).filter((path) => path.slug !== career.slug)}
                careersLabel="Also on"
                className="w-full"
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-2" data-testid="career-alumni-empty">
          No verified alumni are listed on this path yet. People appear only once public sources
          confirm they are Davidson alumni working in this area.
        </p>
      )}
    </SectionCard>
  );
}
