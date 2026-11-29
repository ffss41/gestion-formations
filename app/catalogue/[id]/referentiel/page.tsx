import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Pour chaque niveau : la colonne qui pointe vers le parent
const NIVEAUX = {
  chapitres: "referentiel_id",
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

const MESSAGES: Record<string, string> = {
  evaluee: "Impossible de supprimer : des objectifs concernés ont déjà été évalués pour des stagiaires.",
  verrouillee: "Cette version est utilisée par une session clôturée : elle ne peut plus être modifiée.",
  utilisee: "Cette version est utilisée par des sessions ou est active : elle ne peut pas être supprimée.",
};

export default async function Referentiel({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string; version?: string }>;
}) {
  const { id } = await params;
  const { erreur, version } = await searchParams;
  const base = `/catalogue/${id}/referentiel`;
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
  const versionActive: boolean = versionAffichee.actif;
  const page = `${base}?version=${versionId}`;

  // Sessions qui utilisent cette version
  const { data: sessionsVersion } = await supabase
    .from("sessions")
    .select("id, statut")
    .eq("referentiel_id", versionId);
  const nbSessions = sessionsVersion?.length ?? 0;
  const verrouillee = (sessionsVersion ?? []).some((s) => s.statut === "cloturee");

  const { data: chapitresData } = await supabase
    .from("chapitres")
    .select("id, libelle, ordre, competences(id, libelle, ordre, objectifs(id, libelle, ordre))")
    .eq("referentiel_id", versionId);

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

  // --- Actions sur les versions ---

  async function nouvelleVersion(formData: FormData) {
    "use server";
    const libelle = String(formData.get("libelle") ?? "").trim();
    if (!libelle) redirect(page);
    const supabase = await createClient();
    const { data: nouvelle, error } = await supabase.rpc("dupliquer_referentiel", {
      source: versionId,
      nouveau_libelle: libelle,
    });
    if (error) throw new Error(error.message);
    redirect(`${base}?version=${nouvelle}`);
  }

  async function activer() {
    "use server";
    const supabase = await createClient();
    const { error: e1 } = await supabase
      .from("referentiels")
      .update({ actif: false })
      .eq("type_formation_id", id);
    if (e1) throw new Error(e1.message);
    const { error: e2 } = await supabase
      .from("referentiels")
      .update({ actif: true })
      .eq("id", versionId);
    if (e2) throw new Error(e2.message);
    redirect(page);
  }

  async function supprimerVersion() {
    "use server";
    const supabase = await createClient();
    const { count } = await supabase
      .from("sessions")
      .select("*", { count: "exact", head: true })
      .eq("referentiel_id", versionId);
    if ((count ?? 0) > 0 || versionActive) redirect(`${page}&erreur=utilisee`);
    const { error } = await supabase.from("referentiels").delete().eq("id", versionId);
    if (error) throw new Error(error.message);
    redirect(base);
  }

  // --- Actions sur le contenu (trois niveaux) ---

  async function ajouter(formData: FormData) {
    "use server";
    if (await versionVerrouillee(versionId)) redirect(`${page}&erreur=verrouillee`);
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
    // 23503 = un objectif concerné a déjà été évalué
    if (error?.code === "23503") redirect(`${page}&erreur=evaluee`);
    if (error) throw new Error(error.message);
    redirect(page);
  }

  // --- Petits morceaux d'interface réutilisés ---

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
          <button className="px-2 text-sm text-red-600 underline">Supprimer</button>
        </form>
      </span>
    );

  const zoneAjout = (niveau: Niveau, parentId: string, titre: string, exemple: string) =>
    verrouillee ? null : (
      <details className="mt-2">
        <summary className="cursor-pointer text-sm text-blue-700 underline">+ {titre}</summary>
        <form action={ajouter} className="mt-2 space-y-2">
          <input type="hidden" name="niveau" value={niveau} />
          <input type="hidden" name="parent_id" value={parentId} />
          <textarea name="libelles" rows={4} placeholder={exemple}
            className="w-full rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]" />
          <button className="rounded-lg bg-blue-700 px-3 py-1 text-sm text-white font-semibold">Ajouter</button>
        </form>
      </details>
    );

  return (
    <main className="max-w-4xl p-6 lg:p-8">
      <Link href={`/catalogue/${id}`} className="text-sm font-semibold no-underline hover:underline">← {f.code}</Link>
      <h1 className="mt-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Référentiel — {f.code}</h1>
      <p className="mb-4 text-sm opacity-70">{f.libelle}</p>

      {erreur && MESSAGES[erreur] && (
        <p className="mb-4 rounded-[10px] border border-red-600 p-3 text-sm text-red-600">{MESSAGES[erreur]}</p>
      )}

      {/* ----- Versions ----- */}
      <nav className="mb-4 flex flex-wrap gap-2">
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

      <section className="mb-6 rounded-[14px] border p-4 text-sm border-[#e3e8f1] bg-white">
        <p>
          <strong>Version « {versionAffichee.libelle} »</strong>
          {versionActive ? " — active : utilisée par les nouvelles sessions" : " — non active"}
          {" · "}utilisée par {nbSessions} session(s)
          {verrouillee && " · 🔒 verrouillée (utilisée par une session clôturée)"}
        </p>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <form action={nouvelleVersion} className="flex items-end gap-2">
            <label className="block">
              <span className="text-xs">Nouvelle version à partir de celle-ci</span>
              <input name="libelle" required placeholder="ex. 2027" className="block rounded-lg border px-2 py-1 border-[#d6dde9]" />
            </label>
            <button className="rounded-lg border px-3 py-1 border-[#d6dde9]">Créer la copie</button>
          </form>

          {!versionActive && (
            <form action={activer}>
              <button className="rounded-lg bg-blue-700 px-3 py-1 text-white font-semibold">Activer cette version</button>
            </form>
          )}

          {!versionActive && nbSessions === 0 && (
            <form action={supprimerVersion}>
              <button className="rounded-lg border border-red-600 px-3 py-1 text-red-600">Supprimer cette version</button>
            </form>
          )}
        </div>

        {verrouillee && (
          <p className="mt-3 opacity-80">
            Pour faire évoluer ce référentiel, crée une nouvelle version à partir de celle-ci, modifie-la, puis active-la.
          </p>
        )}
      </section>

      {/* ----- Contenu de la version ----- */}
      <div className="space-y-4">
        {chapitres.map((ch: any, iCh: number) => (
          <section key={ch.id} className="rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
            <div className="flex items-center gap-2">
              <h2 className="flex-1 text-lg font-semibold uppercase">{ch.libelle}</h2>
              {boutons("chapitres", ch.id, versionId, iCh, chapitres.length)}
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
        {chapitres.length === 0 && <p className="text-sm opacity-70">Aucun chapitre dans cette version.</p>}
      </div>

      {!verrouillee && (
        <div className="mt-6 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
          {zoneAjout("chapitres", versionId, "Chapitres", "Informations générales\nChapitre suivant\n…")}
        </div>
      )}
    </main>
  );
}