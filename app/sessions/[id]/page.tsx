import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { STATUTS, calculerPlaces, dateFr } from "@/lib/sessions";

const MESSAGES: Record<string, string> = {
  complet: "La session est complète : ajoute un formateur ou augmente la limite de salle.",
  conflit: "Ce formateur est déjà affecté à une autre session sur ces dates.",
  referent: "Cette session a déjà un formateur référent.",
};

export default async function FicheSession({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { id } = await params;
  const { erreur } = await searchParams;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("*, types_formation(*)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const tf = s.types_formation;
  const debut = s.date_debut;
  const fin = s.date_fin;

  const { data: affectations } = await supabase
    .from("affectations")
    .select("id, role, personne_id, personnes(nom, prenom)")
    .eq("session_id", id);

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, statut, personne_id, personnes(nom, prenom)")
    .eq("session_id", id)
    .order("created_at");

  const { data: habilites } = await supabase
    .from("habilitations")
    .select("personne_id, date_validite, personnes(nom, prenom)")
    .eq("type_formation_id", s.type_formation_id);

  const { data: personnes } = await supabase
    .from("personnes")
    .select("id, nom, prenom")
    .order("nom")
    .order("prenom");

  const idsAffectes = new Set((affectations ?? []).map((a: any) => a.personne_id));
  const inscrits = (inscriptions ?? []).filter((i: any) => i.statut === "inscrit");
  const idsInscrits = new Set(inscrits.map((i: any) => i.personne_id));

  // Formateurs proposables : habilités, valides à la fin de la session, pas déjà affectés
  const formateursPossibles = (habilites ?? []).filter(
    (h: any) => (!h.date_validite || h.date_validite >= fin) && !idsAffectes.has(h.personne_id)
  );
  // Stagiaires proposables : ni déjà inscrits, ni formateurs de la session
  const stagiairesPossibles = (personnes ?? []).filter(
    (p: any) => !idsInscrits.has(p.id) && !idsAffectes.has(p.id)
  );

  const places = calculerPlaces(
    affectations?.length ?? 0,
    tf?.stagiaires_par_formateur,
    tf?.places_max,
    s.limite_salle
  );
  const depasse = places != null && inscrits.length > places;

  // --- Actions ---

  async function changerStatut(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("sessions")
      .update({ statut: String(formData.get("statut")) })
      .eq("id", id);
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  async function ajouterFormateur(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const personneId = String(formData.get("personne_id"));
    const role = String(formData.get("role"));

    if (role === "referent") {
      const { count } = await supabase
        .from("affectations")
        .select("*", { count: "exact", head: true })
        .eq("session_id", id)
        .eq("role", "referent");
      if ((count ?? 0) > 0) redirect(`/sessions/${id}?erreur=referent`);
    }

    // Autre session non annulée qui chevauche ces dates ?
    const { data: conflits } = await supabase
      .from("affectations")
      .select("id, sessions!inner(date_debut, date_fin, statut)")
      .eq("personne_id", personneId)
      .neq("session_id", id)
      .lte("sessions.date_debut", fin)
      .gte("sessions.date_fin", debut)
      .neq("sessions.statut", "annulee");
    if (conflits && conflits.length > 0) redirect(`/sessions/${id}?erreur=conflit`);

    const { error } = await supabase
      .from("affectations")
      .insert({ session_id: id, personne_id: personneId, role });
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  async function retirerFormateur(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("affectations")
      .delete()
      .eq("id", String(formData.get("affectation_id")))
      .eq("session_id", id);
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  async function inscrire(formData: FormData) {
    "use server";
    const supabase = await createClient();

    // Recompte au moment de l'inscription
    const { count: nbInscrits } = await supabase
      .from("inscriptions")
      .select("*", { count: "exact", head: true })
      .eq("session_id", id)
      .eq("statut", "inscrit");
    const { count: nbFormateurs } = await supabase
      .from("affectations")
      .select("*", { count: "exact", head: true })
      .eq("session_id", id);
    const placesActuelles = calculerPlaces(
      nbFormateurs ?? 0,
      tf?.stagiaires_par_formateur,
      tf?.places_max,
      s.limite_salle
    );
    if (placesActuelles != null && (nbInscrits ?? 0) >= placesActuelles) {
      redirect(`/sessions/${id}?erreur=complet`);
    }

    // Crée l'inscription, ou réactive une inscription annulée
    const { error } = await supabase
      .from("inscriptions")
      .upsert(
        { session_id: id, personne_id: String(formData.get("personne_id")), statut: "inscrit" },
        { onConflict: "session_id,personne_id" }
      );
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  async function desinscrire(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("inscriptions")
      .update({ statut: "annule" })
      .eq("id", String(formData.get("inscription_id")))
      .eq("session_id", id);
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  const champ = "w-full rounded border px-3 py-2";

  return (
    <main className="mx-auto max-w-3xl p-6">
      <Link href="/sessions" className="text-sm underline">← Sessions</Link>

      <div className="mt-4 flex items-start justify-between gap-4">
        <h1 className="text-2xl font-semibold">
          {tf?.code} — {dateFr(debut)}{fin !== debut && ` → ${dateFr(fin)}`}
        </h1>
        <Link href={`/sessions/${id}/modifier`} className="shrink-0 rounded border px-3 py-1 text-sm">
          Modifier
        </Link>
      </div>
      <p className="text-sm opacity-70">
        {tf?.libelle}
        {s.lieu && ` · ${s.lieu}`}
        {s.horaires && ` · ${s.horaires}`}
      </p>
      {s.notes && <p className="mt-2 whitespace-pre-line text-sm">{s.notes}</p>}

      {erreur && MESSAGES[erreur] && (
        <p className="mt-4 rounded border border-red-600 p-3 text-sm text-red-600">
          {MESSAGES[erreur]}
        </p>
      )}
      {depasse && (
        <p className="mt-4 rounded border border-red-600 p-3 text-sm text-red-600">
          Attention : {inscrits.length} inscrits pour {places} places. Ajoute un formateur ou
          désinscris des stagiaires.
        </p>
      )}
      {places == null && (
        <p className="mt-4 rounded border p-3 text-sm">
          Le ratio stagiaires par formateur n'est pas renseigné pour {tf?.code} dans le catalogue :
          les places ne peuvent pas être calculées.
        </p>
      )}

      {/* Statut */}
      <form action={changerStatut} className="mt-6 flex items-center gap-2">
        <span className="text-sm">Statut :</span>
        <select name="statut" defaultValue={s.statut} className="rounded border px-3 py-2">
          {Object.entries(STATUTS).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>{libelle}</option>
          ))}
        </select>
        <button className="rounded border px-4 py-2">Changer</button>
      </form>

      {/* Pendant la formation */}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/sessions/${id}/appel`} className="rounded bg-blue-700 px-4 py-2 text-white">
          Faire l'appel
        </Link>
        <Link href={`/sessions/${id}/grille`} className="rounded border px-4 py-2">
          Suivi pédagogique
        </Link>
        <Link href={`/sessions/${id}/cas-concrets`} className="rounded border px-4 py-2">
          Cas concrets
        </Link>
      </div>

      {/* Documents */}
      <div className="mt-4 rounded-lg border p-3">
        <p className="mb-2 text-sm font-medium">Documents</p>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={`/sessions/${id}/convocations`} className="rounded border px-3 py-1">Convocations</Link>
          <Link href={`/sessions/${id}/emargement`} className="rounded border px-3 py-1">Feuille d'émargement</Link>
          <Link href={`/sessions/${id}/proces-verbal`} className="rounded border px-3 py-1">Procès-verbal</Link>
        </div>
      </div>

      {/* Formateurs */}
      <h2 className="mb-2 mt-10 text-xl font-semibold">Formateurs ({affectations?.length ?? 0})</h2>
      <ul className="mb-4 divide-y rounded border">
        {(affectations ?? []).map((a: any) => (
          <li key={a.id} className="flex items-center justify-between p-2 text-sm">
            <span>
              {a.personnes?.nom} {a.personnes?.prenom}
              {a.role === "referent" && <strong> · référent</strong>}
            </span>
            <form action={retirerFormateur}>
              <input type="hidden" name="affectation_id" value={a.id} />
              <button className="text-red-600 underline">Retirer</button>
            </form>
          </li>
        ))}
        {affectations?.length === 0 && <li className="p-2 text-sm opacity-70">Aucun formateur.</li>}
      </ul>

      {formateursPossibles.length > 0 ? (
        <form action={ajouterFormateur} className="flex flex-wrap gap-2">
          <select name="personne_id" required className="flex-1 rounded border px-3 py-2">
            {formateursPossibles.map((h: any) => (
              <option key={h.personne_id} value={h.personne_id}>
                {h.personnes?.nom} {h.personnes?.prenom}
              </option>
            ))}
          </select>
          <select name="role" className="rounded border px-3 py-2">
            <option value="formateur">Formateur</option>
            <option value="referent">Référent</option>
          </select>
          <button className="rounded border px-4 py-2">Affecter</button>
        </form>
      ) : (
        <p className="text-sm opacity-70">
          Aucun autre formateur habilité et à jour pour {tf?.code}.
        </p>
      )}

      {/* Stagiaires */}
      <h2 className="mb-2 mt-10 text-xl font-semibold">
        Stagiaires ({inscrits.length} / {places ?? "?"})
      </h2>
      <ul className="mb-4 divide-y rounded border">
        {(inscriptions ?? []).map((i: any) => (
          <li key={i.id} className={`flex items-center justify-between p-2 text-sm ${i.statut === "annule" ? "opacity-50" : ""}`}>
            <span>
              {i.personnes?.nom} {i.personnes?.prenom}
              {i.statut === "annule" && " (désinscrit)"}
            </span>
            {i.statut === "inscrit" && (
              <form action={desinscrire}>
                <input type="hidden" name="inscription_id" value={i.id} />
                <button className="text-red-600 underline">Désinscrire</button>
              </form>
            )}
          </li>
        ))}
        {inscriptions?.length === 0 && <li className="p-2 text-sm opacity-70">Aucun stagiaire.</li>}
      </ul>

      <form action={inscrire} className="flex gap-2">
        <select name="personne_id" required className={champ}>
          {stagiairesPossibles.map((p: any) => (
            <option key={p.id} value={p.id}>{p.nom} {p.prenom}</option>
          ))}
        </select>
        <button className="rounded bg-blue-700 px-4 py-2 text-white">Inscrire</button>
      </form>
    </main>
  );
}