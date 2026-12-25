import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import { focusRing } from "./tokens";

export interface PageHeaderProps extends Omit<React.ComponentProps<"header">, "title"> {
  title: React.ReactNode;
  /** Context for the title (e.g. a date "Donnerstag, 25. Sep."). Shown as a quiet line below it. */
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Right-aligned actions (IconButtons, Buttons). */
  actions?: React.ReactNode;
  /** Back link rendered above the title. */
  back?: { href: string; label?: string };
}

/** Top of every screen: optional back link, H1 title, its context line, subtitle and actions. */
function PageHeader({ title, eyebrow, subtitle, actions, back, className, ...props }: PageHeaderProps) {
  return (
    <header
      data-slot="page-header"
      className={cn("flex flex-col gap-2 pt-2 pb-6 lg:pt-0", className)}
      {...props}
    >
      {back && (
        <Link
          href={back.href}
          className={cn(
            "-ml-2 inline-flex h-11 w-fit items-center gap-0.5 rounded-control pr-3 pl-1 text-body-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
            focusRing,
          )}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          {back.label ?? "Zurück"}
        </Link>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-title text-balance break-words hyphens-auto text-foreground lg:text-[2.25rem]">
            {title}
          </h1>
          {eyebrow && <p className="text-body-sm text-muted-foreground">{eyebrow}</p>}
          {subtitle && <p className="text-body text-pretty text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export { PageHeader };
