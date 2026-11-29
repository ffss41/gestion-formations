import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { calculerPlaces, dateFr } from "@/lib/sessions";
import { monRole, estGestionnaire } from "@/lib/roles";
import {
  ETATS,
  aujourdhui,
  calculerSituations,
  type EtatEcheance,
  type Formation,
} from "@/lib/echeances";

const FILTRES_ETAT: Record<string, { libelle: string; etats: EtatEcheance[] }> = {
  a_traiter: { libelle: "À traiter", etats: ["expire", "bientot"] },
  expire: { libelle: "Expirés", etats: ["expire"] },
  bientot: { libelle: "À renouveler bientôt", etats: ["bientot"] },
  a_jour: { libelle: "À jour", etats: ["a_jour"] },
  tous: { libelle: "Tous", etats: ["expire", "bientot", "a_jour"] },
};

const MESSAGES: Record<string, string> = {
  inscrit: "Inscription enregistrée.",
  complet: "Cette session est complète : ajoute un formateur ou choisis une autre session.",
};

export default async function Echeances({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string; diplome?: string; message?: string }>;
}) {
  const { etat, diplome, message } = await searchParams;
  const filtreEtat = etat && etat in FILTRES_ETAT ? etat : "a_traiter";
  const jour = aujourdhui();
  const supabase = await createClient();
  const gestionnaire = estGestionnaire(await monRole());

  // Adresse de cette page avec ses filtres, pour y revenir après une inscription
  const retour = `/echeances?etat=${filtreEtat}${diplome ? `&diplome=${diplome}` : ""}`;

  const { data: formationsData } = await supabase
    .from("types_formation")
    .select("id, code, libelle, renouvelle_id, frequence_fc_mois");
  const formations = new Map<string, Formation>(
    (formationsData ?? []).map((f: any) => [f.id, f])
  );
  const diplomesSuivis = (formationsData ?? [])
    .filter((f: any) => !f.renouvelle_id && f.frequence_fc_mois)
    .sort((a: any, b: any) => a.code.localeCompare(b.code));

  const { data: diplomesData } = await supabase
    .from("diplomes")
    .select("personne_id, type_formation_id, date_obtention, date_echeance, personnes(nom, prenom)");

  // Regroupe les diplômes par personne, puis calcule les situations
  const parPersonne = new Map<string, { personne: any; diplomes: any[] }>();
  for (const d of diplomesData ?? []) {
    const entree = parPersonne.get(d.personne_id) ?? { personne: (d as any).personnes, diplomes: [] };
    entree.diplomes.push(d);
    parPersonne.set(d.personne_id, entree);
  }

  const lignes = [...parPersonne.entries()].flatMap(([personneId, { personne, diplomes }]) =>
    calculerSituations(diplomes, formations).map((s) => ({ personneId, personne, ...s }))
  );

  const compteurs = {
    expire: lignes.filter((l) => l.etat === "expire").length,
    bientot: lignes.filter((l) => l.etat === "bientot").length,
    a_jour: lignes.filter((l) => l.etat === "a_jour").length,
  };

  const affichees = lignes
    .filter((l) => FILTRES_ETAT[filtreEtat].etats.includes(l.etat))
    .filter((l) => !diplome || l.formation.id === diplome)
    .sort((a, b) => a.echeance.localeCompare(b.echeance));

  // Prochaines sessions de formation continue, regroupées par diplôme renouvelé
  const { data: sessionsData } = await supabase
    .from("sessions")
    .select(
      "id, date_debut, date_fin, statut, limite_salle, types_formation(code, renouvelle_id, stagiaires_par_formateur, places_max), affectations(id), inscriptions(personne_id, statut)"
    )
    .gte("date_debut", jour)
    .in("statut", ["brouillon", "ouverte"])
    .order("date_debut");

  const sessionsFC = new Map<string, any[]>();
  for (const s of (sessionsData ?? []) as any[]) {
    const baseId = s.types_formation?.renouvelle_id;
    if (!baseId) continue;
    const inscrits = s.inscriptions.filter((i: any) => i.statut === "inscrit");
    const places = calculerPlaces(
      s.affectations.length,
      s.types_formation.stagiaires_par_formateur,
      s.types_formation.places_max,
      s.limite_salle
    );
    sessionsFC.set(baseId, [
      ...(sessionsFC.get(baseId) ?? []),
      {
        ...s,
        idsInscrits: new Set(inscrits.map((i: any) => i.personne_id)),
        restantes: places == null ? null : places - inscrits.length,
      },
    ]);
  }

  // --- Action : inscription rapide (réservée aux gestionnaires, la base le vérifie aussi) ---

  async function inscrire(formData: FormData) {
    "use server";
    const sessionId = String(formData.get("session_id"));
    const personneId = String(formData.get("personne_id"));
    const retourDemande = String(formData.get("retour") ?? "");
    const page = retourDemande.startsWith("/echeances") ? retourDemande : "/echeances";
    const supabase = await createClient();

    // Vérifie les places au moment de l'inscription
    const { data: s } = await supabase
      .from("sessions")
      .select("limite_salle, types_formation(stagiaires_par_formateur, places_max)")
      .eq("id", sessionId)
      .single();
    const { count: nbInscrits } = await supabase
      .from("inscriptions")
      .select("*", { count: "exact", head: true })
      .eq("session_id", sessionId)
      .eq("statut", "inscrit");
    const { count: nbFormateurs } = await supabase
      .from("affectations")
      .select("*", { count: "exact", head: true })
      .eq("session_id", sessionId);
    const tf: any = s?.types_formation;
    const places = calculerPlaces(
      nbFormateurs ?? 0,
      tf?.stagiaires_par_formateur,
      tf?.places_max,
      s?.limite_salle ?? null
    );
    if (places != null && (nbInscrits ?? 0) >= places) redirect(`${page}&message=complet`);

    const { error } = await supabase
      .from("inscriptions")
      .upsert(
        { session_id: sessionId, personne_id: personneId, statut: "inscrit" },
        { onConflict: "session_id,personne_id" }
      );
    if (error) throw new Error(error.message);
    redirect(`${page}&message=inscrit`);
  }

  const styleFiltre = (actif: boolean) =>
    `rounded-full px-3 py-1 text-sm font-semibold ${actif ? "bg-blue-700 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`;

  return (
    <main className="max-w-6xl p-6 lg:p-8">
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Formations continues</h1>

      {/* Compteurs */}
      <div className="mb-4 flex flex-wrap gap-3 text-sm">
        {(["expire", "bientot", "a_jour"] as const).map((e) => (
          <Link key={e} href={`/echeances?etat=${e}`} className={`rounded px-3 py-2 ${ETATS[e].couleur}`}>
            <strong>{compteurs[e]}</strong> {ETATS[e].libelle.toLowerCase()}
          </Link>
        ))}
      </div>

      {message && MESSAGES[message] && (
        <p className={`mb-4 text-sm ${message === "inscrit" ? "text-green-600" : "text-red-600"}`}>
          {MESSAGES[message]}
        </p>
      )}

      {/* Filtres */}
      <div className="mb-2 flex flex-wrap gap-2">
        {Object.entries(FILTRES_ETAT).map(([cle, f]) => (
          <Link key={cle} href={`/echeances?etat=${cle}${diplome ? `&diplome=${diplome}` : ""}`}
            className={styleFiltre(cle === filtreEtat)}>
            {f.libelle}
          </Link>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href={`/echeances?etat=${filtreEtat}`} className={styleFiltre(!diplome)}>Tous les diplômes</Link>
        {diplomesSuivis.map((f: any) => (
          <Link key={f.id} href={`/echeances?etat=${filtreEtat}&diplome=${f.id}`}
            className={styleFiltre(diplome === f.id)}>
            {f.code}
          </Link>
        ))}
      </div>

      {/* Tableau */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="p-2">Personne</th>
              <th className="p-2">Diplôme</th>
              <th className="p-2">Dernière validation</th>
              <th className="p-2">Échéance</th>
              <th className="p-2">État</th>
              <th className="p-2">Formation continue</th>
            </tr>
          </thead>
          <tbody>
            {affichees.map((l) => {
              const prochaines = sessionsFC.get(l.formation.id) ?? [];
              const dejaInscrit = prochaines.find((s) => s.idsInscrits.has(l.personneId));
              const disponibles = prochaines.filter((s) => s.restantes == null || s.restantes > 0);
              return (
                <tr key={`${l.personneId}-${l.formation.id}`} className="border-b">
                  <td className="p-2 font-medium">
                    {gestionnaire ? (
                      <Link href={`/personnes/${l.personneId}`} className="underline">
                        {l.personne?.nom} {l.personne?.prenom}
                      </Link>
                    ) : (
                      <>{l.personne?.nom} {l.personne?.prenom}</>
                    )}
                  </td>
                  <td className="p-2">{l.formation.code}</td>
                  <td className="p-2">{dateFr(l.derniereValidation)}</td>
                  <td className="p-2">{dateFr(l.echeance)}</td>
                  <td className="p-2">
                    <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${ETATS[l.etat].couleur}`}>
                      {ETATS[l.etat].libelle}
                    </span>
                  </td>
                  <td className="p-2">
                    {dejaInscrit ? (
                      <Link href={`/sessions/${dejaInscrit.id}`} className="text-xs text-green-600 underline">
                        Inscrit(e) · {dejaInscrit.types_formation.code} du {dateFr(dejaInscrit.date_debut)}
                      </Link>
                    ) : l.etat === "a_jour" || !gestionnaire ? (
                      <span className="text-xs opacity-50">—</span>
                    ) : disponibles.length === 0 ? (
                      <span className="text-xs opacity-70">Aucune session de FC à venir</span>
                    ) : (
                      <form action={inscrire} className="flex gap-2">
                        <input type="hidden" name="personne_id" value={l.personneId} />
                        <input type="hidden" name="retour" value={retour} />
                        <select name="session_id" className="rounded-lg border px-2 py-1 text-xs border-[#d6dde9]">
                          {disponibles.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.types_formation.code} du {dateFr(s.date_debut)}
                              {s.restantes != null && ` (${s.restantes} place${s.restantes > 1 ? "s" : ""})`}
                            </option>
                          ))}
                        </select>
                        <button className="rounded-lg bg-blue-700 px-3 py-1 text-xs text-white font-semibold">Inscrire</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {affichees.length === 0 && (
          <p className="mt-4 text-sm opacity-70">Aucune situation pour ce filtre.</p>
        )}
      </div>
    </main>
  );
}