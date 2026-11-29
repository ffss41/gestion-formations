import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  ETATS,
  ajouterMois,
  aujourdhui,
  calculerSituations,
  frequencePour,
  type Formation,
} from "@/lib/echeances";

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

function dateFr(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "—";
}

const MESSAGES_ERREUR: Record<string, string> = {
  doublon: "Une autre personne a déjà ces nom, prénom et date de naissance.",
  habilitation: "Cette personne a déjà une habilitation pour cette formation.",
};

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

  const { data: formationsData } = await supabase
    .from("types_formation")
    .select("id, code, libelle, renouvelle_id, frequence_fc_mois, actif")
    .order("code");
  const formations = new Map<string, Formation>(
    (formationsData ?? []).map((f: any) => [f.id, f])
  );
  const formationsActives = (formationsData ?? []).filter((f: any) => f.actif);

  const { data: habilitations } = await supabase
    .from("habilitations")
    .select("id, date_obtention, date_validite, types_formation(code, libelle)")
    .eq("personne_id", id);

  const { data: diplomesData } = await supabase
    .from("diplomes")
    .select("id, type_formation_id, date_obtention, date_echeance, inscription_id")
    .eq("personne_id", id)
    .order("date_obtention", { ascending: false });
  const diplomes = diplomesData ?? [];
  const situations = calculerSituations(diplomes, formations);

  const jour = aujourdhui();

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

  async function ajouterDiplome(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const typeId = String(formData.get("type_formation_id"));
    const dateObtention = String(formData.get("date_obtention"));

    // Recharge les formations pour calculer l'échéance
    const { data } = await supabase
      .from("types_formation")
      .select("id, code, libelle, renouvelle_id, frequence_fc_mois");
    const toutes = new Map<string, Formation>((data ?? []).map((f: any) => [f.id, f]));
    const frequence = frequencePour(typeId, toutes);

    const { error } = await supabase.from("diplomes").insert({
      personne_id: id,
      type_formation_id: typeId,
      date_obtention: dateObtention,
      date_echeance: frequence ? ajouterMois(dateObtention, frequence) : null,
    });
    if (error) throw new Error(error.message);
    redirect(`/personnes/${id}`);
  }

  async function supprimerDiplome(formData: FormData) {
    "use server";
    const supabase = await createClient();
    // Seuls les diplômes saisis à la main (sans session) peuvent être supprimés ici
    const { error } = await supabase
      .from("diplomes")
      .delete()
      .eq("id", String(formData.get("diplome_id")))
      .eq("personne_id", id)
      .is("inscription_id", null);
    if (error) throw new Error(error.message);
    redirect(`/personnes/${id}`);
  }

  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-2xl p-6 lg:p-8">
      <Link href="/personnes" className="text-sm font-semibold no-underline hover:underline">← Personnes</Link>
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">{p.nom} {p.prenom}</h1>

      {ok && <p className="mb-4 text-sm text-green-600">Modifications enregistrées.</p>}
      {erreur && MESSAGES_ERREUR[erreur] && (
        <p className="mb-4 text-sm text-red-600">{MESSAGES_ERREUR[erreur]}</p>
      )}

      {/* ----- Informations ----- */}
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
        <button type="submit" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
          Enregistrer
        </button>
      </form>

      {/* ----- Formations continues ----- */}
      <h2 className="mb-2 mt-10 font-titre text-[21px] font-bold text-[#1a2e5c]">Formations continues</h2>
      {situations.length === 0 ? (
        <p className="text-sm opacity-70">Aucun diplôme soumis à formation continue.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Diplôme</th>
                <th className="p-2">Dernière validation</th>
                <th className="p-2">Échéance</th>
                <th className="p-2">État</th>
              </tr>
            </thead>
            <tbody>
              {situations.map((s) => (
                <tr key={s.formation.id} className="border-b">
                  <td className="p-2 font-medium">{s.formation.code}</td>
                  <td className="p-2">{dateFr(s.derniereValidation)}</td>
                  <td className="p-2">{dateFr(s.echeance)}</td>
                  <td className="p-2">
                    <span className={`rounded px-2 py-0.5 text-xs ${ETATS[s.etat].couleur}`}>
                      {ETATS[s.etat].libelle}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ----- Diplômes ----- */}
      <h2 className="mb-2 mt-10 font-titre text-[21px] font-bold text-[#1a2e5c]">Diplômes</h2>
      {diplomes.length > 0 ? (
        <div className="mb-6 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Formation</th>
                <th className="p-2">Obtenu le</th>
                <th className="p-2">Échéance</th>
                <th className="p-2">Origine</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {diplomes.map((d: any) => (
                <tr key={d.id} className="border-b">
                  <td className="p-2 font-medium">{formations.get(d.type_formation_id)?.code}</td>
                  <td className="p-2">{dateFr(d.date_obtention)}</td>
                  <td className="p-2">{dateFr(d.date_echeance)}</td>
                  <td className="p-2 text-xs opacity-70">{d.inscription_id ? "Session" : "Saisie manuelle"}</td>
                  <td className="p-2 text-right">
                    {!d.inscription_id && (
                      <form action={supprimerDiplome}>
                        <input type="hidden" name="diplome_id" value={d.id} />
                        <button className="text-sm text-red-600 underline">Supprimer</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mb-6 text-sm opacity-70">Aucun diplôme enregistré.</p>
      )}

      <form action={ajouterDiplome} className="space-y-3 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <p className="font-medium">Ajouter un diplôme obtenu hors du logiciel</p>
        <select name="type_formation_id" required className={champ}>
          {formationsActives.map((f: any) => (
            <option key={f.id} value={f.id}>{f.code} — {f.libelle}</option>
          ))}
        </select>
        <label className="block">
          <span className="text-sm">Date d'obtention (ou de la dernière formation continue)</span>
          <input name="date_obtention" type="date" required max={jour} className={champ} />
        </label>
        <p className="text-xs opacity-70">L'échéance est calculée automatiquement à partir du catalogue.</p>
        <button type="submit" className="rounded-[10px] border px-4 py-2 border-[#d6dde9]">Ajouter</button>
      </form>

      {/* ----- Habilitations ----- */}
      <h2 className="mb-2 mt-10 font-titre text-[21px] font-bold text-[#1a2e5c]">Habilitations de formateur</h2>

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
                const expiree = h.date_validite && h.date_validite < jour;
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

      <form action={ajouterHabilitation} className="space-y-3 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <p className="font-medium">Ajouter une habilitation</p>
        <select name="type_formation_id" required className={champ}>
          {formationsActives.map((f: any) => (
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
        <button type="submit" className="rounded-[10px] border px-4 py-2 border-[#d6dde9]">Ajouter</button>
      </form>
    </main>
  );
}