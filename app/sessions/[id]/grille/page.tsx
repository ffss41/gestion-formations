import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const STATUTS_EVAL: Record<string, string> = {
  non_vu: "—",
  en_cours: "En cours",
  acquis: "Acquis",
  a_retravailler: "À retravailler",
};

const COULEURS: Record<string, string> = {
  non_vu: "",
  en_cours: "bg-amber-100 text-amber-900",
  acquis: "bg-green-100 text-green-900",
  a_retravailler: "bg-red-100 text-red-900",
};

export default async function Grille({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const { id } = await params;
  const { ok } = await searchParams;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("id, type_formation_id, types_formation(code)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const { data: competencesData } = await supabase
    .from("competences")
    .select("id, libelle")
    .eq("type_formation_id", s.type_formation_id)
    .order("ordre")
    .order("libelle");
  const competences = competencesData ?? [];

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const stagiaires = (inscriptions ?? []).sort((a: any, b: any) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
  const ids = stagiaires.map((i: any) => i.id);
  const idsCompetences = competences.map((c) => c.id);

  const { data: evaluations } = ids.length
    ? await supabase
        .from("evaluations")
        .select("inscription_id, competence_id, statut")
        .in("inscription_id", ids)
    : { data: [] };

  const etat = new Map(
    (evaluations ?? []).map((e: any) => [`${e.inscription_id}__${e.competence_id}`, e.statut])
  );

  // --- Action : n'enregistre que les cases modifiées ---

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();

    const { data: actuelles } = ids.length
      ? await supabase
          .from("evaluations")
          .select("inscription_id, competence_id, statut")
          .in("inscription_id", ids)
      : { data: [] };
    const avant = new Map(
      (actuelles ?? []).map((e: any) => [`${e.inscription_id}__${e.competence_id}`, e.statut])
    );

    const modifications: { inscription_id: string; competence_id: string; statut: string }[] = [];
    for (const [cle, valeur] of formData.entries()) {
      if (!cle.startsWith("eval__")) continue;
      const [, inscriptionId, competenceId] = cle.split("__");
      if (!ids.includes(inscriptionId) || !idsCompetences.includes(competenceId)) continue;
      const statut = String(valeur);
      const precedent = avant.get(`${inscriptionId}__${competenceId}`) ?? "non_vu";
      if (statut !== precedent) {
        modifications.push({ inscription_id: inscriptionId, competence_id: competenceId, statut });
      }
    }

    if (modifications.length > 0) {
      const { error } = await supabase
        .from("evaluations")
        .upsert(modifications, { onConflict: "inscription_id,competence_id" });
      if (error) throw new Error(error.message);
    }
    redirect(`/sessions/${id}/grille?ok=${modifications.length}`);
  }

  const boutonEnregistrer = (
    <button type="submit" className="rounded bg-blue-700 px-4 py-2 text-white">
      Enregistrer la grille
    </button>
  );

  return (
    <main className="p-6">
      <Link href={`/sessions/${id}`} className="text-sm underline">← Session</Link>
      <h1 className="my-4 text-2xl font-semibold">
        Grille de compétences — {(s as any).types_formation?.code}
      </h1>

      {ok !== undefined && (
        <p className="mb-4 text-sm text-green-600">{ok} modification(s) enregistrée(s).</p>
      )}

      {competences.length === 0 ? (
        <p className="text-sm">
          Aucune compétence définie pour cette formation.{" "}
          <Link href={`/catalogue/${s.type_formation_id}/competences`} className="underline">
            Les ajouter dans le catalogue
          </Link>
        </p>
      ) : stagiaires.length === 0 ? (
        <p className="text-sm opacity-70">Aucun stagiaire inscrit.</p>
      ) : (
        <form action={enregistrer} className="space-y-4">
          {boutonEnregistrer}
          <div className="overflow-x-auto rounded border">
            <table className="border-collapse text-sm">
              <thead>
                <tr className="border-b">
                  <th className="sticky left-0 bg-[var(--background)] p-2 text-left">Stagiaire</th>
                  <th className="p-2 text-left">Acquis</th>
                  {competences.map((c, index) => (
                    <th key={c.id} className="min-w-28 p-2 text-left align-bottom text-xs font-medium">
                      {index + 1}. {c.libelle}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stagiaires.map((i: any) => {
                  const nbAcquis = competences.filter(
                    (c) => etat.get(`${i.id}__${c.id}`) === "acquis"
                  ).length;
                  return (
                    <tr key={i.id} className="border-b">
                      <td className="sticky left-0 whitespace-nowrap bg-[var(--background)] p-2 font-medium">
                        {i.personnes?.nom} {i.personnes?.prenom}
                      </td>
                      <td className="whitespace-nowrap p-2">
                        {nbAcquis} / {competences.length}
                      </td>
                      {competences.map((c) => {
                        const statut = etat.get(`${i.id}__${c.id}`) ?? "non_vu";
                        return (
                          <td key={c.id} className="p-1">
                            <select
                              name={`eval__${i.id}__${c.id}`}
                              defaultValue={statut}
                              className={`w-full rounded border px-1 py-1 text-xs ${COULEURS[statut]}`}
                            >
                              {Object.entries(STATUTS_EVAL).map(([valeur, libelle]) => (
                                <option key={valeur} value={valeur}>{libelle}</option>
                              ))}
                            </select>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {boutonEnregistrer}
        </form>
      )}
    </main>
  );
}