import { Fragment } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  STATUTS_EVAL,
  COULEURS,
  chargerReferentiel,
  statutCompetence,
  statutChapitre,
  type Statut,
} from "@/lib/referentiel";

export default async function Grille({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ onglet?: string; ok?: string }>;
}) {
  const { id } = await params;
  const { onglet, ok } = await searchParams;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("id, type_formation_id, referentiel_id, types_formation(code), referentiels(libelle)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const chapitres = await chargerReferentiel(supabase, s.referentiel_id);
  const chapitreActif = chapitres.find((ch) => ch.id === onglet) ?? null;
  const idsObjectifs = chapitres.flatMap((ch) =>
    ch.competences.flatMap((co) => co.objectifs.map((ob) => ob.id))
  );

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, decision, decision_validee_le, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const stagiaires = (inscriptions ?? []).sort((a: any, b: any) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
  const ids = stagiaires.map((i: any) => i.id);

  const { data: evaluations } = ids.length
    ? await supabase
        .from("evaluations")
        .select("inscription_id, objectif_id, statut")
        .in("inscription_id", ids)
    : { data: [] };

  const etat = new Map(
    (evaluations ?? []).map((e: any) => [`${e.inscription_id}__${e.objectif_id}`, e.statut])
  );
  const statutDe = (inscriptionId: string) => (objectifId: string): Statut =>
    (etat.get(`${inscriptionId}__${objectifId}`) ?? "non_vu") as Statut;

  const base = `/sessions/${id}/grille`;
  const pageActuelle = chapitreActif ? `${base}?onglet=${chapitreActif.id}` : base;

  // --- Action : n'enregistre que les cases modifiées ---

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();

    const { data: actuelles } = ids.length
      ? await supabase
          .from("evaluations")
          .select("inscription_id, objectif_id, statut")
          .in("inscription_id", ids)
      : { data: [] };
    const avant = new Map(
      (actuelles ?? []).map((e: any) => [`${e.inscription_id}__${e.objectif_id}`, e.statut])
    );

    const modifications: { inscription_id: string; objectif_id: string; statut: string }[] = [];
    for (const [cle, valeur] of formData.entries()) {
      if (!cle.startsWith("eval__")) continue;
      const [, inscriptionId, objectifId] = cle.split("__");
      if (!ids.includes(inscriptionId) || !idsObjectifs.includes(objectifId)) continue;
      const statut = String(valeur);
      const precedent = avant.get(`${inscriptionId}__${objectifId}`) ?? "non_vu";
      if (statut !== precedent) {
        modifications.push({ inscription_id: inscriptionId, objectif_id: objectifId, statut });
      }
    }

    if (modifications.length > 0) {
      const { error } = await supabase
        .from("evaluations")
        .upsert(modifications, { onConflict: "inscription_id,objectif_id" });
      if (error) throw new Error(error.message);
    }
    redirect(`${pageActuelle}${chapitreActif ? "&" : "?"}ok=${modifications.length}`);
  }

  // --- Petits morceaux d'interface ---

  const badge = (statut: Statut) => (
    <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs ${COULEURS[statut] || "border"}`}>
      {STATUTS_EVAL[statut]}
    </span>
  );

  const styleOnglet = (actif: boolean) =>
    `shrink-0 rounded-full px-3 py-2 text-sm font-semibold ${actif ? "bg-blue-700 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`;

  const colonneNom = "sticky left-0 z-10 whitespace-nowrap bg-[var(--background)] p-2 text-left";

  const lienStagiaire = (i: any) => (
    <Link href={`/sessions/${id}/stagiaire/${i.id}`} className="underline">
      {i.personnes?.nom} {i.personnes?.prenom}
    </Link>
  );

  const decision = (i: any) =>
    !i.decision ? (
      <span className="text-xs opacity-60">—</span>
    ) : (
      <span className={`text-xs font-medium ${i.decision === "apte" ? "text-green-600" : "text-red-600"}`}>
        {i.decision === "apte" ? "Apte" : "Non apte"}
        {!i.decision_validee_le && " (à valider)"}
      </span>
    );

  const boutonEnregistrer = (
    <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
      Enregistrer
    </button>
  );

  return (
    <main className="p-6">
      <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
      <h1 className="mt-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">
        Suivi pédagogique — {(s as any).types_formation?.code}
      </h1>
      <p className="mb-4 text-sm opacity-70">
        Référentiel : version « {(s as any).referentiels?.libelle ?? "?"} »
      </p>

      {chapitres.length === 0 ? (
        <p className="text-sm">
          Le référentiel de cette session est vide.{" "}
          <Link
            href={`/catalogue/${s.type_formation_id}/referentiel?version=${s.referentiel_id}`}
            className="underline"
          >
            Le compléter dans le catalogue
          </Link>
        </p>
      ) : stagiaires.length === 0 ? (
        <p className="text-sm opacity-70">Aucun stagiaire inscrit.</p>
      ) : (
        <>
          {/* Onglets */}
          <nav className="mb-4 flex gap-2 overflow-x-auto pb-1">
            <Link href={base} className={styleOnglet(!chapitreActif)}>Récapitulatif</Link>
            {chapitres.map((ch) => (
              <Link key={ch.id} href={`${base}?onglet=${ch.id}`} className={styleOnglet(ch.id === chapitreActif?.id)}>
                {ch.libelle}
              </Link>
            ))}
          </nav>

          {ok !== undefined && (
            <p className="mb-4 text-sm text-green-600">{ok} modification(s) enregistrée(s).</p>
          )}

          {!chapitreActif ? (
            /* ----- Récapitulatif ----- */
            <>
              <p className="mb-2 text-sm opacity-70">
                Clique sur un nom pour ouvrir la fiche du stagiaire : commentaires et décision finale.
              </p>
              <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
                <table className="border-collapse text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className={colonneNom}>Stagiaire</th>
                      {chapitres.map((ch) => (
                        <th key={ch.id} className="min-w-32 p-2 text-left align-bottom text-xs font-medium uppercase">
                          {ch.libelle}
                        </th>
                      ))}
                      <th className="p-2 text-left">Chapitres acquis</th>
                      <th className="p-2 text-left">Décision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stagiaires.map((i: any) => {
                      const statuts = chapitres.map((ch) => statutChapitre(ch, statutDe(i.id)));
                      const nbAcquis = statuts.filter((st) => st === "acquis").length;
                      return (
                        <tr key={i.id} className="border-b">
                          <td className={` ${colonneNom} font-medium`}>{lienStagiaire(i)}</td>
                          {statuts.map((st, index) => (
                            <td key={chapitres[index].id} className="p-2">{badge(st)}</td>
                          ))}
                          <td className={`p-2 font-medium ${nbAcquis === chapitres.length ? "text-green-600" : ""}`}>
                            {nbAcquis} / {chapitres.length}
                          </td>
                          <td className="p-2">{decision(i)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            /* ----- Grille d'un chapitre ----- */
            <form action={enregistrer} className="space-y-4">
              {boutonEnregistrer}
              <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
                <table className="border-collapse text-sm">
                  <thead>
                    <tr className="border-b">
                      <th rowSpan={2} className={colonneNom}>Stagiaire</th>
                      {chapitreActif.competences.map((co) => (
                        <th key={co.id} colSpan={co.objectifs.length + 1}
                          className="border-l p-2 text-left text-xs font-medium">
                          Compétence {co.numero} : {co.libelle}
                        </th>
                      ))}
                      <th rowSpan={2} className="border-l p-2 text-left">Chapitre</th>
                    </tr>
                    <tr className="border-b">
                      {chapitreActif.competences.map((co) => (
                        <Fragment key={co.id}>
                          {co.objectifs.map((ob, index) => (
                            <th key={ob.id} title={ob.libelle}
                              className={`cursor-help p-1 text-xs font-normal ${index === 0 ? "border-l" : ""}`}>
                              {ob.numero}
                            </th>
                          ))}
                          <th className={`p-1 text-xs ${co.objectifs.length === 0 ? "border-l" : ""}`}>Bilan</th>
                        </Fragment>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stagiaires.map((i: any) => {
                      const statutObjectif = statutDe(i.id);
                      return (
                        <tr key={i.id} className="border-b">
                          <td className={` ${colonneNom} font-medium`}>{lienStagiaire(i)}</td>
                          {chapitreActif.competences.map((co) => (
                            <Fragment key={co.id}>
                              {co.objectifs.map((ob, index) => {
                                const statut = statutObjectif(ob.id);
                                return (
                                  <td key={ob.id} className={`p-1 ${index === 0 ? "border-l" : ""}`}>
                                    <select
                                      name={`eval__${i.id}__${ob.id}`}
                                      defaultValue={statut}
                                      title={`Objectif ${ob.numero} : ${ob.libelle}`}
                                      className={`w-28 rounded-lg border px-1 py-1 text-xs border-[#d6dde9] ${COULEURS[statut]}`}
                                    >
                                      {Object.entries(STATUTS_EVAL).map(([valeur, libelle]) => (
                                        <option key={valeur} value={valeur}>{libelle}</option>
                                      ))}
                                    </select>
                                  </td>
                                );
                              })}
                              <td className={`p-1 ${co.objectifs.length === 0 ? "border-l" : ""}`}>
                                {badge(statutCompetence(co, statutObjectif))}
                              </td>
                            </Fragment>
                          ))}
                          <td className="border-l p-2">{badge(statutChapitre(chapitreActif, statutObjectif))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {boutonEnregistrer}

              {/* Légende */}
              <div className="rounded-[14px] border p-4 text-sm border-[#e3e8f1] bg-white">
                <p className="mb-2 font-medium uppercase">{chapitreActif.libelle}</p>
                {chapitreActif.competences.map((co) => (
                  <div key={co.id} className="mb-2">
                    <p className="font-medium">Compétence {co.numero} : {co.libelle}</p>
                    <ul className="pl-4">
                      {co.objectifs.map((ob) => (
                        <li key={ob.id}>Objectif {ob.numero} : {ob.libelle}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </form>
          )}
        </>
      )}
    </main>
  );
}