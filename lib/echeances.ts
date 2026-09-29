// Nombre de jours avant l'échéance à partir duquel on alerte
export const JOURS_ALERTE = 60;

export type EtatEcheance = "a_jour" | "bientot" | "expire";

export const ETATS: Record<EtatEcheance, { libelle: string; couleur: string }> = {
  a_jour: { libelle: "À jour", couleur: "bg-green-100 text-green-900" },
  bientot: { libelle: "À renouveler bientôt", couleur: "bg-amber-100 text-amber-900" },
  expire: { libelle: "Expiré", couleur: "bg-red-100 text-red-900" },
};

export function ajouterMois(date: string, mois: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + mois);
  return d.toISOString().slice(0, 10);
}

export function aujourdhui() {
  return new Date().toISOString().slice(0, 10);
}

function ajouterJours(date: string, jours: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

export function etatEcheance(echeance: string): EtatEcheance {
  const jour = aujourdhui();
  if (echeance < jour) return "expire";
  if (echeance <= ajouterJours(jour, JOURS_ALERTE)) return "bientot";
  return "a_jour";
}

export type Formation = {
  id: string;
  code: string;
  libelle: string;
  renouvelle_id: string | null;
  frequence_fc_mois: number | null;
};

export type Diplome = {
  type_formation_id: string;
  date_obtention: string;
  date_echeance: string | null;
};

export type Situation = {
  formation: Formation;        // le diplôme de base (ex. PSE1)
  derniereValidation: string;  // formation initiale ou continue la plus récente
  echeance: string;
  etat: EtatEcheance;
};

// Fréquence à utiliser pour une formation (celle du diplôme renouvelé pour une FC)
export function frequencePour(formationId: string, formations: Map<string, Formation>) {
  const f = formations.get(formationId);
  if (!f) return null;
  const base = f.renouvelle_id ? formations.get(f.renouvelle_id) : f;
  return base?.frequence_fc_mois ?? null;
}

// Pour une personne : une situation par diplôme soumis à formation continue
export function calculerSituations(diplomes: Diplome[], formations: Map<string, Formation>): Situation[] {
  const parBase = new Map<string, Diplome[]>();
  for (const d of diplomes) {
    const f = formations.get(d.type_formation_id);
    if (!f) continue;
    const baseId = f.renouvelle_id ?? f.id;
    parBase.set(baseId, [...(parBase.get(baseId) ?? []), d]);
  }

  const situations: Situation[] = [];
  for (const [baseId, liste] of parBase) {
    const base = formations.get(baseId);
    if (!base?.frequence_fc_mois) continue;
    const avecEcheance = liste.filter((d) => d.date_echeance);
    if (avecEcheance.length === 0) continue;
    const derniere = avecEcheance.reduce((a, b) => (a.date_echeance! > b.date_echeance! ? a : b));
    situations.push({
      formation: base,
      derniereValidation: derniere.date_obtention,
      echeance: derniere.date_echeance!,
      etat: etatEcheance(derniere.date_echeance!),
    });
  }
  return situations.sort((a, b) => a.formation.code.localeCompare(b.formation.code));
}