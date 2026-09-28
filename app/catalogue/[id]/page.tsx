import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Pour chaque niveau : la colonne qui pointe vers le parent
const NIVEAUX = {
  chapitres: "type_formation_id",
  competences: "chapitre_id",
  objectifs: "competence_id",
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

export default async function Referentiel({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { id } = await params;
  const { erreur } = await searchParams;
  const page = `/catalogue/${id}/referentiel`;
  const supabase = await createClient();

  const { data: f } = await supabase
    .from("types_formation")
    .select("code, libelle")
    .eq("id", id)
    .single();
  if (!f) notFound();

  const { data: chapitresData } = await supabase
    .from("chapitres")
    .select("id, libelle, ordre, competences(id, libelle, ordre, objectifs(id, libelle, ordre))")
    .eq("type_formation_id", id);

  const chapitres = trier(chapitresData as any[]).map((ch: any) => ({
    ...ch,
    competences: trier(ch.competences).map((co: any) => ({
      ...co,
      objectifs: trier(co.objectifs),
    })),
  }));

  // Numéro de chaque compétence, à la suite sur toute la formation
  const numeros = new Map<string, number>();
  let compteur = 0;
  for (const ch of chapitres) {
    for (const co of ch.competences) numeros.set(co.id, ++compteur);
  }

  // --- Actions (valables pour les trois niveaux) ---

  async function ajouter(formData: FormData) {
    "use server";
    const niveau = String(formData.get("niveau"));
    const parentId = String(formData.get("parent_id"));
    if (!estNiveau(niveau)) redirect(page);
    const colonneParent = NIVEAUX[niveau as Niveau];

    const lignes = String(formData.get("libelles") ?? "")
      .split("\n")
      .map((l) =>
        l
          .trim()
          // Retire "CHAPITRE -", "Compétence 2 :", "Objectif 1.3 :"… si présents
          .replace(/^(chapitre|compétence|competence|objectif)\s*[\d.]*\s*[-–:]\s*/i, "")
      )
      .filter((l) => l !== "");
    if (lignes.length === 0) redirect(page);

    const supabase = await createClient();
    const { count } = await supabase
      .from(niveau)
      .select("*", { count: "exact", head: true })
      .eq(colonneParent, parentId);

    const { error } = await supabase.from(niveau).insert(
      lignes.map((libelle, index) => ({
        [colonneParent]: parentId,
        libelle,
        ordre: (count ?? 0) + index + 1,
      }))
    );
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function deplacer(formData: FormData) {
    "use server";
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
    const niveau = String(formData.get("niveau"));
    if (!estNiveau(niveau)) redirect(page);
    const supabase = await createClient();
    const { error } = await supabase
      .from(niveau)
      .delete()
      .eq("id", String(formData.get("element_id")));
    // 23503 = un objectif concerné a déjà été évalué
    if (error?.code === "23503") redirect(`${page}?erreur=evaluee`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  // --- Petits morceaux d'interface réutilisés ---

  const boutons = (niveau: Niveau, elementId: string, parentId: string, index: number, total: number) => (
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
        <button className="px-2 text-sm text-red-600 underline">Supprimer</button>
      </form>
    </span>
  );

  const zoneAjout = (niveau: Niveau, parentId: string, titre: string, exemple: string) => (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm text-blue-700 underline">+ {titre}</summary>
      <form action={ajouter} className="mt-2 space-y-2">
        <input type="hidden" name="niveau" value={niveau} />
        <input type="hidden" name="parent_id" value={parentId} />
        <textarea name="libelles" rows={4} placeholder={exemple}
          className="w-full rounded border px-3 py-2 text-sm" />
        <button className="rounded bg-blue-700 px-3 py-1 text-sm text-white">Ajouter</button>
      </form>
    </details>
  );

  return (
    <main className="mx-auto max-w-4xl p-6">
      <Link href={`/catalogue/${id}`} className="text-sm underline">← {f.code}</Link>
      <h1 className="mt-4 text-2xl font-semibold">Référentiel — {f.code}</h1>
      <p className="mb-6 text-sm opacity-70">
        {f.libelle} · Une ligne par élément lors de l'ajout. La numérotation est automatique.
      </p>

      {erreur === "evaluee" && (
        <p className="mb-4 rounded border border-red-600 p-3 text-sm text-red-600">
          Impossible de supprimer : des objectifs concernés ont déjà été évalués pour des stagiaires.
        </p>
      )}

      <div className="space-y-4">
        {chapitres.map((ch: any, iCh: number) => (
          <section key={ch.id} className="rounded-lg border p-4">
            <div className="flex items-center gap-2">
              <h2 className="flex-1 text-lg font-semibold uppercase">{ch.libelle}</h2>
              {boutons("chapitres", ch.id, id, iCh, chapitres.length)}
            </div>

            <div className="mt-3 space-y-3 border-l-2 pl-4">
              {ch.competences.map((co: any, iCo: number) => (
                <div key={co.id}>
                  <div className="flex items-center gap-2">
                    <h3 className="flex-1 font-medium">Compétence {numeros.get(co.id)} : {co.libelle}</h3>
                    {boutons("competences", co.id, ch.id, iCo, ch.competences.length)}
                  </div>

                  <ul className="mt-1 border-l pl-4 text-sm">
                    {co.objectifs.map((ob: any, iOb: number) => (
                      <li key={ob.id} className="flex items-center gap-2 py-0.5">
                        <span className="flex-1">Objectif {numeros.get(co.id)}.{iOb + 1} : {ob.libelle}</span>
                        {boutons("objectifs", ob.id, co.id, iOb, co.objectifs.length)}
                      </li>
                    ))}
                    {co.objectifs.length === 0 && <li className="opacity-60">Aucun objectif.</li>}
                  </ul>
                  <div className="pl-4">
                    {zoneAjout("objectifs", co.id, "Objectifs", "Objectif 1\nObjectif 2\n…")}
                  </div>
                </div>
              ))}
              {ch.competences.length === 0 && <p className="text-sm opacity-60">Aucune compétence.</p>}
              {zoneAjout("competences", ch.id, "Compétences", "Compétence 1\nCompétence 2\n…")}
            </div>
          </section>
        ))}
        {chapitres.length === 0 && <p className="text-sm opacity-70">Aucun chapitre pour l'instant.</p>}
      </div>

      <div className="mt-6 rounded-lg border p-4">
        {zoneAjout("chapitres", id, "Chapitres", "Informations générales\nChapitre suivant\n…")}
      </div>
    </main>
  );
}