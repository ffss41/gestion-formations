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
    <main className="m-0 flex flex-col gap-5 rounded-none border-0 bg-transparent px-6 py-8 lg:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-[#5b6576]">Formations</p>
          <h1 className="font-titre text-[32px] font-bold leading-tight text-[#1a2e5c]">Catalogue des formations</h1>
        </div>
        {gestionnaire && (
          <Link href="/catalogue/nouvelle" className="inline-flex h-11 items-center rounded-[10px] bg-[#ffca08] px-[18px] text-[15px] font-bold text-[#1a2e5c] no-underline hover:text-[#1a2e5c]">
            + Nouvelle formation
          </Link>
        )}
      </header>

      <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th className="px-4 py-3 text-[13px] font-bold">Code</th>
              <th className="px-4 py-3 text-[13px] font-bold">Libellé</th>
              <th className="px-4 py-3 text-[13px] font-bold">Durée (h)</th>
              <th className="px-4 py-3 text-[13px] font-bold">Places</th>
              <th className="px-4 py-3 text-[13px] font-bold">Par formateur</th>
              <th className="px-4 py-3 text-[13px] font-bold">FC tous les (mois)</th>
              <th className="px-4 py-3 text-[13px] font-bold">Renouvelle</th>
              {gestionnaire && <th className="px-4 py-3"></th>}
            </tr>
          </thead>
          <tbody>
            {formations.map((f) => (
              <tr key={f.id} className={`border-t border-[#eef1f6] ${f.actif ? "" : "opacity-50"}`}>
                <td className="px-4 py-3">
                  <span className="rounded-md bg-[#e8edf7] px-2 py-1 text-xs font-bold text-[#243e79]">{f.code}</span>
                </td>
                <td className="px-4 py-3 font-semibold">{f.libelle}</td>
                <td className="px-4 py-3 text-[#374151]">{f.duree_heures ?? "—"}</td>
                <td className="px-4 py-3 text-[#374151]">{f.places_min ?? "?"} à {f.places_max ?? "?"}</td>
                <td className="px-4 py-3 text-[#374151]">{f.stagiaires_par_formateur ?? "—"}</td>
                <td className="px-4 py-3 text-[#374151]">{f.frequence_fc_mois ?? "—"}</td>
                <td className="px-4 py-3 text-[#374151]">{f.renouvelle_id ? codeParId.get(f.renouvelle_id) : "—"}</td>
                {gestionnaire && (
                  <td className="px-4 py-3 text-right">
                    <Link href={`/catalogue/${f.id}`} className="font-semibold">Modifier</Link>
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
