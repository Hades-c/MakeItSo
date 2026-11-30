import { SectionCard } from "@/components/ui/section-card";
import { runHeads, SourceNote, viaLabel } from "@/components/ui/source-tag";
import type { AlumniChannel } from "@/server/content/alumni-channels";
import { formatContentDate } from "../_lib/format";
import { ExternalLink } from "./external-link";

/**
 * "Find Davidson alumni": what a career page shows in place of "Alumni on this path" while MakeItSo's alumni
 * directory is switched off (FEATURE_ALUMNI=false; career-alumni.tsx decides). Plain links to the channels
 * Davidson's own pages point to (server/content/alumni-channels.ts), each with the Davidson pages that publish it
 * named quietly beside it ("via Alumni & Families", "via Matthews Center"; once per run of rows from the same
 * pages) and the day the links were checked. No person is named, nothing is searched or fetched, and no AI is
 * involved; the card says in plain words that MakeItSo lists no alumni and is not connected to these sites, so
 * nothing here reads as Davidson's endorsement of MakeItSo.
 *
 * The intro says only what is true of all four links: Davidson's pages point to them, and each leaves MakeItSo.
 * It does not say the college runs them or that they are the college's own sites: three are not on davidson.edu
 * (LinkedIn, Handshake, davidsonconnect.com), and no page read says who operates Davidson Connect.
 * Presentational: the caller passes the channels in.
 */
export function CareerAlumniChannels({
  channels,
  checkedAt,
}: {
  channels: readonly AlumniChannel[];
  checkedAt: string;
}) {
  const labels = channels.map((channel) => viaLabel(channel.source, channel.publishedBy));
  const heads = runHeads(labels);
  return (
    <SectionCard id="alumni" title="Find Davidson alumni">
      <p className="text-sm text-fg-2" data-testid="alumni-channels-intro">
        MakeItSo lists no alumni. These are the channels Davidson’s own pages point to; each link
        leaves MakeItSo for the site named.
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-line" data-testid="alumni-channels">
        {channels.map((channel, i) => (
          <li
            key={channel.slug}
            className="py-3 first:pt-0 last:pb-0"
            data-source={channel.source}
            data-channel={channel.slug}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <ExternalLink href={channel.url}>{channel.name}</ExternalLink>
              <SourceNote
                source={channel.source}
                label={labels[i]!}
                hidden={!heads[i]}
                className="text-xs"
              />
            </div>
            <p className="mt-1 text-sm text-fg-2">{channel.description}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-fg-3" data-testid="alumni-channels-provenance">
        Links as Davidson publishes them · checked{" "}
        <time dateTime={checkedAt}>{formatContentDate(checkedAt)}</time>. MakeItSo is not connected
        to these sites and receives nothing from them.
      </p>
    </SectionCard>
  );
}
