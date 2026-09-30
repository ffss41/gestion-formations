import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { STATUTS, calculerPlaces, dateFr } from "@/lib/sessions";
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
    <main className="mx-auto max-w-5xl p-6">
      <Link href="/" className="text-sm underline">← Accueil</Link>
      <div className="my-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">
          Sessions {passees ? "passées" : "à venir"}
        </h1>
        {gestionnaire && (
          <Link href="/sessions/nouvelle" className="rounded bg-blue-700 px-4 py-2 text-white">
            + Nouvelle session
          </Link>
        )}
      </div>

      <Link href={passees ? "/sessions" : "/sessions?passees=1"} className="text-sm underline">
        {passees ? "Voir les sessions à venir" : "Voir les sessions passées"}
      </Link>
      <Link href="/sessions/calendrier" className="ml-4 text-sm underline">Calendrier</Link>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Dates</th>
              <th className="p-2">Formation</th>
              <th className="p-2">Lieu</th>
              <th className="p-2">Formateurs</th>
              <th className="p-2">Inscrits / places</th>
              <th className="p-2">Statut</th>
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
                  <td className="p-2">
                    {dateFr(s.date_debut)}
                    {s.date_fin !== s.date_debut && ` → ${dateFr(s.date_fin)}`}
                  </td>
                  <td className="p-2 font-medium">
                    <Link href={`/sessions/${s.id}`} className="underline">{s.types_formation?.code}</Link>
                  </td>
                  <td className="p-2">{s.lieu ?? "—"}</td>
                  <td className="p-2">{nbFormateurs}</td>
                  <td className={`p-2 ${depasse ? "font-semibold text-red-600" : ""}`}>
                    {inscrits} / {places ?? "?"}
                  </td>
                  <td className="p-2">{STATUTS[s.statut]}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {sessions.length === 0 && <p className="mt-4 text-sm opacity-70">Aucune session.</p>}
      </div>
    </main>
  );
}