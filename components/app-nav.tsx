"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { AlertTriangle, ClipboardList, ShieldCheck, Stethoscope, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export const SECTIONS = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/log", label: "Log", icon: ClipboardList },
  { href: "/check", label: "Check", icon: ShieldCheck },
  { href: "/alerts", label: "Alerts", icon: AlertTriangle },
  { href: "/vet-summary", label: "Vet Summary", icon: Stethoscope },
] as const;

function useHrefWithPet() {
  const sp = useSearchParams();
  const pet = sp.get("pet");
  return (href: string) => (pet ? `${href}?pet=${encodeURIComponent(pet)}` : href);
}

/** Bottom navigation on phones, side rail on wider screens. */
export function AppNav() {
  const pathname = usePathname();
  const withPet = useHrefWithPet();
  return (
    <>
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5">
          {SECTIONS.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={withPet(href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium",
                    active ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Icon className={cn("size-5", active && "stroke-[2.5]")} aria-hidden />
                  <span className={cn("text-center leading-tight", active && "underline underline-offset-4")}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <nav aria-label="Sections" className="hidden w-52 shrink-0 md:block">
        <ul className="sticky top-4 flex flex-col gap-1">
          {SECTIONS.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={withPet(href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium",
                    active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
