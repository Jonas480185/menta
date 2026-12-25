"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Apple, BookOpen, ChartLine, ChefHat, Dumbbell, House, Plus, Trophy, UserRound } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { Kbd, openShortcutHelp } from "./keyboard-shortcuts";
import { shortcutFor } from "./shortcuts";

const ITEMS = [
  { href: "/today", label: "Heute", icon: House },
  { href: "/diary", label: "Tagebuch", icon: BookOpen },
  { href: "/log", label: "Loggen", icon: Plus, primary: true },
  { href: "/progress", label: "Fortschritt", icon: ChartLine },
  { href: "/settings", label: "Profil", icon: UserRound },
] as const;

const EXTRA = [
  { href: "/recipes", label: "Rezepte", icon: ChefHat },
  { href: "/foods", label: "Eigene Lebensmittel", icon: Apple },
  { href: "/activity", label: "Aktivität & Wasser", icon: Dumbbell },
  { href: "/achievements", label: "Erfolge", icon: Trophy },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Bottom tab bar (mobile) and sidebar (desktop). Hidden in focus flows (/log, /scan) on mobile.
 * Selection is neutral; mint is reserved for the one action, logging food.
 */
export function AppNav({ userName }: { userName?: string | null }) {
  const pathname = usePathname();
  const focus = pathname.startsWith("/log") || pathname.startsWith("/scan");

  return (
    <>
      <nav
        aria-label="Hauptnavigation"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-safe lg:hidden",
          focus && "hidden",
        )}
      >
        <ul className="mx-auto grid h-bottom-nav max-w-content grid-cols-5 items-stretch px-2">
          {ITEMS.map(({ href, label, icon: Icon, ...rest }) => {
            const active = isActive(pathname, href);
            if ("primary" in rest) {
              return (
                <li key={href} className="flex items-center justify-center">
                  <Link
                    href={href}
                    aria-label="Essen loggen"
                    className="flex h-12 w-14 items-center justify-center rounded-card bg-primary text-primary-foreground focus-ring transition-[scale] duration-150 active:scale-95"
                  >
                    <Icon className="size-7" strokeWidth={2.25} />
                  </Link>
                </li>
              );
            }
            return (
              <li key={href} className="flex">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center gap-1 rounded-control text-caption focus-ring transition-colors",
                    active ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5.5" strokeWidth={active ? 2.4 : 1.6} />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-background px-3 py-6 lg:flex">
        <Link
          href="/today"
          aria-label="Menta, Heute"
          className="mb-6 flex w-fit items-center rounded-control px-3 py-1 focus-ring"
        >
          <Logo size={28} />
        </Link>

        <Link
          href="/log"
          className="mb-6 flex h-11 items-center gap-2.5 rounded-control bg-primary px-3 font-semibold text-primary-foreground focus-ring transition-[filter,scale] duration-150 hover:brightness-105 active:scale-[0.98]"
        >
          <Plus className="size-5" strokeWidth={2.5} />
          Essen loggen
          <Kbd className="ml-auto border-transparent bg-primary-foreground/10 text-primary-foreground">N</Kbd>
        </Link>

        <nav aria-label="Hauptnavigation" className="flex flex-1 flex-col overflow-y-auto">
          <ul className="flex flex-col gap-0.5">
            {ITEMS.filter((i) => !("primary" in i)).map(({ href, label, icon }) => (
              <li key={href}>
                <SideLink
                  href={href}
                  label={label}
                  icon={icon}
                  active={isActive(pathname, href)}
                  shortcut={shortcutFor(href)}
                />
              </li>
            ))}
          </ul>
          <ul className="mt-4 flex flex-col gap-0.5 border-t border-border pt-4">
            {EXTRA.map(({ href, label, icon }) => (
              <li key={href}>
                <SideLink href={href} label={label} icon={icon} active={isActive(pathname, href)} />
              </li>
            ))}
          </ul>
        </nav>

        <button
          type="button"
          onClick={openShortcutHelp}
          className="mt-4 flex h-10 items-center justify-between rounded-control px-3 text-body-sm text-muted-foreground focus-ring hover:bg-accent hover:text-foreground"
        >
          Tastenkürzel
          <Kbd>?</Kbd>
        </button>
        <Link
          href="/settings/account"
          className="flex h-12 items-center gap-3 rounded-control px-3 text-body-sm text-muted-foreground focus-ring hover:bg-accent hover:text-foreground"
        >
          <span
            aria-hidden
            className="flex size-7 items-center justify-center rounded-full bg-secondary text-caption font-semibold text-foreground"
          >
            {(userName ?? "?").trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className="min-w-0 flex-1 truncate">{userName ?? "Konto"}</span>
        </Link>
      </aside>
    </>
  );
}

function SideLink({
  href,
  label,
  icon: Icon,
  active,
  shortcut,
}: {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  active: boolean;
  shortcut?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-keyshortcuts={shortcut}
      className={cn(
        "group flex h-10 items-center gap-3 rounded-control px-3 text-body-sm focus-ring transition-colors",
        active
          ? "bg-accent font-semibold text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <Icon className="size-4.5" strokeWidth={active ? 2.25 : 1.75} />
      <span className="flex-1">{label}</span>
      {shortcut && (
        <Kbd className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {shortcut}
        </Kbd>
      )}
    </Link>
  );
}
