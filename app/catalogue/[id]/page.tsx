import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Transforme une case vide en "pas de valeur" au lieu de 0
function nombreOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : Number(texte);
}

export default async function ModifierFormation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: f } = await supabase
    .from("types_formation")
    .select("*")
    .eq("id", id)
    .single();

  if (!f) notFound();

  // Formations initiales qu'une formation continue peut renouveler
  const { data: initiales } = await supabase
    .from("types_formation")
    .select("id, code, libelle")
    .is("renouvelle_id", null)
    .neq("id", id)
    .order("code");

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const renouvelle = String(formData.get("renouvelle_id") ?? "");
    const { error } = await supabase
      .from("types_formation")
      .update({
        libelle: String(formData.get("libelle")),
        duree_heures: nombreOuVide(formData.get("duree_heures")),
        places_min: nombreOuVide(formData.get("places_min")),
        places_max: nombreOuVide(formData.get("places_max")),
        stagiaires_par_formateur: nombreOuVide(formData.get("stagiaires_par_formateur")),
        frequence_fc_mois: nombreOuVide(formData.get("frequence_fc_mois")),
        renouvelle_id: renouvelle || null,
        actif: formData.get("actif") === "on",
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    redirect("/catalogue");
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-lg p-6 lg:p-8">
      <Link href="/catalogue" className="text-sm font-semibold no-underline hover:underline">← Catalogue</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">{f.code}</h1>

      <div className="mb-6 flex flex-wrap gap-2">
        <Link href={`/catalogue/${id}/referentiel`} className="rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]">
          Référentiel (chapitres, compétences, objectifs) →
        </Link>
        <Link href={`/catalogue/${id}/cas-concrets`} className="rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]">
          Cas concrets →
        </Link>
      </div>

      <form action={enregistrer} className="space-y-4">
        <label className="block">
          <span className="text-sm">Libellé</span>
          <input name="libelle" required defaultValue={f.libelle} className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Durée (heures)</span>
          <input name="duree_heures" type="number" step="0.5" min="0"
            defaultValue={f.duree_heures ?? ""} className={champ} />
        </label>
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Places minimum</span>
            <input name="places_min" type="number" min="0"
              defaultValue={f.places_min ?? ""} className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Places maximum</span>
            <input name="places_max" type="number" min="0"
              defaultValue={f.places_max ?? ""} className={champ} />
          </label>
        </div>
        <label className="block">
          <span className="text-sm">Stagiaires maximum par formateur</span>
          <input name="stagiaires_par_formateur" type="number" min="1"
            defaultValue={f.stagiaires_par_formateur ?? ""} className={champ} />
        </label>

        <fieldset className="space-y-4 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
          <legend className="px-1 text-sm font-medium">Formation continue</legend>
          <label className="block">
            <span className="text-sm">Ce diplôme doit être renouvelé tous les… (mois, vide si jamais)</span>
            <input name="frequence_fc_mois" type="number" min="1"
              defaultValue={f.frequence_fc_mois ?? ""} className={champ} />
            <span className="text-xs opacity-70">À remplir sur la formation initiale (ex. PSE1), pas sur la FC.</span>
          </label>
          <label className="block">
            <span className="text-sm">Cette formation est une FC qui renouvelle…</span>
            <select name="renouvelle_id" defaultValue={f.renouvelle_id ?? ""} className={champ}>
              <option value="">— Rien (formation initiale)</option>
              {initiales?.map((i) => (
                <option key={i.id} value={i.id}>{i.code} — {i.libelle}</option>
              ))}
            </select>
          </label>
        </fieldset>

        <label className="flex items-center gap-2">
          <input name="actif" type="checkbox" defaultChecked={f.actif} />
          <span className="text-sm">Formation active</span>
        </label>
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Enregistrer
        </button>
      </form>
    </main>
  );
}