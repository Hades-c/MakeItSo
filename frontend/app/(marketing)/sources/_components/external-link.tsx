import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A link to a page outside MakeItSo (an office's own page): it opens in a new tab and says so to screen readers,
 * with the arrow as the cue for everyone else. A 44px target on a phone and 24px from 720px up, so links stacked
 * in a list keep WCAG 2.5.8's minimum; long addresses wrap.
 */
export function ExternalLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex min-h-11 max-w-full items-center link md:min-h-6", className)}
    >
      <span className="min-w-0 wrap-anywhere">
        {children}
        <span className="sr-only">&nbsp;(opens in a new tab)</span>
        <ArrowUpRight aria-hidden className="ml-1 inline size-3.5 align-[-0.125em] print:hidden" />
      </span>
    </a>
  );
}
