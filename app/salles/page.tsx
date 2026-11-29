import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import EnvoiPlan from "@/components/EnvoiPlan";

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

const MESSAGES: Record<string, { texte: string; erreur?: boolean }> = {
  creee: { texte: "Salle ajoutée. Tu peux maintenant lui ajouter un plan d'accès." },
  modifiee: { texte: "Modifications enregistrées." },
  supprimee: { texte: "Salle supprimée." },
  nom: { texte: "Une salle porte déjà ce nom.", erreur: true },
};

export default async function Salles({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const supabase = await createClient();

  const { data: sallesData } = await supabase
    .from("salles")
    .select("*")
    .order("actif", { ascending: false })
    .order("nom");

  // Adresse publique de chaque plan
  const salles = (sallesData ?? []).map((s: any) => ({
    ...s,
    planUrl: s.plan_chemin
      ? supabase.storage.from("plans-acces").getPublicUrl(s.plan_chemin).data.publicUrl
      : null,
  }));

  // --- Actions ---

  async function creer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.from("salles").insert({
      nom: String(formData.get("nom")).trim(),
      adresse: String(formData.get("adresse")).trim(),
      indications: texteOuVide(formData.get("indications")),
    });
    if (error?.code === "23505") redirect("/salles?message=nom");
    if (error) throw new Error(error.message);
    redirect("/salles?message=creee");
  }

  async function modifier(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("salles")
      .update({
        nom: String(formData.get("nom")).trim(),
        adresse: String(formData.get("adresse")).trim(),
        indications: texteOuVide(formData.get("indications")),
        actif: formData.get("actif") === "on",
      })
      .eq("id", String(formData.get("salle_id")));
    if (error?.code === "23505") redirect("/salles?message=nom");
    if (error) throw new Error(error.message);
    redirect("/salles?message=modifiee");
  }

  async function retirerPlan(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const salleId = String(formData.get("salle_id"));
    const chemin = String(formData.get("plan_chemin") ?? "");
    const { error } = await supabase.from("salles").update({ plan_chemin: null }).eq("id", salleId);
    if (error) throw new Error(error.message);
    if (chemin) await supabase.storage.from("plans-acces").remove([chemin]);
    redirect("/salles?message=modifiee");
  }

  async function supprimer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const salleId = String(formData.get("salle_id"));
    const chemin = String(formData.get("plan_chemin") ?? "");
    const { error } = await supabase.from("salles").delete().eq("id", salleId);
    if (error) throw new Error(error.message);
    if (chemin) await supabase.storage.from("plans-acces").remove([chemin]);
    redirect("/salles?message=supprimee");
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]";
  const infoMessage = message ? MESSAGES[message] : undefined;

  return (
    <main className="mx-auto max-w-5xl px-10 py-8">
      <h1 className="text-3xl">Salles de formation</h1>
      <p className="mb-6 text-sm text-slate-500">
        L'adresse, les indications et le plan d'accès de chaque salle sont repris sur les convocations.
      </p>

      {infoMessage && (
        <p className={`mb-4 text-sm ${infoMessage.erreur ? "text-red-600" : "text-green-700"}`}>
          {infoMessage.texte}
        </p>
      )}

      {/* ----- Liste des salles ----- */}
      <div className="space-y-4">
        {salles.map((s) => (
          <section key={s.id} className={`rounded-xl border p-5 ${s.actif ? "" : "opacity-60"}`}>
            <div className="grid gap-5 md:grid-cols-[1fr_280px]">
              <div className="space-y-1">
                <h2 className="font-titre text-[21px] font-bold text-[#1a2e5c]">
                  {s.nom}
                  {!s.actif && <span className="ml-2 text-sm font-normal text-slate-500">(inactive)</span>}
                </h2>
                <p className="whitespace-pre-line text-sm">{s.adresse}</p>
                {s.indications && (
                  <p className="whitespace-pre-line text-sm text-slate-600">{s.indications}</p>
                )}
              </div>

              <div className="space-y-2">
                {s.planUrl ? (
                  <img
                    src={s.planUrl}
                    alt={`Plan d'accès — ${s.nom}`}
                    className="w-full rounded-[10px] border object-contain border-[#d6dde9]"
                  />
                ) : (
                  <p className="rounded-[10px] border border-dashed p-6 text-center text-sm text-slate-500">
                    Aucun plan d'accès
                  </p>
                )}
                <div className="flex flex-wrap items-start gap-3">
                  <EnvoiPlan salleId={s.id} cheminActuel={s.plan_chemin} />
                  {s.plan_chemin && (
                    <form action={retirerPlan}>
                      <input type="hidden" name="salle_id" value={s.id} />
                      <input type="hidden" name="plan_chemin" value={s.plan_chemin} />
                      <button className="py-2 text-sm text-red-600 underline">Retirer le plan</button>
                    </form>
                  )}
                </div>
              </div>
            </div>

            <details className="mt-4 text-sm">
              <summary className="underline">Modifier ou supprimer</summary>
              <form action={modifier} className="mt-3 space-y-3">
                <input type="hidden" name="salle_id" value={s.id} />
                <label className="block">
                  <span className="text-xs font-medium">Nom</span>
                  <input name="nom" required defaultValue={s.nom} className={champ} />
                </label>
                <label className="block">
                  <span className="text-xs font-medium">Adresse</span>
                  <textarea name="adresse" required rows={2} defaultValue={s.adresse} className={champ} />
                </label>
                <label className="block">
                  <span className="text-xs font-medium">Indications d'accès (facultatif)</span>
                  <textarea name="indications" rows={2} defaultValue={s.indications ?? ""} className={champ} />
                </label>
                <label className="flex items-center gap-2">
                  <input name="actif" type="checkbox" defaultChecked={s.actif} />
                  <span>Salle active (proposée pour les convocations)</span>
                </label>
                <button className="rounded-[10px] bg-blue-700 px-4 py-2 font-semibold text-white">Enregistrer</button>
              </form>
              <form action={supprimer} className="mt-3">
                <input type="hidden" name="salle_id" value={s.id} />
                <input type="hidden" name="plan_chemin" value={s.plan_chemin ?? ""} />
                <button className="text-red-600 underline">Supprimer cette salle</button>
              </form>
            </details>
          </section>
        ))}
        {salles.length === 0 && <p className="text-sm text-slate-500">Aucune salle pour l'instant.</p>}
      </div>

      {/* ----- Nouvelle salle ----- */}
      <form action={creer} className="mt-8 space-y-3 rounded-xl border p-5">
        <h2 className="font-titre text-[21px] font-bold text-[#1a2e5c]">Nouvelle salle</h2>
        <label className="block">
          <span className="text-xs font-medium">Nom</span>
          <input name="nom" required placeholder="ex. Local FFSS Blois" className={champ} />
        </label>
        <label className="block">
          <span className="text-xs font-medium">Adresse</span>
          <textarea name="adresse" required rows={2} placeholder={"N° et rue\nCode postal Ville"} className={champ} />
        </label>
        <label className="block">
          <span className="text-xs font-medium">Indications d'accès (facultatif)</span>
          <textarea name="indications" rows={2} placeholder="ex. Parking derrière le bâtiment, entrée par la porte B, 1er étage." className={champ} />
        </label>
        <button className="rounded-[10px] bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Ajouter la salle</button>
      </form>
    </main>
  );
}