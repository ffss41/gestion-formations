import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Transforme une case vide en "pas de valeur"
function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

export default async function NouvellePersonne({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { erreur } = await searchParams;

  async function ajouter(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.from("personnes").insert({
      nom: String(formData.get("nom")).trim().toUpperCase(),
      prenom: String(formData.get("prenom")).trim(),
      date_naissance: texteOuVide(formData.get("date_naissance")),
      email: texteOuVide(formData.get("email")),
      telephone: texteOuVide(formData.get("telephone")),
    });

    // 23505 = la base a refusé un doublon
    if (error?.code === "23505") redirect("/personnes/nouvelle?erreur=doublon");
    if (error) throw new Error(error.message);
    redirect("/personnes");
  }

  const champ = "w-full rounded border px-3 py-2";

  return (
    <main className="mx-auto max-w-lg p-6">
      <Link href="/personnes" className="text-sm underline">← Personnes</Link>
      <h1 className="my-4 text-2xl font-semibold">Nouvelle personne</h1>

      {erreur === "doublon" && (
        <p className="mb-4 text-sm text-red-600">
          Cette personne existe déjà (même nom, prénom et date de naissance).
        </p>
      )}

      <form action={ajouter} className="space-y-4">
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Nom</span>
            <input name="nom" required className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Prénom</span>
            <input name="prenom" required className={champ} />
          </label>
        </div>
        <label className="block">
          <span className="text-sm">Date de naissance</span>
          <input name="date_naissance" type="date" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">E-mail</span>
          <input name="email" type="email" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Téléphone</span>
          <input name="telephone" type="tel" className={champ} />
        </label>
        <button type="submit" className="rounded bg-blue-700 px-4 py-2 text-white">
          Ajouter
        </button>
      </form>
    </main>
  );
}