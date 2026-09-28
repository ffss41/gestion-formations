import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

   export default async function Competences({
     params,
     searchParams,
   }: {
     params: Promise<{ id: string }>;
     searchParams: Promise<{ erreur?: string }>;
   }) {
     const { id } = await params;
     const { erreur } = await searchParams;
  const page = `/catalogue/${id}/competences`;
  const supabase = await createClient();

  const { data: f } = await supabase
    .from("types_formation")
    .select("code, libelle")
    .eq("id", id)
    .single();
  if (!f) notFound();

  const { data: competences } = await supabase
    .from("competences")
    .select("id, libelle")
    .eq("type_formation_id", id)
    .order("ordre")
    .order("libelle");
  const liste = competences ?? [];

  // --- Actions ---

  async function ajouter(formData: FormData) {
    "use server";
    // Une compétence par ligne, lignes vides ignorées
    const lignes = String(formData.get("libelles") ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "");
    if (lignes.length === 0) redirect(page);

    const supabase = await createClient();
    const { count } = await supabase
      .from("competences")
      .select("*", { count: "exact", head: true })
      .eq("type_formation_id", id);

    const { error } = await supabase.from("competences").insert(
      lignes.map((libelle, index) => ({
        type_formation_id: id,
        libelle,
        ordre: (count ?? 0) + index + 1,
      }))
    );
       // 23503 = la compétence est utilisée dans des évaluations
    if (error?.code === "23503") redirect(`${page}?erreur=evaluee`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function deplacer(formData: FormData) {
    "use server";
    const competenceId = String(formData.get("competence_id"));
    const sens = String(formData.get("sens"));
    const supabase = await createClient();

    const { data } = await supabase
      .from("competences")
      .select("id, type_formation_id, libelle")
      .eq("type_formation_id", id)
      .order("ordre")
      .order("libelle");
    const ordre = data ?? [];

    const i = ordre.findIndex((c) => c.id === competenceId);
    const j = sens === "haut" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ordre.length) redirect(page);

    // Échange les deux compétences puis renumérote toute la liste
    [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
    const { error } = await supabase
      .from("competences")
      .upsert(ordre.map((c, index) => ({ ...c, ordre: index + 1 })));
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function supprimer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("competences")
      .delete()
      .eq("id", String(formData.get("competence_id")))
      .eq("type_formation_id", id);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <Link href={`/catalogue/${id}`} className="text-sm underline">← {f.code}</Link>
      <h1 className="mt-4 text-2xl font-semibold">Compétences — {f.code}</h1>
      <p className="mb-6 text-sm opacity-70">{f.libelle}</p>
         {erreur === "evaluee" && (
     <p className="mb-4 text-sm text-red-600">
       Cette compétence a déjà été évaluée pour des stagiaires : elle ne peut plus être supprimée.
     </p>
   )}

      <ol className="mb-8 divide-y rounded border">
        {liste.map((c, index) => (
          <li key={c.id} className="flex items-center gap-2 p-2 text-sm">
            <span className="w-6 text-right opacity-70">{index + 1}.</span>
            <span className="flex-1">{c.libelle}</span>
            <form action={deplacer}>
              <input type="hidden" name="competence_id" value={c.id} />
              <input type="hidden" name="sens" value="haut" />
              <button disabled={index === 0} className="px-2 disabled:opacity-20" aria-label="Monter">↑</button>
            </form>
            <form action={deplacer}>
              <input type="hidden" name="competence_id" value={c.id} />
              <input type="hidden" name="sens" value="bas" />
              <button disabled={index === liste.length - 1} className="px-2 disabled:opacity-20" aria-label="Descendre">↓</button>
            </form>
            <form action={supprimer}>
              <input type="hidden" name="competence_id" value={c.id} />
              <button className="px-2 text-red-600 underline">Supprimer</button>
            </form>
          </li>
        ))}
        {liste.length === 0 && (
          <li className="p-2 text-sm opacity-70">Aucune compétence pour l'instant.</li>
        )}
      </ol>

      <form action={ajouter} className="space-y-3 rounded-lg border p-4">
        <p className="font-medium">Ajouter des compétences</p>
        <p className="text-sm opacity-70">Une compétence par ligne. Elles seront ajoutées à la fin de la liste.</p>
        <textarea
          name="libelles"
          rows={6}
          placeholder={"Protection\nAlerte\nHémorragie externe\n…"}
          className="w-full rounded border px-3 py-2"
        />
        <button type="submit" className="rounded bg-blue-700 px-4 py-2 text-white">Ajouter</button>
      </form>
    </main>
  );
}