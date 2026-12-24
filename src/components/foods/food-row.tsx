import Link from "next/link";

/**
 * One food in a list: name and facts as the link, at most one action on the right. Names wrap,
 * because a cut off name is often the only difference between two products.
 */
export function FoodRow({
  href,
  name,
  meta,
  action,
}: {
  href: string;
  name: string;
  meta: string;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2">
      <Link
        href={href}
        className="group flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-sm py-2.5 focus-ring"
      >
        <span className="line-clamp-2 text-headline wrap-anywhere group-hover:underline">{name}</span>
        <span className="text-body-sm wrap-anywhere text-muted-foreground">{meta}</span>
      </Link>
      {action}
    </li>
  );
}

export const foodListClasses = "divide-y divide-border border-y border-border";

/** The mint plus of every one tap add. */
export function AddButton(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control text-primary-strong focus-ring transition-[background-color,scale] duration-150 hover:bg-accent active:scale-95 disabled:cursor-default disabled:opacity-40"
    />
  );
}
