import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function NouvelleFormation({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { erreur } = await searchParams;
  const supabase = await createClient();
  const { data: formations } = await supabase
    .from("types_formation")
    .select("id, code, libelle")
    .is("renouvelle_id", null)
    .order("code");

  async function creer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const renouvelle = String(formData.get("renouvelle_id") ?? "");
    const { data: creee, error } = await supabase
      .from("types_formation")
      .insert({
        code: String(formData.get("code")).trim().toUpperCase(),
        libelle: String(formData.get("libelle")).trim(),
        renouvelle_id: renouvelle || null,
      })
      .select("id")
      .single();
    // 23505 = ce code existe déjà
    if (error?.code === "23505") redirect("/catalogue/nouvelle?erreur=code");
    if (error) throw new Error(error.message);
    redirect(`/catalogue/${creee!.id}`);
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-lg p-6 lg:p-8">
      <Link href="/catalogue" className="text-sm font-semibold no-underline hover:underline">← Catalogue</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Nouvelle formation</h1>

      {erreur === "code" && (
        <p className="mb-4 text-sm text-red-600">Une formation avec ce code existe déjà.</p>
      )}

      <form action={creer} className="space-y-4">
        <label className="block">
          <span className="text-sm">Code (court, ex. FC PSE1)</span>
          <input name="code" required className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Libellé</span>
          <input name="libelle" required className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Formation continue qui renouvelle le diplôme…</span>
          <select name="renouvelle_id" defaultValue="" className={champ}>
            <option value="">— Aucun (formation initiale)</option>
            {formations?.map((f) => (
              <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Créer puis compléter
        </button>
      </form>
    </main>
  );
}