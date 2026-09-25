import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

function dateFr(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "—";
}

export default async function FichePersonne({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string; ok?: string }>;
}) {
  const { id } = await params;
  const { erreur, ok } = await searchParams;
  const supabase = await createClient();

  const { data: p } = await supabase.from("personnes").select("*").eq("id", id).single();
  if (!p) notFound();

  const { data: habilitations } = await supabase
    .from("habilitations")
    .select("id, date_obtention, date_validite, types_formation(code, libelle)")
    .eq("personne_id", id);

  const { data: formations } = await supabase
    .from("types_formation")
    .select("id, code, libelle")
    .eq("actif", true)
    .order("code");

  const aujourdhui = new Date().toISOString().slice(0, 10);

  // --- Actions ---

  async function enregistrer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("personnes")
      .update({
        nom: String(formData.get("nom")).trim().toUpperCase(),
        prenom: String(formData.get("prenom")).trim(),
        date_naissance: texteOuVide(formData.get("date_naissance")),
        email: texteOuVide(formData.get("email")),
        telephone: texteOuVide(formData.get("telephone")),
      })
      .eq("id", id);
    if (error?.code === "23505") redirect(`/personnes/${id}?erreur=doublon`);
    if (error) throw new Error(error.message);
    redirect(`/personnes/${id}?ok=1`);
  }

  async function ajouterHabilitation(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.from("habilitations").insert({
      personne_id: id,
      type_formation_id: String(formData.get("type_formation_id")),
      date_obtention: texteOuVide(formData.get("date_obtention")),
      date_validite: texteOuVide(formData.get("date_validite")),
    });
    if (error?.code === "23505") redirect(`/personnes/${id}?erreur=habilitation`);
    if (error) throw new Error(error.message);
    redirect(`/personnes/${id}`);
  }

  async function retirerHabilitation(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase
      .from("habilitations")
      .delete()
      .eq("id", String(formData.get("habilitation_id")))
      .eq("personne_id", id);
    if (error) throw new Error(error.message);
    redirect(`/personnes/${id}`);
  }

  const champ = "w-full rounded border px-3 py-2";

  return (
    <main className="mx-auto max-w-2xl p-6">
      <Link href="/personnes" className="text-sm underline">← Personnes</Link>
      <h1 className="my-4 text-2xl font-semibold">{p.nom} {p.prenom}</h1>

      {ok && <p className="mb-4 text-sm text-green-600">Modifications enregistrées.</p>}
      {erreur === "doublon" && (
        <p className="mb-4 text-sm text-red-600">
          Une autre personne a déjà ces nom, prénom et date de naissance.
        </p>
      )}
      {erreur === "habilitation" && (
        <p className="mb-4 text-sm text-red-600">
          Cette personne a déjà une habilitation pour cette formation.
        </p>
      )}

      {/* Informations */}
      <form action={enregistrer} className="space-y-4">
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Nom</span>
            <input name="nom" required defaultValue={p.nom} className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Prénom</span>
            <input name="prenom" required defaultValue={p.prenom} className={champ} />
          </label>
        </div>
        <label className="block">
          <span className="text-sm">Date de naissance</span>
          <input name="date_naissance" type="date" defaultValue={p.date_naissance ?? ""} className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">E-mail</span>
          <input name="email" type="email" defaultValue={p.email ?? ""} className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Téléphone</span>
          <input name="telephone" type="tel" defaultValue={p.telephone ?? ""} className={champ} />
        </label>
        <button type="submit" className="rounded bg-blue-700 px-4 py-2 text-white">
          Enregistrer
        </button>
      </form>

      {/* Habilitations */}
      <h2 className="mb-2 mt-10 text-xl font-semibold">Habilitations de formateur</h2>

      {habilitations && habilitations.length > 0 ? (
        <div className="mb-6 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Formation</th>
                <th className="p-2">Obtenue le</th>
                <th className="p-2">Valide jusqu'au</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {habilitations.map((h: any) => {
                const expiree = h.date_validite && h.date_validite < aujourdhui;
                return (
                  <tr key={h.id} className="border-b">
                    <td className="p-2 font-medium">{h.types_formation?.code}</td>
                    <td className="p-2">{dateFr(h.date_obtention)}</td>
                    <td className={`p-2 ${expiree ? "font-semibold text-red-600" : ""}`}>
                      {dateFr(h.date_validite)} {expiree && "(expirée)"}
                    </td>
                    <td className="p-2 text-right">
                      <form action={retirerHabilitation}>
                        <input type="hidden" name="habilitation_id" value={h.id} />
                        <button className="text-sm text-red-600 underline">Retirer</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mb-6 text-sm opacity-70">Aucune habilitation : cette personne n'est pas formateur.</p>
      )}

      <form action={ajouterHabilitation} className="space-y-3 rounded-lg border p-4">
        <p className="font-medium">Ajouter une habilitation</p>
        <select name="type_formation_id" required className={champ}>
          {formations?.map((f) => (
            <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>
          ))}
        </select>
        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm">Obtenue le</span>
            <input name="date_obtention" type="date" className={champ} />
          </label>
          <label className="block flex-1">
            <span className="text-sm">Valide jusqu'au</span>
            <input name="date_validite" type="date" className={champ} />
          </label>
        </div>
        <button type="submit" className="rounded border px-4 py-2">Ajouter</button>
      </form>
    </main>
  );
}