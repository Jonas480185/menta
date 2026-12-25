import Link from "next/link";
import { addButtonClass } from "@/components/ui/tokens";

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
        <span className="line-clamp-2 text-headline wrap-anywhere hyphens-auto group-hover:underline">{name}</span>
        <span className="text-body-sm wrap-anywhere text-muted-foreground">{meta}</span>
      </Link>
      {action}
    </li>
  );
}

/** The mint plus of every one tap add. */
export function AddButton(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={addButtonClass}
    />
  );
}
