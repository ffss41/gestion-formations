import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";
import { ASSOCIATION } from "@/lib/association";
import { chargerReferentiel, statutChapitre, type Statut } from "@/lib/referentiel";
import BoutonImprimer from "@/components/BoutonImprimer";

function trierParNom(liste: any[]) {
  return [...liste].sort((a, b) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
}

export default async function ProcesVerbal({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("*, types_formation(code, libelle, duree_heures), referentiels(libelle)")
    .eq("id", id)
    .single();
  if (!s) notFound();
  const tf = (s as any).types_formation;

  const { data: inscriptionsData } = await supabase
    .from("inscriptions")
    .select("id, decision, decision_validee_le, personnes(nom, prenom, date_naissance)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const stagiaires = trierParNom(inscriptionsData ?? []);
  const ids = stagiaires.map((i: any) => i.id);

  const { data: affectationsData } = await supabase
    .from("affectations")
    .select("id, role, personnes(nom, prenom)")
    .eq("session_id", id);
  const formateurs = trierParNom(affectationsData ?? []);
  const referent = formateurs.find((a: any) => a.role === "referent");

  const chapitres = await chargerReferentiel(supabase, s.referentiel_id);

  const { data: evaluations } = ids.length
    ? await supabase
        .from("evaluations")
        .select("inscription_id, objectif_id, statut")
        .in("inscription_id", ids)
    : { data: [] };
  const etat = new Map(
    (evaluations ?? []).map((e: any) => [`${e.inscription_id}__${e.objectif_id}`, e.statut])
  );

  const { data: presences } = ids.length
    ? await supabase
        .from("presences")
        .select("inscription_id, present")
        .in("inscription_id", ids)
    : { data: [] };

  const { data: casPasses } = ids.length
    ? await supabase
        .from("passage_stagiaires")
        .select("inscription_id, objectif_atteint")
        .in("inscription_id", ids)
    : { data: [] };

  // Calculs par stagiaire
  const lignes = stagiaires.map((i: any) => {
    const statutObjectif = (objectifId: string): Statut =>
      (etat.get(`${i.id}__${objectifId}`) ?? "non_vu") as Statut;
    const chapitresAcquis = chapitres.filter(
      (ch) => statutChapitre(ch, statutObjectif) === "acquis"
    ).length;
    const sesPresences = (presences ?? []).filter((p: any) => p.inscription_id === i.id);
    const absences = sesPresences.filter((p: any) => !p.present).length;
    const sesCas = (casPasses ?? []).filter((c: any) => c.inscription_id === i.id);
    const casAtteints = sesCas.filter((c: any) => c.objectif_atteint === true).length;
    return { i, chapitresAcquis, absences, saisies: sesPresences.length, nbCas: sesCas.length, casAtteints };
  });

  const nbAptes = stagiaires.filter((i: any) => i.decision === "apte" && i.decision_validee_le).length;
  const nbNonAptes = stagiaires.filter((i: any) => i.decision === "non_apte" && i.decision_validee_le).length;
  const nbSansDecision = stagiaires.length - nbAptes - nbNonAptes;

  const cellule = "border border-black p-1";

  return (
    <main className="min-h-screen bg-white p-6 text-black">
      {/* A4 portrait à l'impression */}
      <style>{`@page { size: A4 portrait; margin: 12mm; }`}</style>

      <div className="mb-6 flex items-center gap-4 print:hidden">
        <Link href={`/sessions/${id}`} className="text-sm underline">← Session</Link>
        <BoutonImprimer />
      </div>

      {nbSansDecision > 0 && (
        <p className="mb-6 rounded border border-amber-500 p-3 text-sm text-amber-700 print:hidden">
          ⚠ {nbSansDecision} stagiaire(s) sans décision validée. Le procès-verbal est incomplet.
        </p>
      )}

      <header className="mb-6 text-sm">
        <p className="font-semibold">{ASSOCIATION.nomComplet}</p>
        <p>{ASSOCIATION.adresse}</p>
        <p>{ASSOCIATION.email} · {ASSOCIATION.telephone}</p>
      </header>

      <h1 className="mb-4 text-center text-xl font-bold uppercase">Procès-verbal de session</h1>

      <section className="mb-4 text-sm">
        <p><strong>Formation :</strong> {tf?.code} — {tf?.libelle}</p>
        <p>
          <strong>Dates :</strong> du {dateFr(s.date_debut)} au {dateFr(s.date_fin)}
          {s.horaires && ` · ${s.horaires}`}
          {tf?.duree_heures && ` · ${tf.duree_heures} h`}
        </p>
        {s.lieu && <p><strong>Lieu :</strong> {s.lieu}</p>}
        <p><strong>Référentiel :</strong> version « {(s as any).referentiels?.libelle ?? "?"} »</p>
        <p>
          <strong>Formateurs :</strong>{" "}
          {formateurs.length === 0
            ? "aucun"
            : formateurs
                .map((a: any) => `${a.personnes?.nom} ${a.personnes?.prenom}${a.role === "referent" ? " (référent)" : ""}`)
                .join(", ")}
        </p>
      </section>

      <section className="mb-4 text-sm">
        <p>
          <strong>Bilan :</strong> {stagiaires.length} inscrit(s) · {nbAptes} apte(s) ·{" "}
          {nbNonAptes} non apte(s)
          {nbSansDecision > 0 && ` · ${nbSansDecision} sans décision validée`}
        </p>
      </section>

      <table className="mb-8 w-full border-collapse text-xs">
        <thead>
          <tr>
            <th className={`${cellule} text-left`}>Nom</th>
            <th className={`${cellule} text-left`}>Prénom</th>
            <th className={cellule}>Né(e) le</th>
            <th className={cellule}>Absences (demi-j.)</th>
            <th className={cellule}>Chapitres acquis</th>
            <th className={cellule}>Cas concrets (atteints / passages)</th>
            <th className={cellule}>Décision</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map(({ i, chapitresAcquis, absences, saisies, nbCas, casAtteints }) => (
            <tr key={i.id}>
              <td className={cellule}>{i.personnes?.nom}</td>
              <td className={cellule}>{i.personnes?.prenom}</td>
              <td className={`${cellule} text-center`}>{dateFr(i.personnes?.date_naissance)}</td>
              <td className={`${cellule} text-center`}>
                {saisies === 0 ? "—" : absences}
              </td>
              <td className={`${cellule} text-center`}>
                {chapitres.length === 0 ? "—" : `${chapitresAcquis} / ${chapitres.length}`}
              </td>
              <td className={`${cellule} text-center`}>
                {nbCas === 0 ? "—" : `${casAtteints} / ${nbCas}`}
              </td>
              <td className={`${cellule} text-center font-semibold`}>
                {!i.decision
                  ? "—"
                  : `${i.decision === "apte" ? "Apte" : "Non apte"}${i.decision_validee_le ? "" : " (non validée)"}`}
              </td>
            </tr>
          ))}
          {lignes.length === 0 && (
            <tr><td colSpan={7} className={cellule}>Aucun stagiaire inscrit.</td></tr>
          )}
        </tbody>
      </table>

      <section className="grid grid-cols-2 gap-8 text-sm break-inside-avoid">
        <div>
          <p className="font-semibold">Le formateur référent</p>
          <p>{referent ? `${referent.personnes?.nom} ${referent.personnes?.prenom}` : "Nom :"}</p>
          <p className="mt-2">Date :</p>
          <p className="mt-2">Signature :</p>
          <div className="mt-1 h-20 border border-black" />
        </div>
        <div>
          <p className="font-semibold">Le responsable formation</p>
          <p>Nom :</p>
          <p className="mt-2">Date :</p>
          <p className="mt-2">Signature :</p>
          <div className="mt-1 h-20 border border-black" />
        </div>
      </section>
    </main>
  );
}