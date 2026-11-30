import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The page's name: its title, its tab, its middle column and the Profile link all say exactly this. It is a
 * conditional ("would add") on purpose. The name is read on its own, without the notice: in a browser tab, in a
 * screenshot of the page head, as a link on Profile, as a column label on a phone. "With Davidson's support", the
 * first name, read there as a statement that MakeItSo has the college's support.
 */
export const ROADMAP_TITLE = "What Davidson’s support would add";

/**
 * The middle column's label, on every row: the page's name without "Davidson's", so it stays on one line of a
 * third-width column (on paper the full name wrapped in all six rows and pushed the page onto a third sheet).
 * Conditional like the page's name: a row read alone on a phone says "would add", never "with support".
 */
export const ROADMAP_COLUMN = "What support would add";

/** The notice's first words: true of every row, the one already built included. */
export const ROADMAP_NOTICE_TITLE = "Proposed, not agreed";

/**
 * What the page is not, said before anything else on it and in plain words: nothing in the proposed column is
 * agreed, none of it is built or connected except the one thing that already exists (the Moodle calendar import:
 * built, never reviewed by T&I; tests/content/roadmap.test.ts keeps this sentence and the rows' `builtNote` in
 * step), and no office has endorsed anything. Always shown above every row, on screen and on paper; it has no close
 * button and no state, so it cannot be dismissed (the alumni directory concept's notice works the same way).
 */
export function RoadmapNotice({ className }: { className?: string }) {
  return (
    <div
      role="note"
      aria-labelledby="roadmap-notice-title"
      data-testid="roadmap-notice"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-line-strong bg-surface-2 p-4",
        className,
      )}
    >
      <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-fg-2 print:hidden" />
      <div className="min-w-0 text-sm text-fg-2">
        <p id="roadmap-notice-title" className="text-base font-strong text-fg">
          {ROADMAP_NOTICE_TITLE}
        </p>
        <p className="mt-1">
          Nothing in the “{ROADMAP_COLUMN}” column is agreed. None of it is built or connected,
          except the Moodle calendar import, which is built and which T&amp;I has not reviewed or
          approved. No Davidson College office has reviewed, approved or endorsed anything on this
          page. MakeItSo is an independent student project, not a Davidson College service.
        </p>
        {/* On paper the page's own subtitle, printed just above, already says this. */}
        <p className="mt-1" data-roadmap-screen-only>
          Each row says what works now, what could work with the college’s help, and the smallest
          thing to ask for.
        </p>
      </div>
    </div>
  );
}
