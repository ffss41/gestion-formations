"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Liens de la barre de navigation, avec la rubrique ouverte soulignée en jaune
export default function LiensNav({ liens }: { liens: { href: string; libelle: string }[] }) {
  const chemin = usePathname();

  return (
    <nav className="flex flex-wrap gap-1">
      {liens.map((lien) => {
        const actif = chemin.startsWith(lien.href);
        return (
          <Link
            key={lien.href}
            href={lien.href}
            className={`rounded-md px-3.5 py-2.5 text-sm text-white no-underline transition-colors hover:text-white ${
              actif
                ? "bg-white/15 font-semibold shadow-[inset_0_-3px_0_#ffca08]"
                : "font-medium hover:bg-white/10"
            }`}
          >
            {lien.libelle}
          </Link>
        );
      })}
    </nav>
  );
}