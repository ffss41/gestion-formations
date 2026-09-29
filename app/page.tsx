import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const RUBRIQUES = [
  { href: "/sessions", titre: "Sessions", texte: "Planifier, inscrire, suivre et éditer les documents" },
  { href: "/echeances", titre: "Formations continues", texte: "Échéances, alertes et inscription rapide" },
  { href: "/personnes", titre: "Personnes", texte: "Stagiaires, formateurs, diplômes et habilitations" },
  { href: "/catalogue", titre: "Catalogue", texte: "Formations et référentiels" },
];

export default async function Accueil() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  async function seDeconnecter() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Gestion des formations — FFSS 41</h1>
          <p className="text-sm opacity-70">Connecté en tant que {user.email}</p>
        </div>
        <form action={seDeconnecter}>
          <button className="rounded border px-3 py-2 text-sm">Se déconnecter</button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {RUBRIQUES.map((r) => (
          <Link key={r.href} href={r.href} className="rounded-lg border p-5 hover:bg-black/5">
            <p className="text-lg font-semibold">{r.titre}</p>
            <p className="text-sm opacity-70">{r.texte}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}