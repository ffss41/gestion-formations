import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import LiensNav from "@/components/LiensNav";

const ROLES: Record<string, string> = {
  administrateur: "Administrateur",
  responsable: "Responsable formation",
  formateur: "Formateur",
  consultation: "Consultation",
};

// Barre de navigation affichée en haut de toutes les pages (sauf si personne n'est connecté)
export default async function EnTete() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: role }, { data: accesPlanning }, { data: animateur }] = await Promise.all([
    supabase.rpc("mon_role"),
    supabase.rpc("planning_est_responsable"),
    supabase.rpc("sim_est_animateur"),
  ]);
  const gestionnaire = role === "administrateur" || role === "responsable";

  async function seDeconnecter() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  const liens = [
    { href: "/sessions", libelle: "Sessions" },
    { href: "/echeances", libelle: "Formations continues" },
    { href: "/personnes", libelle: "Personnes" },
    { href: "/catalogue", libelle: "Catalogue" },
    ...(gestionnaire ? [{ href: "/salles", libelle: "Salles" }] : []),
    ...(role === "administrateur" ? [{ href: "/utilisateurs", libelle: "Utilisateurs" }] : []),
    ...(accesPlanning === true ? [{ href: "/admin/planning", libelle: "Planning DPS" }] : []),
    ...(animateur === true ? [{ href: "/simulateur", libelle: "Simulateur" }] : []),
  ];

  return (
    <header className="sticky top-0 z-30 bg-[#243e79] text-white shadow-md print:hidden">
      <div className="flex min-h-16 flex-wrap items-center gap-x-8 gap-y-2 px-8 py-2">
        <Link href="/" className="flex items-center gap-3 text-white no-underline hover:text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white">
            <Image src="/logo.svg" alt="" width={32} height={32} />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-titre text-base font-bold">FFSS 41</span>
            <span className="text-xs text-[#d5dcec]">Formations</span>
          </span>
        </Link>

        {(role || accesPlanning === true) && <LiensNav liens={role ? liens : liens.filter((l) => l.href === "/admin/planning")} />}

        <div className="ml-auto flex items-center gap-3.5 text-sm">
          <Link href="/compte" className="flex items-center gap-2 text-white no-underline hover:text-white">
            {user.email}
            {role && (
              <span className="rounded bg-white/15 px-2 py-0.5 text-xs">{ROLES[role]}</span>
            )}
          </Link>
          <form action={seDeconnecter}>
            <button className="rounded-lg border border-white/45 px-3.5 py-1.5 text-white hover:bg-white/10">
              Déconnexion
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
