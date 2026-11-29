import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Niveaux modifiables et colonne qui pointe vers le parent
const NIVEAUX = {
  objectifs_cas: "cas_concret_id",
  sous_objectifs_cas: "objectif_cas_id",
} as const;
type Niveau = keyof typeof NIVEAUX;

function estNiveau(valeur: string): valeur is Niveau {
  return valeur in NIVEAUX;
}

function trier<T extends { ordre: number; libelle: string }>(liste: T[] | null | undefined) {
  return [...(liste ?? [])].sort(
    (a, b) => a.ordre - b.ordre || a.libelle.localeCompare(b.libelle)
  );
}

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

// Lit un bloc de texte : une ligne = un objectif, une ligne avec un tiret = un sous-objectif
function analyserStructure(texte: string) {
  const objectifs: { libelle: string; sous: string[] }[] = [];
  for (const brute of texte.split("\n")) {
    const ligne = brute.trim();
    if (!ligne) continue;
    if (/^[-•*]/.test(ligne)) {
      const sous = ligne.replace(/^[-•*]\s*/, "").trim();
      if (sous && objectifs.length > 0) objectifs[objectifs.length - 1].sous.push(sous);
    } else {
      objectifs.push({
        libelle: ligne.replace(/^objectif\s*[\d.]*\s*[-–:]\s*/i, ""),
        sous: [],
      });
    }
  }
  return objectifs;
}

// Une ligne = un sous-objectif (tiret facultatif)
function lignesSimples(texte: string) {
  return texte
    .split("\n")
    .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
    .filter((l) => l !== "");
}

// Une version est verrouillée dès qu'une session clôturée l'utilise
async function versionVerrouillee(versionId: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("sessions")
    .select("*", { count: "exact", head: true })
    .eq("referentiel_id", versionId)
    .eq("statut", "cloturee");
  return (count ?? 0) > 0;
}

// Ajoute des objectifs (et leurs sous-objectifs) à la fin d'un cas
async function insererStructure(casId: string, texte: string) {
  const structure = analyserStructure(texte);
  if (structure.length === 0) return;
  const supabase = await createClient();
  const { count } = await supabase
    .from("objectifs_cas")
    .select("*", { count: "exact", head: true })
    .eq("cas_concret_id", casId);

  let ordre = count ?? 0;
  for (const objectif of structure) {
    const { data: cree, error } = await supabase
      .from("objectifs_cas")
      .insert({ cas_concret_id: casId, libelle: objectif.libelle, ordre: ++ordre })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (objectif.sous.length > 0) {
      const { error: e2 } = await supabase.from("sous_objectifs_cas").insert(
        objectif.sous.map((libelle, index) => ({
          objectif_cas_id: cree!.id,
          libelle,
          ordre: index + 1,
        }))
      );
      if (e2) throw new Error(e2.message);
    }
  }
}

const MESSAGES: Record<string, string> = {
  numero: "Ce numéro est déjà utilisé par un autre cas concret de cette version.",
  utilise: "Impossible de supprimer : cet élément a déjà servi lors d'un passage.",
  verrouillee: "Cette version est utilisée par une session clôturée : elle ne peut plus être modifiée.",
};

