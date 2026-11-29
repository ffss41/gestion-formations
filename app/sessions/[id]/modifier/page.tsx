import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

export default async function ModifierSession({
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
    .select("*, types_formation(code, libelle)")
    .eq("id", id)
    .single();
  if (!s) notFound();
  const tf = (s as any).types_formation;

  const { count: nbFormateurs } = await supabase
    .from("affectations")
    .select("*", { count: "exact", head: true })
    .eq("session_id", id);

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const limite = texteOuVide(formData.get("limite_salle"));
    const { error } = await supabase
      .from("sessions")
      .update({
        date_debut: String(formData.get("date_debut")),
        date_fin: String(formData.get("date_fin")),
        horaires: texteOuVide(formData.get("horaires")),
        lieu: texteOuVide(formData.get("lieu")),
        limite_salle: limite ? Number(limite) : null,
        notes: texteOuVide(formData.get("notes")),
      })
      .eq("id", id);
    // 23514 = une règle de la base a été violée (fin avant début)
    if (error?.code === "23514") redirect(`/sessions/${id}/modifier?erreur=dates`);
    if (error) throw new Error(error.message);
    redirect(`/sessions/${id}`);
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-lg p-6 lg:p-8">
      <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Modifier la session</h1>

      {erreur === "dates" && (
        <p className="mb-4 text-sm text-red-600">
          La date de fin ne peut pas être avant la date de début.
        </p>
      )}

      {(nbFormateurs ?? 0) > 0 && (
        <p className="mb-4 rounded-[10px] border border-amber-500 p-3 text-sm text-amber-700">
          Si tu changes les dates, vérifie que les formateurs affectés sont toujours disponibles et
          habilités sur la nouvelle période : ce n'est pas revérifié automatiquement.
        </p>
      )}

      <form action={enregistrer} className="space-y-4">
        <div>
          <span className="text-sm">Formation</span>
          <p className="rounded-[10px] border px-3 py-2 opacity-70 border-[#d6dde9]">
            {tf?.code} — {tf?.libelle}
          </p>
          <p className="mt-1 text-xs opacity-70">
            La formation ne peut pas être changée. En cas d'erreur, annule cette session et crées-en une nouvelle.
          </p>
        </div>
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Date de début</span>
            <input name="date_debut" type="date" required defaultValue={s.date_debut} className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Date de fin</span>
            <input name="date_fin" type="date" required defaultValue={s.date_fin} className={champ} />
          </label>
        </div>
        <label className="block">
          <span className="text-sm">Horaires</span>
          <input name="horaires" defaultValue={s.horaires ?? ""} placeholder="ex. 9h-12h / 13h-17h" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Lieu</span>
          <input name="lieu" defaultValue={s.lieu ?? ""} className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Limite de la salle (optionnel)</span>
          <input name="limite_salle" type="number" min="1" defaultValue={s.limite_salle ?? ""} className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Notes (reprises dans les convocations)</span>
          <textarea name="notes" rows={4} defaultValue={s.notes ?? ""} className={champ} />
        </label>
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Enregistrer
        </button>
      </form>
    </main>
  );
}