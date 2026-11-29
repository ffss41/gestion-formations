import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { STATUTS, COULEURS_STATUT, calculerPlaces, dateFr } from "@/lib/sessions";
import { monRole, estGestionnaire } from "@/lib/roles";

// Couleur de l'étiquette de chaque formation (selon le début de son code)
function couleurFormation(code: string | undefined) {
  const c = (code ?? "").toUpperCase();
  if (c.startsWith("PSE2")) return "bg-[#fde8e9] text-[#a3121a]";
  if (c.startsWith("PSE1")) return "bg-[#e3f4e8] text-[#1d6b35]";
  if (c.startsWith("PSC")) return "bg-[#e8edf7] text-[#243e79]";
  if (c.startsWith("FC")) return "bg-[#fff4d1] text-[#7a5a00]";
  if (c.startsWith("GQS")) return "bg-[#e6f2ec] text-[#1f7a4d]";
  return "bg-[#eef1f6] text-[#374151]";
}

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ passees?: string }>;
}) {
  const { passees } = await searchParams;
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const supabase = await createClient();
  const gestionnaire = estGestionnaire(await monRole());

  let requete = supabase
    .from("sessions")
    .select(
      "*, types_formation(code, libelle, stagiaires_par_formateur, places_max), affectations(id), inscriptions(statut)"
    );

  requete = passees
    ? requete.lt("date_fin", aujourdhui).order("date_debut", { ascending: false })
    : requete.gte("date_fin", aujourdhui).order("date_debut");

  const { data: sessions, error } = await requete;
  if (error) return <p className="p-6 text-red-600">Erreur : {error.message}</p>;

  const pastille = (actif: boolean) =>
    `inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold no-underline ${
      actif
        ? "bg-[#243e79] text-white hover:text-white"
        : "border border-[#d6dde9] bg-white text-[#243e79]"
    }`;

  return (
    <main className="m-0 flex flex-col gap-5 rounded-none border-0 bg-transparent px-6 py-8 lg:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-[#5b6576]">Formations</p>
          <h1 className="font-titre text-[32px] font-bold leading-tight text-[#1a2e5c]">Sessions</h1>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/sessions/calendrier" className="inline-flex h-11 items-center rounded-[10px] border border-[#d6dde9] bg-white px-4 text-[15px] font-semibold text-[#243e79] no-underline">
            Calendrier
          </Link>
          {gestionnaire && (
            <Link href="/sessions/nouvelle" className="inline-flex h-11 items-center rounded-[10px] bg-[#ffca08] px-[18px] text-[15px] font-bold text-[#1a2e5c] no-underline hover:text-[#1a2e5c]">
              + Nouvelle session
            </Link>
          )}
        </div>
      </header>

      <nav aria-label="Filtrer les sessions" className="flex flex-wrap gap-1.5">
        <Link href="/sessions" className={pastille(!passees)} aria-current={!passees ? "page" : undefined}>
          À venir et en cours
        </Link>
        <Link href="/sessions?passees=1" className={pastille(!!passees)} aria-current={passees ? "page" : undefined}>
          Passées
        </Link>
      </nav>

      <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th className="px-4 py-3 text-[13px] font-bold">Formation</th>
              <th className="px-4 py-3 text-[13px] font-bold">Dates</th>
              <th className="px-4 py-3 text-[13px] font-bold">Lieu</th>
              <th className="px-4 py-3 text-[13px] font-bold">Stagiaires</th>
              <th className="px-4 py-3 text-[13px] font-bold">Formateurs</th>
              <th className="px-4 py-3 text-[13px] font-bold">État</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s: any) => {
              const nbFormateurs = s.affectations.length;
              const inscrits = s.inscriptions.filter((i: any) => i.statut === "inscrit").length;
              const places = calculerPlaces(
                nbFormateurs,
                s.types_formation?.stagiaires_par_formateur,
                s.types_formation?.places_max,
                s.limite_salle
              );
              const depasse = places != null && inscrits > places;
              const remplissage = places ? Math.min(100, Math.round((inscrits / places) * 100)) : 0;
              return (
                <tr key={s.id} className="border-t border-[#eef1f6]">
                  <td className="px-4 py-3.5">
                    <Link href={`/sessions/${s.id}`} className="inline-flex items-center gap-2.5 no-underline">
                      <span className={`min-w-12 rounded-md px-2 py-1 text-center text-xs font-bold ${couleurFormation(s.types_formation?.code)}`}>
                        {s.types_formation?.code}
                      </span>
                      <span className="font-semibold">{s.types_formation?.libelle ?? s.types_formation?.code}</span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-[#374151]">
                    {dateFr(s.date_debut)}
                    {s.date_fin !== s.date_debut && ` → ${dateFr(s.date_fin)}`}
                  </td>
                  <td className="px-4 py-3.5 text-[#374151]">{s.lieu ?? "—"}</td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      {places != null && (
                        <span className="inline-block h-1.5 w-20 overflow-hidden rounded-full bg-[#e7ebf3]" aria-hidden="true">
                          <span
                            className={`block h-1.5 ${depasse ? "bg-[#b3131b]" : "bg-[#243e79]"}`}
                            style={{ width: `${remplissage}%` }}
                          />
                        </span>
                      )}
                      <span className={depasse ? "font-semibold text-[#b3131b]" : "text-[#374151]"}>
                        {inscrits} / {places ?? "?"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[#374151]">{nbFormateurs}</td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${COULEURS_STATUT[s.statut]}`}>
                      {STATUTS[s.statut]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sessions.length === 0 && <p className="px-4 py-6 text-sm text-[#5b6576]">Aucune session.</p>}
      </div>
    </main>
  );
}
