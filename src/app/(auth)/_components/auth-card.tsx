import type { ReactNode } from "react";

/** Heading, form and the link to the other auth page. Sits directly on the page. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-sm border-t border-border pt-8 lg:border-0 lg:pt-0">
      <header className="mb-6">
        <h1 className="text-title text-foreground">{title}</h1>
        {description && (
          <p className="mt-1.5 text-body-sm text-pretty text-muted-foreground">{description}</p>
        )}
      </header>
      {children}
      <p className="mt-4 text-body-sm text-muted-foreground">{footer}</p>
    </div>
  );
}

export const inlineLinkClass =
  "focus-ring inline-flex min-h-11 items-center rounded-sm px-1 font-semibold text-primary-strong underline-offset-4 hover:underline";
