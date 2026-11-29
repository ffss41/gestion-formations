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
    <main className="m-0 flex flex-col gap-5 rounded-none border-0 bg-transparent px-6 py-8 lg:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-[#5b6576]">Formations</p>
          <h1 className="font-titre text-[32px] font-bold leading-tight text-[#1a2e5c]">Personnes</h1>
        </div>
        {gestionnaire && (
          <Link href="/personnes/nouvelle" className="inline-flex h-11 items-center rounded-[10px] bg-[#ffca08] px-[18px] text-[15px] font-bold text-[#1a2e5c] no-underline hover:text-[#1a2e5c]">
            + Ajouter une personne
          </Link>
        )}
      </header>

      <form className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-11 min-w-0 flex-[1_1_280px] items-center gap-2 rounded-[10px] border border-[#d6dde9] bg-white px-3.5">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5b6576" strokeWidth="2" strokeLinecap="round">
            <path d="M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5" />
          </svg>
          <input name="q" defaultValue={recherche} placeholder="Rechercher un nom ou un prénom"
            aria-label="Rechercher une personne"
            className="h-full flex-1 border-0 bg-transparent text-[15px] outline-none focus:outline-none" />
        </label>
        <button className="h-11 rounded-[10px] bg-[#243e79] px-5 text-[15px] font-semibold text-white">Rechercher</button>
      </form>

      <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
        <div className="px-4 py-3 text-sm text-[#5b6576]">
          {personnes.length} personne{personnes.length > 1 ? "s" : ""}
        </div>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th className="px-4 py-3 text-[13px] font-bold">Nom</th>
              <th className="px-4 py-3 text-[13px] font-bold">Prénom</th>
              <th className="px-4 py-3 text-[13px] font-bold">Naissance</th>
              <th className="px-4 py-3 text-[13px] font-bold">E-mail</th>
              <th className="px-4 py-3 text-[13px] font-bold">Téléphone</th>
            </tr>
          </thead>
          <tbody>
            {personnes.map((p) => (
              <tr key={p.id} className="border-t border-[#eef1f6]">
                <td className="px-4 py-3 font-semibold">
                  {gestionnaire ? (
                    <Link href={`/personnes/${p.id}`} className="no-underline hover:underline">{p.nom}</Link>
                  ) : (
                    p.nom
                  )}
                </td>
                <td className="px-4 py-3">{p.prenom}</td>
                <td className="px-4 py-3 text-[#374151]">{dateFr(p.date_naissance)}</td>
                <td className="px-4 py-3 text-[#374151]">{p.email ?? "—"}</td>
                <td className="px-4 py-3 text-[#374151]">{p.telephone ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
