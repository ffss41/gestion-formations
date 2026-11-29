"use client";

import { usePathname } from "next/navigation";

// Pages du planning et du simulateur : elles ont leur propre en-tête
const PAGES_PLANNING = ["/admin", "/app", "/portail", "/simulateur"];

export default function MasquerSurPlanning({ children }: { children: React.ReactNode }) {
  const chemin = usePathname() || "";
  const estPlanning = PAGES_PLANNING.some((p) => chemin === p || chemin.startsWith(p + "/"));
  if (estPlanning) return null;
  return <>{children}</>;
}
