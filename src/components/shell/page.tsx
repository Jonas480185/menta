import { cn } from "@/lib/utils";

/**
 * The frame every signed-in screen sits in: one gutter, one width and one top edge, so titles do
 * not jump when you move between areas. Short task flows may tighten it through `className`.
 */
export function Page({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "mx-auto w-full max-w-content px-gutter pt-safe-offset-4 pb-8 lg:max-w-wide lg:px-10 lg:pt-10",
        className,
      )}
      {...props}
    />
  );
}
