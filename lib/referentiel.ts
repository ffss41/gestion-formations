import { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type Statut = "non_vu" | "en_cours" | "acquis" | "a_retravailler";

export const STATUTS_EVAL: Record<Statut, string> = {
  non_vu: "Non vu",
  en_cours: "En cours",
  acquis: "Acquis",
  a_retravailler: "À retravailler",
};

export const COULEURS: Record<Statut, string> = {
  non_vu: "",
  en_cours: "bg-[#fff3cd] text-[#7a5a00] border-[#f1d98a]",
  acquis: "bg-[#e3f4e8] text-[#1f6b37] border-[#b7dfc3]",
  a_retravailler: "bg-[#fde4e4] text-[#a3161c] border-[#f3b9bb]",
};

export type Objectif = { id: string; libelle: string; numero: string };
export type Competence = { id: string; libelle: string; numero: number; objectifs: Objectif[] };
export type Chapitre = { id: string; libelle: string; competences: Competence[] };

function trier(liste: any[] | null | undefined) {
  return [...(liste ?? [])].sort(
    (a, b) => a.ordre - b.ordre || a.libelle.localeCompare(b.libelle)
  );
}

// Charge une version de référentiel complète, avec la numérotation
export async function chargerReferentiel(
  supabase: Client,
  referentielId: string | null | undefined
): Promise<Chapitre[]> {
  if (!referentielId) return [];

  const { data } = await supabase
    .from("chapitres")
    .select("id, libelle, ordre, competences(id, libelle, ordre, objectifs(id, libelle, ordre))")
    .eq("referentiel_id", referentielId);

  let compteur = 0;
  return trier(data).map((ch) => ({
    id: ch.id,
    libelle: ch.libelle,
    competences: trier(ch.competences).map((co) => {
      const numero = ++compteur;
      return {
        id: co.id,
        libelle: co.libelle,
        numero,
        objectifs: trier(co.objectifs).map((ob, i) => ({
          id: ob.id,
          libelle: ob.libelle,
          numero: `${numero}.${i + 1}`,
        })),
      };
    }),
  }));
}

// Règle commune : tout acquis > un "à retravailler" > quelque chose de commencé > rien
export function statutCalcule(statuts: Statut[]): Statut {
  if (statuts.length === 0) return "non_vu";
  if (statuts.every((s) => s === "acquis")) return "acquis";
  if (statuts.some((s) => s === "a_retravailler")) return "a_retravailler";
  if (statuts.some((s) => s === "en_cours" || s === "acquis")) return "en_cours";
  return "non_vu";
}

export function statutCompetence(co: Competence, statutObjectif: (objectifId: string) => Statut) {
  return statutCalcule(co.objectifs.map((ob) => statutObjectif(ob.id)));
}

export function statutChapitre(ch: Chapitre, statutObjectif: (objectifId: string) => Statut) {
  return statutCalcule(ch.competences.map((co) => statutCompetence(co, statutObjectif)));
}