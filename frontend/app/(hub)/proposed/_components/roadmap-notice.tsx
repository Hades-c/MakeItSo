import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/** The page's name: its title, its tab and the Profile link all say exactly this. */
export const ROADMAP_TITLE = "With Davidson’s support";

/** The notice's first words. */
export const ROADMAP_NOTICE_TITLE = "Proposed, not built";

/**
 * What the page is not, said before anything else on it and in plain words: nothing in the proposed column exists,
 * nothing is agreed, and no office has endorsed it. Always shown above every row, on screen and on paper; it has
 * no close button and no state, so it cannot be dismissed (the Davidson Connect preview's notice works the same
 * way).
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
          Nothing in the “{ROADMAP_TITLE}” column is built, connected or agreed. No Davidson College
          office has reviewed, approved or endorsed anything on this page. MakeItSo is an
          independent student project, not a Davidson College service.
        </p>
        <p className="mt-1">
          Each row says what works now, what could work with the college’s help, and the smallest
          thing to ask for.
        </p>
      </div>
    </div>
  );
}
