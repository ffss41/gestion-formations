import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calculerSituations, type Formation } from "@/lib/echeances";

const ROLES: Record<string, string> = {
  administrateur: "administrateur",
  responsable: "responsable formation",
  formateur: "formateur",
  consultation: "consultation",
};

// Tracés des icônes (style trait, 24 × 24)
const ICONES: Record<string, React.ReactNode> = {
  calendrier: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>,
  recyclage: <><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></>,
  personnes: <><circle cx="9" cy="7" r="4" /><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" /><path d="M16 3.1a4 4 0 0 1 0 7.8M22 21v-2a4 4 0 0 0-3-3.9" /></>,
  livre: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>,
  bouclier: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  compte: <><circle cx="12" cy="8" r="4" /><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" /></>,
};

const TOUS = ["administrateur", "responsable", "formateur", "consultation"];

const RUBRIQUES = [
  { href: "/sessions", titre: "Sessions", texte: "Planifier, inscrire, suivre et éditer les documents", icone: "calendrier", roles: TOUS },
  { href: "/echeances", titre: "Formations continues", texte: "Échéances et inscription rapide", icone: "recyclage", roles: TOUS },
  { href: "/personnes", titre: "Personnes", texte: "Stagiaires, formateurs, diplômes et habilitations", icone: "personnes", roles: TOUS },
  { href: "/catalogue", titre: "Catalogue", texte: "Formations, référentiels et cas concrets", icone: "livre", roles: TOUS },
  { href: "/utilisateurs", titre: "Utilisateurs", texte: "Comptes, rôles et mots de passe", icone: "bouclier", roles: ["administrateur"] },
  { href: "/compte", titre: "Mon compte", texte: "Mon rôle et mon mot de passe", icone: "compte", roles: TOUS },
];

export default async function Accueil() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: role } = await supabase.rpc("mon_role");

  if (!role) {
    return (
      <main className="mx-auto max-w-2xl p-10">
        <h1 className="mb-2 text-3xl">Bienvenue</h1>
        <p className="text-sm">
          Ton compte n'a pas encore de rôle. Demande à un administrateur de t'en attribuer un.
        </p>
      </main>
    );
  }

  const aujourdhui = new Date().toISOString().slice(0, 10);

  // Chiffres clés
  const { count: aVenir } = await supabase
    .from("sessions")
    .select("*", { count: "exact", head: true })
    .gt("date_debut", aujourdhui)
    .neq("statut", "annulee");

  const { count: enCours } = await supabase
    .from("sessions")
    .select("*", { count: "exact", head: true })
    .lte("date_debut", aujourdhui)
    .gte("date_fin", aujourdhui)
    .neq("statut", "annulee");

  const { data: formationsData } = await supabase
    .from("types_formation")
    .select("id, code, libelle, renouvelle_id, frequence_fc_mois");
  const formations = new Map<string, Formation>((formationsData ?? []).map((f: any) => [f.id, f]));
  const { data: diplomes } = await supabase
    .from("diplomes")
    .select("personne_id, type_formation_id, date_obtention, date_echeance");
  const parPersonne = new Map<string, any[]>();
  for (const d of diplomes ?? []) {
    parPersonne.set(d.personne_id, [...(parPersonne.get(d.personne_id) ?? []), d]);
  }
  const aTraiter = [...parPersonne.values()]
    .flatMap((liste) => calculerSituations(liste, formations))
    .filter((s) => s.etat !== "a_jour").length;

  const chiffres = [
    { valeur: enCours ?? 0, libelle: (enCours ?? 0) > 1 ? "sessions en cours" : "session en cours", href: "/sessions" },
    { valeur: aVenir ?? 0, libelle: (aVenir ?? 0) > 1 ? "sessions à venir" : "session à venir", href: "/sessions" },
    { valeur: aTraiter, libelle: "formations continues à traiter", href: "/echeances", alerte: aTraiter > 0 },
  ];

  const rubriques = RUBRIQUES.filter((r) => r.roles.includes(role));

  return (
    <main className="mx-auto max-w-6xl px-11 py-9">
      <h1 className="text-3xl">Bonjour</h1>
      <p className="mb-8 text-sm text-slate-500">Connecté en tant que {ROLES[role]}</p>

      {/* Chiffres clés */}
      <div className="mb-8 grid gap-5 sm:grid-cols-3">
        {chiffres.map((c) => (
          <Link
            key={c.href + c.libelle}
            href={c.href}
            className={`flex flex-col gap-1 rounded-xl border px-6 py-5 no-underline transition-shadow hover:shadow-md ${
              c.alerte ? "border-[#f3c4c6] bg-[#fff5f5]" : "bg-slate-50"
            }`}
          >
            <span className={`font-titre text-4xl font-bold leading-none ${c.alerte ? "text-[#b3131b]" : "text-[#243e79]"}`}>
              {c.valeur}
            </span>
            <span className={`text-sm ${c.alerte ? "text-[#7f1d1d]" : "text-slate-600"}`}>{c.libelle}</span>
          </Link>
        ))}
      </div>

      {/* Rubriques */}
      <h2 className="mb-3.5 text-xl font-semibold">Accès rapide</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rubriques.map((r) => (
          <Link
            key={r.href}
            href={r.href}
            className="flex items-start gap-4 rounded-xl border px-5 py-4 no-underline transition-shadow hover:shadow-md"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#fff4cc]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#243e79" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {ICONES[r.icone]}
              </svg>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-base font-semibold text-[#243e79]">{r.titre}</span>
              <span className="text-[13px] text-slate-500">{r.texte}</span>
            </span>
          </Link>
        ))}
      </div>
    </main>
  );
}