import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { monRole, estGestionnaire } from "@/lib/roles";

function dateFr(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "—";
}

export default async function PersonnesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  // Retire les caractères qui perturberaient la recherche
  const recherche = (q ?? "").replace(/[,()%]/g, "").trim();

  const supabase = await createClient();
  const gestionnaire = estGestionnaire(await monRole());

  let requete = supabase
    .from("personnes")
    .select("*")
    .order("nom")
    .order("prenom");

  if (recherche) {
    requete = requete.or(`nom.ilike.%${recherche}%,prenom.ilike.%${recherche}%`);
  }

  const { data: personnes, error } = await requete;
  if (error) return <p className="p-6 text-red-600">Erreur : {error.message}</p>;

  return (
    <main className="mx-auto max-w-4xl p-6">
      <Link href="/" className="text-sm underline">← Accueil</Link>
      <div className="my-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Personnes</h1>
        {gestionnaire && (
          <Link href="/personnes/nouvelle" className="rounded bg-blue-700 px-4 py-2 text-white">
            + Ajouter
          </Link>
        )}
      </div>

      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={recherche} placeholder="Rechercher un nom ou un prénom"
          className="flex-1 rounded border px-3 py-2" />
        <button className="rounded border px-4 py-2">Rechercher</button>
      </form>

      <p className="mb-2 text-sm opacity-70">{personnes.length} personne(s)</p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Nom</th>
              <th className="p-2">Prénom</th>
              <th className="p-2">Naissance</th>
              <th className="p-2">E-mail</th>
              <th className="p-2">Téléphone</th>
            </tr>
          </thead>
          <tbody>
            {personnes.map((p) => (
              <tr key={p.id} className="border-b">
                <td className="p-2 font-medium">
                  {gestionnaire ? (
                    <Link href={`/personnes/${p.id}`} className="underline">{p.nom}</Link>
                  ) : (
                    p.nom
                  )}
                </td>
                <td className="p-2">{p.prenom}</td>
                <td className="p-2">{dateFr(p.date_naissance)}</td>
                <td className="p-2">{p.email ?? "—"}</td>
                <td className="p-2">{p.telephone ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}