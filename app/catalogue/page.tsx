import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { monRole, estGestionnaire } from "@/lib/roles";

export default async function CataloguePage() {
  const supabase = await createClient();
  const gestionnaire = estGestionnaire(await monRole());

  const { data: formations, error } = await supabase
    .from("types_formation")
    .select("*")
    .order("code");

  if (error) return <p className="p-6 text-red-600">Erreur : {error.message}</p>;

  const codeParId = new Map(formations.map((f) => [f.id, f.code]));

  return (
    <main className="mx-auto max-w-5xl p-6">
      <Link href="/" className="text-sm underline">← Accueil</Link>
      <div className="my-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Catalogue des formations</h1>
        {gestionnaire && (
          <Link href="/catalogue/nouvelle" className="rounded bg-blue-700 px-4 py-2 text-white">
            + Nouvelle formation
          </Link>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Code</th>
              <th className="p-2">Libellé</th>
              <th className="p-2">Durée (h)</th>
              <th className="p-2">Places</th>
              <th className="p-2">Par formateur</th>
              <th className="p-2">FC tous les (mois)</th>
              <th className="p-2">Renouvelle</th>
              {gestionnaire && <th className="p-2"></th>}
            </tr>
          </thead>
          <tbody>
            {formations.map((f) => (
              <tr key={f.id} className={`border-b ${f.actif ? "" : "opacity-50"}`}>
                <td className="p-2 font-medium">{f.code}</td>
                <td className="p-2">{f.libelle}</td>
                <td className="p-2">{f.duree_heures ?? "—"}</td>
                <td className="p-2">{f.places_min ?? "?"} à {f.places_max ?? "?"}</td>
                <td className="p-2">{f.stagiaires_par_formateur ?? "—"}</td>
                <td className="p-2">{f.frequence_fc_mois ?? "—"}</td>
                <td className="p-2">{f.renouvelle_id ? codeParId.get(f.renouvelle_id) : "—"}</td>
                {gestionnaire && (
                  <td className="p-2">
                    <Link href={`/catalogue/${f.id}`} className="underline">Modifier</Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}