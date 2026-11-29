import { Fragment } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";

function nomComplet(p: any) {
  return p ? `${p.nom} ${p.prenom}` : "—";
}

function trier(liste: any[] | null | undefined) {
  return [...(liste ?? [])].sort(
    (a, b) => a.ordre - b.ordre || a.libelle.localeCompare(b.libelle)
  );
}

const COULEURS: Record<string, string> = {
  "": "",
  acquis: "bg-green-100 text-green-900",
  non_acquis: "bg-red-100 text-red-900",
};

export default async function FeuillePassage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; passageId: string }>;
  searchParams: Promise<{ ok?: string }>;
}) {
  const { id, passageId } = await params;
  const { ok } = await searchParams;
  const page = `/sessions/${id}/cas-concrets/${passageId}`;
  const supabase = await createClient();

  const { data: p } = await supabase
    .from("passages")
    .select(
      "*, cas_concrets(numero, titre, description, objectifs_cas(id, libelle, ordre, sous_objectifs_cas(id, libelle, ordre))), evaluateur_1:personnes!evaluateur_1_id(nom, prenom), evaluateur_2:personnes!evaluateur_2_id(nom, prenom), passage_stagiaires(id, rang, points_a_revoir, conseils, objectif_atteint, inscriptions(personnes(nom, prenom)))"
    )
    .eq("id", passageId)
    .eq("session_id", id)
    .single();
  if (!p) notFound();

  const c: any = p.cas_concrets;
  const objectifs = trier(c?.objectifs_cas).map((o: any) => ({ ...o, sous: trier(o.sous_objectifs_cas) }));
  const secouristes = [...(p.passage_stagiaires as any[])].sort((a, b) => a.rang - b.rang);

  const idsPS: string[] = secouristes.map((ps) => ps.id);
  const idsObjectifs: string[] = objectifs.map((o) => o.id);
  const idsSous: string[] = objectifs.flatMap((o) => o.sous.map((so: any) => so.id));

  const { data: resultatsData } = await supabase
    .from("resultats_cas")
    .select("passage_stagiaire_id, sous_objectif_cas_id, statut")
    .in("passage_stagiaire_id", idsPS);
  const resultats = new Map(
    (resultatsData ?? []).map((r: any) => [`${r.passage_stagiaire_id}__${r.sous_objectif_cas_id}`, r.statut])
  );

  const { data: observationsData } = await supabase
    .from("observations_cas")
    .select("passage_stagiaire_id, objectif_cas_id, texte")
    .in("passage_stagiaire_id", idsPS);
  const observations = new Map(
    (observationsData ?? []).map((o: any) => [`${o.passage_stagiaire_id}__${o.objectif_cas_id}`, o.texte])
  );

  const { data: s } = await supabase
    .from("sessions")
    .select("date_debut, date_fin")
    .eq("id", id)
    .single();

  const { data: affectations } = await supabase
    .from("affectations")
    .select("personne_id, personnes(nom, prenom)")
    .eq("session_id", id);

  // --- Actions ---

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();

    // État actuel, relu au moment d'enregistrer
    const { data: rAvant } = await supabase
      .from("resultats_cas")
      .select("passage_stagiaire_id, sous_objectif_cas_id, statut")
      .in("passage_stagiaire_id", idsPS);
    const resAvant = new Map(
      (rAvant ?? []).map((r: any) => [`${r.passage_stagiaire_id}__${r.sous_objectif_cas_id}`, r.statut])
    );
    const { data: oAvant } = await supabase
      .from("observations_cas")
      .select("passage_stagiaire_id, objectif_cas_id, texte")
      .in("passage_stagiaire_id", idsPS);
    const obsAvant = new Map(
      (oAvant ?? []).map((o: any) => [`${o.passage_stagiaire_id}__${o.objectif_cas_id}`, o.texte])
    );
    const { data: bAvant } = await supabase
      .from("passage_stagiaires")
      .select("id, points_a_revoir, conseils, objectif_atteint")
      .in("id", idsPS);
    const bilansAvant = new Map((bAvant ?? []).map((b: any) => [b.id, b]));

    const aUpserterRes: any[] = [];
    const aUpserterObs: any[] = [];
    let nbModifs = 0;

    for (const ps of idsPS) {
      // Sous-objectifs : vide / acquis / non acquis
      for (const so of idsSous) {
        const cle = `${ps}__${so}`;
        const valeur = String(formData.get(`res__${cle}`) ?? "");
        const avant = resAvant.get(cle) ?? "";
        if (valeur === avant) continue;
        nbModifs++;
        if (valeur === "") {
          const { error } = await supabase
            .from("resultats_cas")
            .delete()
            .eq("passage_stagiaire_id", ps)
            .eq("sous_objectif_cas_id", so);
          if (error) throw new Error(error.message);
        } else {
          aUpserterRes.push({ passage_stagiaire_id: ps, sous_objectif_cas_id: so, statut: valeur });
        }
      }

      // Observations par objectif
      for (const ob of idsObjectifs) {
        const cle = `${ps}__${ob}`;
        const texte = String(formData.get(`obs__${cle}`) ?? "").trim();
        const avant = obsAvant.get(cle) ?? "";
        if (texte === avant) continue;
        nbModifs++;
        if (texte === "") {
          const { error } = await supabase
            .from("observations_cas")
            .delete()
            .eq("passage_stagiaire_id", ps)
            .eq("objectif_cas_id", ob);
          if (error) throw new Error(error.message);
        } else {
          aUpserterObs.push({ passage_stagiaire_id: ps, objectif_cas_id: ob, texte });
        }
      }

      // Bilan individuel
      const revoir = String(formData.get(`revoir__${ps}`) ?? "").trim() || null;
      const conseils = String(formData.get(`conseils__${ps}`) ?? "").trim() || null;
      const choix = String(formData.get(`atteint__${ps}`) ?? "");
      const atteint = choix === "oui" ? true : choix === "non" ? false : null;
      const b: any = bilansAvant.get(ps);
      if (b && (b.points_a_revoir !== revoir || b.conseils !== conseils || b.objectif_atteint !== atteint)) {
        nbModifs++;
        const { error } = await supabase
          .from("passage_stagiaires")
          .update({ points_a_revoir: revoir, conseils, objectif_atteint: atteint })
          .eq("id", ps);
        if (error) throw new Error(error.message);
      }
    }

    if (aUpserterRes.length > 0) {
      const { error } = await supabase
        .from("resultats_cas")
        .upsert(aUpserterRes, { onConflict: "passage_stagiaire_id,sous_objectif_cas_id" });
      if (error) throw new Error(error.message);
    }
    if (aUpserterObs.length > 0) {
      const { error } = await supabase
        .from("observations_cas")
        .upsert(aUpserterObs, { onConflict: "passage_stagiaire_id,objectif_cas_id" });
      if (error) throw new Error(error.message);
    }

    redirect(`${page}?ok=${nbModifs}`);
  }

  async function modifierEntete(formData: FormData) {
    "use server";
    const ev1 = String(formData.get("evaluateur_1") ?? "");
    const ev2 = String(formData.get("evaluateur_2") ?? "");
    const supabase = await createClient();
    const { error } = await supabase
      .from("passages")
      .update({
        jour: String(formData.get("jour")),
        evaluateur_1_id: ev1 || null,
        evaluateur_2_id: ev2 || null,
      })
      .eq("id", passageId);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function supprimerPassage() {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.from("passages").delete().eq("id", passageId);
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}/cas-concrets`);
  }

  // --- Interface ---

  const choixFormateur = (nom: string, valeur: string | null) => (
    <select name={nom} defaultValue={valeur ?? ""} className="rounded-lg border px-2 py-1 text-sm border-[#d6dde9]">
      <option value="">—</option>
      {(affectations ?? []).map((a: any) => (
        <option key={a.personne_id} value={a.personne_id}>{nomComplet(a.personnes)}</option>
      ))}
    </select>
  );

  const zone = "w-full rounded-lg border px-2 py-1 text-xs border-[#d6dde9]";

  return (
    <main className="p-6">
      <Link href={`/sessions/${id}/cas-concrets`} className="text-sm font-semibold no-underline hover:underline">← Cas concrets</Link>

      {/* ----- En-tête de la feuille ----- */}
      <header className="my-4 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <h1 className="font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Cas concret n°{c?.numero} : {c?.titre}</h1>
        {c?.description && <p className="mt-2 whitespace-pre-line text-sm">{c.description}</p>}
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <p>
            <strong>Date :</strong> {dateFr(p.jour)}
            <br />
            <strong>Évaluateur 1 :</strong> {nomComplet((p as any).evaluateur_1)}
            <br />
            <strong>Évaluateur 2 :</strong> {nomComplet((p as any).evaluateur_2)}
          </p>
          <p>
            {secouristes.map((ps) => (
              <span key={ps.id}>
                <strong>Secouriste {ps.rang} :</strong> {nomComplet(ps.inscriptions?.personnes)}
                <br />
              </span>
            ))}
          </p>
        </div>

        <details className="mt-3 text-sm">
          <summary className="cursor-pointer underline">Modifier la date ou les évaluateurs</summary>
          <form action={modifierEntete} className="mt-2 flex flex-wrap items-center gap-2">
            <input name="jour" type="date" required defaultValue={p.jour}
              min={s?.date_debut} max={s?.date_fin} className="rounded-lg border px-2 py-1 text-sm border-[#d6dde9]" />
            {choixFormateur("evaluateur_1", p.evaluateur_1_id)}
            {choixFormateur("evaluateur_2", p.evaluateur_2_id)}
            <button className="rounded-lg border px-3 py-1 border-[#d6dde9]">Enregistrer</button>
          </form>
          <form action={supprimerPassage} className="mt-2">
            <button className="text-red-600 underline">Supprimer ce passage (et toutes ses notes)</button>
          </form>
        </details>
      </header>

      {ok !== undefined && (
        <p className="mb-4 text-sm text-green-600">{ok} modification(s) enregistrée(s).</p>
      )}

      {/* ----- Grille d'évaluation ----- */}
      <form action={enregistrer} className="space-y-6">
        <div className="overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b">
                <th className="p-2 text-left">Objectifs</th>
                {secouristes.map((ps) => (
                  <th key={ps.id} className="min-w-48 border-l p-2 text-left">
                    Secouriste {ps.rang}
                    <br />
                    <span className="font-normal">{nomComplet(ps.inscriptions?.personnes)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {objectifs.map((o, iO) => (
                <Fragment key={o.id}>
                  <tr className="border-b bg-black/5">
                    <td className="p-2 font-semibold">Objectif {iO + 1} : {o.libelle}</td>
                    {secouristes.map((ps) => (
                      <td key={ps.id} className="border-l p-1">
                        <input
                          name={`obs__${ps.id}__${o.id}`}
                          defaultValue={observations.get(`${ps.id}__${o.id}`) ?? ""}
                          placeholder="Observation"
                          className={zone}
                        />
                      </td>
                    ))}
                  </tr>
                  {o.sous.map((so: any, iS: number) => (
                    <tr key={so.id} className="border-b">
                      <td className="p-2 pl-6">{iO + 1}.{iS + 1} : {so.libelle}</td>
                      {secouristes.map((ps) => {
                        const valeur = resultats.get(`${ps.id}__${so.id}`) ?? "";
                        return (
                          <td key={ps.id} className="border-l p-1">
                            <select
                              name={`res__${ps.id}__${so.id}`}
                              defaultValue={valeur}
                              className={`w-full rounded-lg border px-1 py-1 text-xs border-[#d6dde9] ${COULEURS[valeur]}`}
                            >
                              <option value="">—</option>
                              <option value="acquis">Acquis</option>
                              <option value="non_acquis">Non acquis</option>
                            </select>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {/* ----- Bilan par secouriste ----- */}
        <div className="grid gap-4 md:grid-cols-2">
          {secouristes.map((ps) => (
            <section key={ps.id} className="space-y-2 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
              <p className="font-semibold">
                Secouriste {ps.rang} : {nomComplet(ps.inscriptions?.personnes)}
              </p>
              <label className="block">
                <span className="text-xs">Points à revoir</span>
                <textarea name={`revoir__${ps.id}`} rows={3} defaultValue={ps.points_a_revoir ?? ""} className={zone} />
              </label>
              <label className="block">
                <span className="text-xs">Conseils à l'apprenant</span>
                <textarea name={`conseils__${ps.id}`} rows={3} defaultValue={ps.conseils ?? ""} className={zone} />
              </label>
              <label className="flex items-center gap-2">
                <span className="text-sm font-medium">L'objectif est-il atteint ?</span>
                <select
                  name={`atteint__${ps.id}`}
                  defaultValue={ps.objectif_atteint === true ? "oui" : ps.objectif_atteint === false ? "non" : ""}
                  className="rounded-lg border px-2 py-1 text-sm border-[#d6dde9]"
                >
                  <option value="">—</option>
                  <option value="oui">Oui</option>
                  <option value="non">Non</option>
                </select>
              </label>
            </section>
          ))}
        </div>

        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Enregistrer la feuille
        </button>
      </form>
    </main>
  );
}