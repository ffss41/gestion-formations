import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { STATUTS, COULEURS_STATUT, calculerPlaces, dateFr } from "@/lib/sessions";
import { monRole, estGestionnaire } from "@/lib/roles";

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
      "*, types_formation(code, stagiaires_par_formateur, places_max), affectations(id), inscriptions(statut)"
    );

  requete = passees
    ? requete.lt("date_fin", aujourdhui).order("date_debut", { ascending: false })
    : requete.gte("date_fin", aujourdhui).order("date_debut");

  const { data: sessions, error } = await requete;
  if (error) return <p className="p-6 text-red-600">Erreur : {error.message}</p>;

  return (
    <main className="mx-auto max-w-6xl px-10 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl">Sessions {passees ? "passées" : "à venir"}</h1>
          <div className="mt-1 flex gap-5 text-sm">
            <Link href={passees ? "/sessions" : "/sessions?passees=1"}>
              {passees ? "Voir les sessions à venir" : "Voir les sessions passées"}
            </Link>
            <Link href="/sessions/calendrier">Calendrier</Link>
          </div>
        </div>
        {gestionnaire && (
          <Link href="/sessions/nouvelle" className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white no-underline hover:text-white">
            + Nouvelle session
          </Link>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-left">
              <th className="rounded-l-lg px-3.5 py-3">Dates</th>
              <th className="px-3.5 py-3">Formation</th>
              <th className="px-3.5 py-3">Lieu</th>
              <th className="px-3.5 py-3">Formateurs</th>
              <th className="px-3.5 py-3">Inscrits / places</th>
              <th className="rounded-r-lg px-3.5 py-3">Statut</th>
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
              return (
                <tr key={s.id} className="border-b">
                  <td className="px-3.5 py-3.5">
                    {dateFr(s.date_debut)}
                    {s.date_fin !== s.date_debut && ` → ${dateFr(s.date_fin)}`}
                  </td>
                  <td className="px-3.5 py-3.5 font-semibold">
                    <Link href={`/sessions/${s.id}`}>{s.types_formation?.code}</Link>
                  </td>
                  <td className="px-3.5 py-3.5">{s.lieu ?? "—"}</td>
                  <td className="px-3.5 py-3.5">{nbFormateurs}</td>
                  <td className={`px-3.5 py-3.5 ${depasse ? "font-semibold text-[#b3131b]" : ""}`}>
                    {inscrits} / {places ?? "?"}
                  </td>
                  <td className="px-3.5 py-3.5">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${COULEURS_STATUT[s.statut]}`}>
                      {STATUTS[s.statut]}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sessions.length === 0 && <p className="mt-4 text-sm text-slate-500">Aucune session.</p>}
      </div>
    </main>
  );
}