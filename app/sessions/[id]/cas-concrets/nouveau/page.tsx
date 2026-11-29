import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function nomComplet(p: any) {
  return p ? `${p.nom} ${p.prenom}` : "—";
}

const MESSAGES: Record<string, string> = {
  secouriste: "Choisis au moins le secouriste 1.",
  doublon: "Un même stagiaire ne peut pas être choisi deux fois.",
};

export default async function NouveauPassage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { id } = await params;
  const { erreur } = await searchParams;
  const page = `/sessions/${id}/cas-concrets/nouveau`;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("id, date_debut, date_fin, referentiel_id, types_formation(code)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const { data: cas } = await supabase
    .from("cas_concrets")
    .select("id, numero, titre")
    .eq("referentiel_id", s.referentiel_id)
    .order("numero");

  const { data: affectations } = await supabase
    .from("affectations")
    .select("personne_id, personnes(nom, prenom)")
    .eq("session_id", id);

  const { data: inscriptionsData } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const stagiaires = (inscriptionsData ?? []).sort((a: any, b: any) =>
    nomComplet(a.personnes).localeCompare(nomComplet(b.personnes))
  );

  // Aujourd'hui si la session est en cours, sinon son premier jour
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const jourParDefaut =
    aujourdhui >= s.date_debut && aujourdhui <= s.date_fin ? aujourdhui : s.date_debut;

  async function creer(formData: FormData) {
    "use server";
    const secouristes = [1, 2, 3, 4]
      .map((rang) => String(formData.get(`secouriste_${rang}`) ?? ""))
      .filter((inscriptionId) => inscriptionId !== "");
    if (secouristes.length === 0) redirect(`${page}?erreur=secouriste`);
    if (new Set(secouristes).size !== secouristes.length) redirect(`${page}?erreur=doublon`);

    const ev1 = String(formData.get("evaluateur_1") ?? "");
    const ev2 = String(formData.get("evaluateur_2") ?? "");

    const supabase = await createClient();
    const { data: passage, error } = await supabase
      .from("passages")
      .insert({
        session_id: id,
        cas_concret_id: String(formData.get("cas_concret_id")),
        jour: String(formData.get("jour")),
        evaluateur_1_id: ev1 || null,
        evaluateur_2_id: ev2 || null,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    const { error: e2 } = await supabase.from("passage_stagiaires").insert(
      secouristes.map((inscriptionId, index) => ({
        passage_id: passage!.id,
        inscription_id: inscriptionId,
        rang: index + 1,
      }))
    );
    if (e2) throw new Error(e2.message);

    redirect(`/sessions/${id}/cas-concrets/${passage!.id}`);
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  const choixFormateur = (nom: string) => (
    <select name={nom} defaultValue="" className={champ}>
      <option value="">—</option>
      {(affectations ?? []).map((a: any) => (
        <option key={a.personne_id} value={a.personne_id}>{nomComplet(a.personnes)}</option>
      ))}
    </select>
  );

  return (
    <main className="max-w-2xl p-6 lg:p-8">
      <Link href={`/sessions/${id}/cas-concrets`} className="text-sm font-semibold no-underline hover:underline">← Cas concrets</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Nouveau passage</h1>

      {erreur && MESSAGES[erreur] && <p className="mb-4 text-sm text-red-600">{MESSAGES[erreur]}</p>}

      <form action={creer} className="space-y-4">
        <label className="block">
          <span className="text-sm">Cas concret</span>
          <select name="cas_concret_id" required className={champ}>
            {(cas ?? []).map((c) => (
              <option key={c.id} value={c.id}>n°{c.numero} — {c.titre}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm">Date</span>
          <input name="jour" type="date" required defaultValue={jourParDefaut}
            min={s.date_debut} max={s.date_fin} className={champ} />
        </label>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="text-sm">Évaluateur 1</span>
            {choixFormateur("evaluateur_1")}
          </label>
          <label className="block">
            <span className="text-sm">Évaluateur 2</span>
            {choixFormateur("evaluateur_2")}
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((rang) => (
            <label key={rang} className="block">
              <span className="text-sm">Secouriste {rang}{rang === 1 && " (obligatoire)"}</span>
              <select name={`secouriste_${rang}`} defaultValue="" className={champ}>
                <option value="">—</option>
                {stagiaires.map((i: any) => (
                  <option key={i.id} value={i.id}>{nomComplet(i.personnes)}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Créer et ouvrir la feuille
        </button>
      </form>
    </main>
  );
}