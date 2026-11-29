import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";
import { monRole, estGestionnaire } from "@/lib/roles";
import {
  STATUTS_EVAL,
  COULEURS,
  chargerReferentiel,
  statutCompetence,
  statutChapitre,
  type Statut,
} from "@/lib/referentiel";

function ajouterMois(date: string, mois: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + mois);
  return d.toISOString().slice(0, 10);
}

function dateHeureFr(horodatage: string | null) {
  return horodatage
    ? new Date(horodatage).toLocaleString("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Europe/Paris",
      })
    : "";
}

function symbole(atteint: boolean | null) {
  return atteint === true ? "✓" : atteint === false ? "✗" : "…";
}

function couleurSymbole(atteint: boolean | null) {
  return atteint === true ? "text-green-600" : atteint === false ? "text-red-600" : "opacity-60";
}

const DECISIONS: Record<string, string> = { apte: "Apte", non_apte: "Non apte" };

const MESSAGES_OK: Record<string, string> = {
  suivi: "Suivi enregistré.",
  proposee: "Décision proposée.",
  validee: "Décision validée.",
  modifiee: "Décision modifiée : elle doit être validée à nouveau.",
};

export default async function FicheStagiaire({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; inscriptionId: string }>;
  searchParams: Promise<{ erreur?: string; ok?: string }>;
}) {
  const { id, inscriptionId } = await params;
  const { erreur, ok } = await searchParams;
  const page = `/sessions/${id}/stagiaire/${inscriptionId}`;
  const supabase = await createClient();
  const gestionnaire = estGestionnaire(await monRole());

  const { data: ins } = await supabase
    .from("inscriptions")
    .select(
      "*, personnes(nom, prenom), sessions(id, date_debut, date_fin, type_formation_id, referentiel_id, types_formation(code, libelle, frequence_fc_mois, renouvelle_id))"
    )
    .eq("id", inscriptionId)
    .eq("session_id", id)
    .single();
  if (!ins) notFound();

  const session: any = ins.sessions;
  const tf = session.types_formation;
  const dateFin: string = session.date_fin;
  const typeFormationId: string = session.type_formation_id;

  // Formation continue : le diplôme renouvelé donne la fréquence
  let frequenceMois: number | null = tf.frequence_fc_mois;
  let codeRenouvele: string | null = null;
  if (tf.renouvelle_id) {
    const { data: renouvelee } = await supabase
      .from("types_formation")
      .select("code, frequence_fc_mois")
      .eq("id", tf.renouvelle_id)
      .single();
    frequenceMois = renouvelee?.frequence_fc_mois ?? null;
    codeRenouvele = renouvelee?.code ?? null;
  }

  const chapitres = await chargerReferentiel(supabase, session.referentiel_id);
  const idsObjectifs = chapitres.flatMap((ch) =>
    ch.competences.flatMap((co) => co.objectifs.map((ob) => ob.id))
  );

  const { data: evaluations } = await supabase
    .from("evaluations")
    .select("objectif_id, statut, commentaire")
    .eq("inscription_id", inscriptionId);
  const evalMap = new Map((evaluations ?? []).map((e: any) => [e.objectif_id, e]));
  const statutObjectif = (objectifId: string): Statut =>
    (evalMap.get(objectifId)?.statut ?? "non_vu") as Statut;

  const statutsChapitres = chapitres.map((ch) => statutChapitre(ch, statutObjectif));
  const nbChapitresAcquis = statutsChapitres.filter((st) => st === "acquis").length;
  const toutAcquis = chapitres.length > 0 && nbChapitresAcquis === chapitres.length;

  const { data: presences } = await supabase
    .from("presences")
    .select("jour, demi_journee, present")
    .eq("inscription_id", inscriptionId)
    .order("jour");
  const absences = (presences ?? []).filter((p: any) => !p.present);
  const nbPresents = (presences ?? []).length - absences.length;

  // Cas concrets passés par ce stagiaire
  const { data: casData } = await supabase
    .from("passage_stagiaires")
    .select("id, objectif_atteint, points_a_revoir, conseils, passages(id, jour, cas_concrets(numero, titre))")
    .eq("inscription_id", inscriptionId);
  const passagesCas = ((casData ?? []) as any[]).sort((a, b) =>
    (a.passages?.jour ?? "").localeCompare(b.passages?.jour ?? "")
  );
  const nbCasAtteints = passagesCas.filter((p) => p.objectif_atteint === true).length;
  const nbCasNonAtteints = passagesCas.filter((p) => p.objectif_atteint === false).length;

  const valide = !!ins.decision_validee_le;

  // --- Actions ---

  async function enregistrerSuivi(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { data: actuelles } = await supabase
      .from("evaluations")
      .select("objectif_id, statut, commentaire")
      .eq("inscription_id", inscriptionId);
    const avant = new Map((actuelles ?? []).map((e: any) => [e.objectif_id, e]));

    const modifications = [];
    for (const objectifId of idsObjectifs) {
      const statut = String(formData.get(`statut__${objectifId}`) ?? "non_vu");
      const commentaire = String(formData.get(`commentaire__${objectifId}`) ?? "").trim() || null;
      const precedent = avant.get(objectifId);
      const statutAvant = precedent?.statut ?? "non_vu";
      const commentaireAvant = precedent?.commentaire ?? null;
      if (statut !== statutAvant || commentaire !== commentaireAvant) {
        modifications.push({ inscription_id: inscriptionId, objectif_id: objectifId, statut, commentaire });
      }
    }

    if (modifications.length > 0) {
      const { error } = await supabase
        .from("evaluations")
        .upsert(modifications, { onConflict: "inscription_id,objectif_id" });
      if (error) throw new Error(error.message);
    }
    redirect(`${page}?ok=suivi`);
  }

  async function proposer(formData: FormData) {
    "use server";
    const decision = String(formData.get("decision"));
    if (!(decision in DECISIONS)) redirect(page);
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("inscriptions")
      .update({
        decision,
        decision_proposee_par: user?.id,
        decision_proposee_le: new Date().toISOString(),
      })
      .eq("id", inscriptionId)
      .is("decision_validee_le", null);
    if (error) throw new Error(error.message);
    redirect(`${page}?ok=proposee`);
  }

  async function valider() {
    "use server";
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    // Relit la décision au moment de valider
    const { data: actuelle } = await supabase
      .from("inscriptions")
      .select("decision, personne_id")
      .eq("id", inscriptionId)
      .single();
    if (!actuelle?.decision) redirect(page);

    const { error } = await supabase
      .from("inscriptions")
      .update({
        decision_validee_par: user?.id,
        decision_validee_le: new Date().toISOString(),
      })
      .eq("id", inscriptionId);
    if (error) throw new Error(error.message);

    if (actuelle.decision === "apte") {
      const { error: erreurDiplome } = await supabase.from("diplomes").upsert(
        {
          personne_id: actuelle.personne_id,
          type_formation_id: typeFormationId,
          inscription_id: inscriptionId,
          date_obtention: dateFin,
          date_echeance: frequenceMois ? ajouterMois(dateFin, frequenceMois) : null,
        },
        { onConflict: "inscription_id" }
      );
      if (erreurDiplome) throw new Error(erreurDiplome.message);
    }
    redirect(`${page}?ok=validee`);
  }

  async function modifierDecision(formData: FormData) {
    "use server";
    const decision = String(formData.get("decision"));
    const justification = String(formData.get("justification") ?? "").trim();
    if (!(decision in DECISIONS)) redirect(page);
    if (!justification) redirect(`${page}?erreur=justification`);

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("inscriptions")
      .update({
        decision,
        decision_proposee_par: user?.id,
        decision_proposee_le: new Date().toISOString(),
        decision_validee_par: null,
        decision_validee_le: null,
        justification_modification: justification,
      })
      .eq("id", inscriptionId);
    if (error) throw new Error(error.message);

    // Le diplôme éventuel est retiré jusqu'à la nouvelle validation
    const { error: erreurDiplome } = await supabase
      .from("diplomes")
      .delete()
      .eq("inscription_id", inscriptionId);
    if (erreurDiplome) throw new Error(erreurDiplome.message);
    redirect(`${page}?ok=modifiee`);
  }

  // --- Interface ---

  const badge = (statut: Statut) => (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs ${COULEURS[statut] || "border"}`}>
      {STATUTS_EVAL[statut]}
    </span>
  );

  const selectDecision = (valeurParDefaut?: string) => (
    <select name="decision" defaultValue={valeurParDefaut ?? "apte"} className="rounded-[10px] border px-3 py-2 border-[#d6dde9]">
      <option value="apte">Apte</option>
      <option value="non_apte">Non apte</option>
    </select>
  );

  return (
    <main className="max-w-4xl p-6 lg:p-8">
      <Link href={`/sessions/${id}/grille`} className="text-sm font-semibold no-underline hover:underline">← Suivi pédagogique</Link>
      <h1 className="mt-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">
        {(ins as any).personnes?.nom} {(ins as any).personnes?.prenom}
      </h1>
      <p className="text-sm opacity-70">
        {tf.code} — {dateFr(session.date_debut)}
        {session.date_fin !== session.date_debut && ` → ${dateFr(session.date_fin)}`}
        {codeRenouvele && ` · formation continue du ${codeRenouvele}`}
      </p>

      {ok && MESSAGES_OK[ok] && <p className="mt-4 text-sm text-green-600">{MESSAGES_OK[ok]}</p>}
      {erreur === "justification" && (
        <p className="mt-4 text-sm text-red-600">
          Une justification est obligatoire pour modifier une décision déjà validée.
        </p>
      )}

      {/* ----- Décision finale ----- */}
      <section className="mt-6 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <h2 className="mb-3 font-titre text-[21px] font-bold text-[#1a2e5c]">Décision finale</h2>

        {!ins.decision ? (
          <p className="text-sm">Aucune décision proposée.</p>
        ) : (
          <p className="text-sm">
            <strong className={ins.decision === "apte" ? "text-green-600" : "text-red-600"}>
              {DECISIONS[ins.decision]}
            </strong>{" "}
            — proposée le {dateHeureFr(ins.decision_proposee_le)}
            {valide ? (
              <> · <strong>validée</strong> le {dateHeureFr(ins.decision_validee_le)}</>
            ) : (
              <> · <em>en attente de validation{!gestionnaire && " par un responsable formation"}</em></>
            )}
          </p>
        )}

        {frequenceMois && (
          <p className="mt-1 text-xs opacity-70">
            Si apte : échéance de formation continue le {dateFr(ajouterMois(dateFin, frequenceMois))}
            {codeRenouvele && ` (renouvelle le ${codeRenouvele})`}.
          </p>
        )}

        {ins.justification_modification && (
          <p className="mt-2 text-sm opacity-80">
            Dernière modification justifiée par : « {ins.justification_modification} »
          </p>
        )}

        {(!toutAcquis || absences.length > 0) && (
          <div className="mt-3 rounded-[10px] border border-amber-500 p-3 text-sm text-amber-700">
            {!toutAcquis && (
              <p>⚠ Chapitres acquis : {nbChapitresAcquis} / {chapitres.length}.</p>
            )}
            {absences.length > 0 && <p>⚠ {absences.length} demi-journée(s) d'absence.</p>}
            <p className="mt-1 opacity-80">La décision reste à l'appréciation du formateur.</p>
          </div>
        )}

        {!valide ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <form action={proposer} className="flex items-center gap-2">
              {selectDecision(ins.decision ?? undefined)}
              <button className="rounded-[10px] border px-4 py-2 border-[#d6dde9]">
                {ins.decision ? "Changer la proposition" : "Proposer"}
              </button>
            </form>
            {gestionnaire && ins.decision && (
              <form action={valider}>
                <button className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
                  Valider : {DECISIONS[ins.decision]}
                </button>
              </form>
            )}
          </div>
        ) : (
          gestionnaire && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm underline">Modifier la décision validée</summary>
              <form action={modifierDecision} className="mt-3 space-y-3">
                {selectDecision(ins.decision)}
                <textarea
                  name="justification"
                  required
                  rows={3}
                  placeholder="Justification obligatoire"
                  className="w-full rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]"
                />
                <button className="rounded-[10px] border border-red-600 px-4 py-2 text-red-600">
                  Modifier la décision
                </button>
              </form>
            </details>
          )
        )}
      </section>

      {/* ----- Cas concrets ----- */}
      <section className="mt-6 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <h2 className="mb-2 font-titre text-[21px] font-bold text-[#1a2e5c]">Cas concrets</h2>
        {passagesCas.length === 0 ? (
          <p className="text-sm opacity-70">Aucun cas concret passé.</p>
        ) : (
          <>
            <p className="mb-3 text-sm">
              {passagesCas.length} passage(s) ·{" "}
              <span className="text-green-600">{nbCasAtteints} atteint(s)</span> ·{" "}
              <span className="text-red-600">{nbCasNonAtteints} non atteint(s)</span>
              {passagesCas.length - nbCasAtteints - nbCasNonAtteints > 0 &&
                ` · ${passagesCas.length - nbCasAtteints - nbCasNonAtteints} sans décision`}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Date</th>
                    <th className="p-2">Cas concret</th>
                    <th className="p-2">Atteint</th>
                    <th className="p-2">Points à revoir</th>
                    <th className="p-2">Conseils</th>
                  </tr>
                </thead>
                <tbody>
                  {passagesCas.map((p) => (
                    <tr key={p.id} className="border-b align-top">
                      <td className="whitespace-nowrap p-2">{dateFr(p.passages?.jour)}</td>
                      <td className="p-2">
                        <Link href={`/sessions/${id}/cas-concrets/${p.passages?.id}`} className="underline">
                          n°{p.passages?.cas_concrets?.numero} : {p.passages?.cas_concrets?.titre}
                        </Link>
                      </td>
                      <td className={`p-2 text-center font-semibold ${couleurSymbole(p.objectif_atteint)}`}>
                        {symbole(p.objectif_atteint)}
                      </td>
                      <td className="whitespace-pre-line p-2 text-xs">{p.points_a_revoir ?? "—"}</td>
                      <td className="whitespace-pre-line p-2 text-xs">{p.conseils ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ----- Assiduité ----- */}
      <section className="mt-6 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <h2 className="mb-2 font-titre text-[21px] font-bold text-[#1a2e5c]">Assiduité</h2>
        <p className="text-sm">
          <span className="text-green-600">{nbPresents} demi-journée(s) présent</span> ·{" "}
          <span className="text-red-600">{absences.length} absent</span>
        </p>
        {absences.length > 0 && (
          <ul className="mt-2 list-disc pl-6 text-sm">
            {absences.map((a: any) => (
              <li key={`${a.jour}-${a.demi_journee}`}>
                {dateFr(a.jour)} — {a.demi_journee === "matin" ? "matin" : "après-midi"}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ----- Suivi détaillé ----- */}
      <section className="mt-6">
        <h2 className="mb-3 font-titre text-[21px] font-bold text-[#1a2e5c]">Suivi détaillé</h2>
        {chapitres.length === 0 ? (
          <p className="text-sm opacity-70">Le référentiel de cette session est vide.</p>
        ) : (
          <form action={enregistrerSuivi} className="space-y-4">
            {chapitres.map((ch, index) => (
              <div key={ch.id} className="rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="flex-1 font-semibold uppercase">{ch.libelle}</h3>
                  {badge(statutsChapitres[index])}
                </div>
                {ch.competences.map((co) => (
                  <div key={co.id} className="mt-3">
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-sm font-medium">Compétence {co.numero} : {co.libelle}</p>
                      {badge(statutCompetence(co, statutObjectif))}
                    </div>
                    <div className="mt-1 space-y-1 border-l pl-4">
                      {co.objectifs.map((ob) => {
                        const statut = statutObjectif(ob.id);
                        return (
                          <div key={ob.id} className="grid grid-cols-[1fr_9rem_14rem] items-center gap-2 text-sm">
                            <span>Objectif {ob.numero} : {ob.libelle}</span>
                            <select
                              name={`statut__${ob.id}`}
                              defaultValue={statut}
                              className={`rounded-lg border px-1 py-1 text-xs border-[#d6dde9] ${COULEURS[statut]}`}
                            >
                              {Object.entries(STATUTS_EVAL).map(([valeur, libelle]) => (
                                <option key={valeur} value={valeur}>{libelle}</option>
                              ))}
                            </select>
                            <input
                              name={`commentaire__${ob.id}`}
                              defaultValue={evalMap.get(ob.id)?.commentaire ?? ""}
                              placeholder="Commentaire"
                              className="rounded-lg border px-2 py-1 text-xs border-[#d6dde9]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
            <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
              Enregistrer le suivi
            </button>
          </form>
        )}
      </section>
    </main>
  );
}