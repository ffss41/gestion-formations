import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

export default async function NouvelleSession({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { erreur } = await searchParams;
  const supabase = await createClient();
  const { data: formations } = await supabase
    .from("types_formation")
    .select("id, code, libelle")
    .eq("actif", true)
    .order("code");

  async function creer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const limite = texteOuVide(formData.get("limite_salle"));
    const { data: creee, error } = await supabase.from("sessions").insert({
      type_formation_id: String(formData.get("type_formation_id")),
      date_debut: String(formData.get("date_debut")),
      date_fin: String(formData.get("date_fin")),
      horaires: texteOuVide(formData.get("horaires")),
      lieu: texteOuVide(formData.get("lieu")),
      limite_salle: limite ? Number(limite) : null,
      notes: texteOuVide(formData.get("notes")),
     }).select("id").single();
    // 23514 = une règle de la base a été violée (fin avant début)
    if (error?.code === "23514") redirect("/sessions/nouvelle?erreur=dates");
    if (error) throw new Error(error.message);
   redirect(`/sessions/${creee!.id}`);
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-lg p-6 lg:p-8">
      <Link href="/sessions" className="text-sm font-semibold no-underline hover:underline">← Sessions</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Nouvelle session</h1>

      {erreur === "dates" && (
        <p className="mb-4 text-sm text-red-600">
          La date de fin ne peut pas être avant la date de début.
        </p>
      )}

      <form action={creer} className="space-y-4">
        <label className="block">
          <span className="text-sm">Formation</span>
          <select name="type_formation_id" required className={champ}>
            {formations?.map((f) => (
              <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>
            ))}
          </select>
        </label>
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Date de début</span>
            <input name="date_debut" type="date" required className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Date de fin</span>
            <input name="date_fin" type="date" required className={champ} />
          </label>
        </div>
        <label className="block">
          <span className="text-sm">Horaires</span>
          <input name="horaires" placeholder="ex. 9h-12h / 13h-17h" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Lieu</span>
          <input name="lieu" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Limite de la salle (optionnel)</span>
          <input name="limite_salle" type="number" min="1" className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Notes</span>
          <textarea name="notes" rows={3} className={champ} />
        </label>
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Créer la session
        </button>
      </form>
    </main>
  );
}