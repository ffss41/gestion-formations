import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ROLES: Record<string, string> = {
  administrateur: "Administrateur",
  responsable: "Responsable formation",
  formateur: "Formateur",
  consultation: "Consultation",
};

const RUBRIQUES = [
  { href: "/sessions", titre: "Sessions", texte: "Planifier, inscrire, suivre et éditer les documents", roles: ["administrateur", "responsable", "formateur", "consultation"] },
  { href: "/echeances", titre: "Formations continues", texte: "Échéances, alertes et inscription rapide", roles: ["administrateur", "responsable", "formateur", "consultation"] },
  { href: "/personnes", titre: "Personnes", texte: "Stagiaires, formateurs, diplômes et habilitations", roles: ["administrateur", "responsable", "formateur", "consultation"] },
  { href: "/catalogue", titre: "Catalogue", texte: "Formations, référentiels et cas concrets", roles: ["administrateur", "responsable", "formateur", "consultation"] },
  { href: "/utilisateurs", titre: "Utilisateurs", texte: "Comptes, rôles et mots de passe", roles: ["administrateur"] },
  { href: "/compte", titre: "Mon compte", texte: "Mon rôle et mon mot de passe", roles: ["administrateur", "responsable", "formateur", "consultation"] },
];

export default async function Accueil() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: role } = await supabase.rpc("mon_role");

  async function seDeconnecter() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  const rubriques = RUBRIQUES.filter((r) => role && r.roles.includes(role));

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Gestion des formations — FFSS 41</h1>
          <p className="text-sm opacity-70">
            {user.email} · {role ? ROLES[role] : "Aucun accès"}
          </p>
        </div>
        <form action={seDeconnecter}>
          <button className="rounded border px-3 py-2 text-sm">Se déconnecter</button>
        </form>
      </div>

      {!role ? (
        <p className="rounded border p-4 text-sm">
          Ton compte n'a pas encore de rôle. Demande à un administrateur de t'en attribuer un.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {rubriques.map((r) => (
            <Link key={r.href} href={r.href} className="rounded-lg border p-5 hover:bg-black/5">
              <p className="text-lg font-semibold">{r.titre}</p>
              <p className="text-sm opacity-70">{r.texte}</p>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}