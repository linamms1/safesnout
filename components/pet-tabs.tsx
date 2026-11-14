"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Cat, Dog, Plus } from "lucide-react";
import { PET_COLORS } from "@/lib/rules-config";
import type { Species } from "@/lib/types";

export function SpeciesIcon({ species, className }: { species: Species; className?: string }) {
  const Icon = species === "dog" ? Dog : Cat;
  return <Icon className={className} aria-hidden />;
}

/**
 * One color-coded tab per pet (dogs blue, cats orange). Color is paired with a
 * species icon and the pet name, never color alone.
 */
export function PetTabs({ pets }: { pets: { id: string; name: string; species: Species }[] }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const selected = sp.get("pet") ?? pets[0]?.id;
  // On pet pages the tab opens that pet's profile; elsewhere it keeps the section.
  const base = pathname.startsWith("/pets") ? null : pathname;

  return (
    <nav aria-label="Pets" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-2 pb-1">
        {pets.map((pet) => {
          const colors = PET_COLORS[pet.species];
          const active = pet.id === selected && !pathname.startsWith("/pets/new");
          const href = base ? `${base}?pet=${pet.id}` : `/pets/${pet.id}?pet=${pet.id}`;
          return (
            <li key={pet.id}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                data-species={pet.species}
                className="flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-semibold whitespace-nowrap"
                style={
                  active
                    ? { background: colors.solid, borderColor: colors.solid, color: "#fff" }
                    : { background: colors.soft, borderColor: colors.solid, color: colors.text }
                }
              >
                <SpeciesIcon species={pet.species} className="size-4" />
                {pet.name}
                <span className="sr-only">({colors.label.toLowerCase()})</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href="/pets/new"
            className="flex min-h-11 items-center gap-1 rounded-full border-2 border-dashed px-4 text-sm font-medium whitespace-nowrap text-muted-foreground"
          >
            <Plus className="size-4" aria-hidden /> Add pet
          </Link>
        </li>
      </ul>
    </nav>
  );
}