export default async function CasConcrets({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string; version?: string }>;
}) {
  const { id } = await params;
  const { erreur, version } = await searchParams;
  const base = `/catalogue/${id}/cas-concrets`;
  const supabase = await createClient();

  const { data: f } = await supabase
    .from("types_formation")
    .select("code, libelle")
    .eq("id", id)
    .single();
  if (!f) notFound();

  const { data: versionsData } = await supabase
    .from("referentiels")
    .select("id, libelle, actif, created_at")
    .eq("type_formation_id", id)
    .order("created_at");
  const versions = versionsData ?? [];

  const versionAffichee =
    versions.find((v) => v.id === version) ?? versions.find((v) => v.actif) ?? versions[0];

  if (!versionAffichee) {
    return (
      <main className="max-w-4xl p-6 lg:p-8">
        <Link href={`/catalogue/${id}`} className="text-sm font-semibold no-underline hover:underline">← {f.code}</Link>
        <p className="mt-4 text-sm">Aucune version de référentiel pour cette formation.</p>
      </main>
    );
  }

  const versionId: string = versionAffichee.id;
  const page = `${base}?version=${versionId}`;
  const verrouillee = await versionVerrouillee(versionId);

  const { data: casData } = await supabase
    .from("cas_concrets")
    .select(
      "id, numero, titre, description, objectifs_cas(id, libelle, ordre, sous_objectifs_cas(id, libelle, ordre)), passages(count)"
    )
    .eq("referentiel_id", versionId)
    .order("numero");

  const cas = (casData ?? []).map((c: any) => ({
    ...c,
    objectifs: trier(c.objectifs_cas).map((o: any) => ({
      ...o,
      sous: trier(o.sous_objectifs_cas),
    })),
    nbPassages: c.passages?.[0]?.count ?? 0,
  }));
  const numeroSuivant = cas.reduce((max, c) => Math.max(max, c.numero), 0) + 1;

  // --- Actions sur les cas ---

  async function creerCas(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const supabase = await createClient();
    const { data: cree, error } = await supabase
      .from("cas_concrets")
      .insert({
        referentiel_id: versionId,
        numero: Number(formData.get("numero")),
        titre: String(formData.get("titre")).trim(),
        description: texteOuVide(formData.get("description")),
      })
      .select("id")
      .single();
    if (error?.code === "23505") redirect(`${page}&erreur=numero`);
    if (error) throw new Error(error.message);

    await insererStructure(cree!.id, String(formData.get("objectifs") ?? ""));
    redirect(page);
  }

  async function modifierCas(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const supabase = await createClient();
    const { error } = await supabase
      .from("cas_concrets")
      .update({
        numero: Number(formData.get("numero")),
        titre: String(formData.get("titre")).trim(),
        description: texteOuVide(formData.get("description")),
      })
      .eq("id", String(formData.get("cas_id")))
      .eq("referentiel_id", versionId);
    if (error?.code === "23505") redirect(`${page}&erreur=numero`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function supprimerCas(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const supabase = await createClient();
    const { error } = await supabase
      .from("cas_concrets")
      .delete()
      .eq("id", String(formData.get("cas_id")))
      .eq("referentiel_id", versionId);
    if (error?.code === "23503") redirect(`${page}&erreur=utilise`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  // --- Actions sur les objectifs et sous-objectifs ---

  async function ajouterObjectifs(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    await insererStructure(String(formData.get("cas_id")), String(formData.get("objectifs") ?? ""));
    redirect(page);
  }

  async function ajouterSousObjectifs(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const objectifId = String(formData.get("objectif_id"));
    const lignes = lignesSimples(String(formData.get("sous") ?? ""));
    if (lignes.length === 0) redirect(page);

    const supabase = await createClient();
    const { count } = await supabase
      .from("sous_objectifs_cas")
      .select("*", { count: "exact", head: true })
      .eq("objectif_cas_id", objectifId);
    const { error } = await supabase.from("sous_objectifs_cas").insert(
      lignes.map((libelle, index) => ({
        objectif_cas_id: objectifId,
        libelle,
        ordre: (count ?? 0) + index + 1,
      }))
    );
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function deplacer(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const niveau = String(formData.get("niveau"));
    const elementId = String(formData.get("element_id"));
    const parentId = String(formData.get("parent_id"));
    const sens = String(formData.get("sens"));
    if (!estNiveau(niveau)) redirect(page);
    const colonneParent = NIVEAUX[niveau as Niveau];

    const supabase = await createClient();
    const { data } = await supabase.from(niveau).select("*").eq(colonneParent, parentId);
    const freres = trier(data as any[]);
    const i = freres.findIndex((e: any) => e.id === elementId);
    const j = sens === "haut" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= freres.length) redirect(page);

    [freres[i], freres[j]] = [freres[j], freres[i]];
    const { error } = await supabase
      .from(niveau)
      .upsert(freres.map((e: any, index: number) => ({ ...e, ordre: index + 1 })));
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function supprimer(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
    const niveau = String(formData.get("niveau"));
    if (!estNiveau(niveau)) redirect(page);
    const supabase = await createClient();
    const { error } = await supabase
      .from(niveau)
      .delete()
      .eq("id", String(formData.get("element_id")));
    if (error?.code === "23503") redirect(`${page}&erreur=utilise`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  // --- Petits morceaux d'interface ---

  const boutons = (niveau: Niveau, elementId: string, parentId: string, index: number, total: number) =>
    verrouillee ? null : (
      <span className="flex shrink-0 items-center">
        {(["haut", "bas"] as const).map((sens) => (
          <form key={sens} action={deplacer}>
            <input type="hidden" name="niveau" value={niveau} />
            <input type="hidden" name="element_id" value={elementId} />
            <input type="hidden" name="parent_id" value={parentId} />
            <input type="hidden" name="sens" value={sens} />
            <button
              disabled={sens === "haut" ? index === 0 : index === total - 1}
              className="px-2 disabled:opacity-20"
              aria-label={sens === "haut" ? "Monter" : "Descendre"}
            >
              {sens === "haut" ? "↑" : "↓"}
            </button>
          </form>
        ))}
        <form action={supprimer}>
          <input type="hidden" name="niveau" value={niveau} />
          <input type="hidden" name="element_id" value={elementId} />
          <button className="px-2 text-red-600 underline">Supprimer</button>
        </form>
      </span>
    );

  const champ = "w-full rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]";
  const exempleStructure = "Assurer la sécurité\n- Baliser la zone\n- Écarter les témoins\nRéaliser le bilan\n- Bilan circonstanciel";

  return (
    <main className="max-w-4xl p-6 lg:p-8">
      <Link href={`/catalogue/${id}`} className="text-sm font-semibold no-underline hover:underline">← {f.code}</Link>
      <h1 className="mt-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Cas concrets — {f.code}</h1>
      <p className="mb-4 text-sm opacity-70">{f.libelle}</p>

      {erreur && MESSAGES[erreur] && (
        <p className="mb-4 rounded-[10px] border border-red-600 p-3 text-sm text-red-600">{MESSAGES[erreur]}</p>
      )}

      {/* ----- Versions ----- */}
      <nav className="mb-2 flex flex-wrap gap-2">
        {versions.map((v) => (
          <Link
            key={v.id}
            href={`${base}?version=${v.id}`}
            className={`rounded-full px-3 py-1 text-sm font-semibold ${v.id === versionId ? "bg-blue-700 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`}
          >
            {v.libelle}
            {v.actif && " · active"}
          </Link>
        ))}
      </nav>
      <p className="mb-6 text-sm opacity-80">
        Version « {versionAffichee.libelle} »
        {verrouillee && " · 🔒 verrouillée (utilisée par une session clôturée)"} ·{" "}
        <Link href={`/catalogue/${id}/referentiel?version=${versionId}`} className="underline">
          Voir le référentiel de cette version
        </Link>
      </p>

      {/* ----- Liste des cas ----- */}
      <div className="space-y-4">
        {cas.map((c) => (
          <section key={c.id} className="rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <h2 className="text-lg font-semibold">Cas concret n°{c.numero} : {c.titre}</h2>
                {c.description && <p className="mt-1 whitespace-pre-line text-sm opacity-80">{c.description}</p>}
              </div>
              <span className="shrink-0 text-xs opacity-60">{c.nbPassages} passage(s)</span>
            </div>

            <div className="mt-3 space-y-3 border-l-2 pl-4">
              {c.objectifs.map((o: any, iO: number) => (
                <div key={o.id}>
                  <div className="flex items-center gap-2">
                    <p className="flex-1 text-sm font-medium">Objectif {iO + 1} : {o.libelle}</p>
                    {boutons("objectifs_cas", o.id, c.id, iO, c.objectifs.length)}
                  </div>
                  <ul className="mt-1 border-l pl-4 text-sm">
                    {o.sous.map((s: any, iS: number) => (
                      <li key={s.id} className="flex items-center gap-2 py-0.5">
                        <span className="flex-1">{iO + 1}.{iS + 1} : {s.libelle}</span>
                        {boutons("sous_objectifs_cas", s.id, o.id, iS, o.sous.length)}
                      </li>
                    ))}
                    {o.sous.length === 0 && <li className="opacity-60">Aucun sous-objectif.</li>}
                  </ul>
                  {!verrouillee && (
                    <details className="mt-1 pl-4">
                      <summary className="cursor-pointer text-xs text-blue-700 underline">+ Sous-objectifs</summary>
                      <form action={ajouterSousObjectifs} className="mt-2 space-y-2">
                        <input type="hidden" name="objectif_id" value={o.id} />
                        <textarea name="sous" rows={3} placeholder={"Sous-objectif 1\nSous-objectif 2"} className={champ} />
                        <button className="rounded-lg bg-blue-700 px-3 py-1 text-xs text-white font-semibold">Ajouter</button>
                      </form>
                    </details>
                  )}
                </div>
              ))}
              {c.objectifs.length === 0 && <p className="text-sm opacity-60">Aucun objectif.</p>}
            </div>

            {!verrouillee && (
              <div className="mt-3 flex flex-wrap gap-4">
                <details>
                  <summary className="cursor-pointer text-sm text-blue-700 underline">+ Objectifs</summary>
                  <form action={ajouterObjectifs} className="mt-2 space-y-2">
                    <input type="hidden" name="cas_id" value={c.id} />
                    <textarea name="objectifs" rows={5} placeholder={exempleStructure} className={champ} />
                    <p className="text-xs opacity-70">Un objectif par ligne, ses sous-objectifs dessous précédés d'un tiret.</p>
                    <button className="rounded-lg bg-blue-700 px-3 py-1 text-sm text-white font-semibold">Ajouter</button>
                  </form>
                </details>

                <details>
                  <summary className="cursor-pointer text-sm underline">Modifier le cas</summary>
                  <form action={modifierCas} className="mt-2 space-y-2">
                    <input type="hidden" name="cas_id" value={c.id} />
                    <div className="flex gap-2">
                      <input name="numero" type="number" min="1" required defaultValue={c.numero}
                        className="w-20 rounded-lg border px-2 py-1 text-sm border-[#d6dde9]" />
                      <input name="titre" required defaultValue={c.titre} className={champ} />
                    </div>
                    <textarea name="description" rows={3} defaultValue={c.description ?? ""} className={champ} />
                    <button className="rounded-lg border px-3 py-1 text-sm border-[#d6dde9]">Enregistrer</button>
                  </form>
                  <form action={supprimerCas} className="mt-2">
                    <input type="hidden" name="cas_id" value={c.id} />
                    <button className="text-sm text-red-600 underline">Supprimer ce cas concret</button>
                  </form>
                </details>
              </div>
            )}
          </section>
        ))}
        {cas.length === 0 && <p className="text-sm opacity-70">Aucun cas concret dans cette version.</p>}
      </div>

      {/* ----- Nouveau cas ----- */}
      {!verrouillee && (
        <form action={creerCas} className="mt-6 space-y-3 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
          <p className="font-medium">Nouveau cas concret</p>
          <div className="flex gap-2">
            <label className="block">
              <span className="text-xs">Numéro</span>
              <input name="numero" type="number" min="1" required defaultValue={numeroSuivant}
                className="block w-20 rounded-lg border px-2 py-2 text-sm border-[#d6dde9]" />
            </label>
            <label className="block flex-1">
              <span className="text-xs">Titre</span>
              <input name="titre" required placeholder="ex. Hémorragie sur la voie publique" className={champ} />
            </label>
          </div>
          <label className="block">
            <span className="text-xs">Description de la situation</span>
            <textarea name="description" rows={3} className={champ} />
          </label>
          <label className="block">
            <span className="text-xs">Objectifs et sous-objectifs</span>
            <textarea name="objectifs" rows={7} placeholder={exempleStructure} className={champ} />
            <span className="text-xs opacity-70">Un objectif par ligne, ses sous-objectifs dessous précédés d'un tiret.</span>
          </label>
          <button className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">Créer le cas concret</button>
        </form>
      )}
    </main>
  );
}