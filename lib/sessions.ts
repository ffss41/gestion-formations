// Libellés affichés pour chaque statut de session
export const STATUTS: Record<string, string> = {
  brouillon: "Brouillon",
  ouverte: "Ouverte",
  complete: "Complète",
  en_cours: "En cours",
  terminee: "Terminée",
  cloturee: "Clôturée",
  annulee: "Annulée",
};

// Couleur de la pastille de chaque statut
export const COULEURS_STATUT: Record<string, string> = {
  brouillon: "border border-dashed border-slate-400 text-slate-600",
  ouverte: "bg-[#e3f4e8] text-[#1f6b37]",
  complete: "bg-[#e3e9f6] text-[#243e79]",
  en_cours: "bg-[#fff3cd] text-[#7a5a00]",
  terminee: "bg-slate-100 text-slate-700",
  cloturee: "bg-slate-200 text-slate-700",
  annulee: "bg-[#fde4e4] text-[#a3161c]",
};

// Places = formateurs × ratio, plafonné par le max de la formation et la salle.
// Renvoie null si le ratio n'est pas renseigné dans le catalogue.
export function calculerPlaces(
  nbFormateurs: number,
  ratio: number | null,
  placesMax: number | null,
  limiteSalle: number | null
) {
  if (!ratio) return null;
  let places = nbFormateurs * ratio;
  if (placesMax != null) places = Math.min(places, placesMax);
  if (limiteSalle != null) places = Math.min(places, limiteSalle);
  return places;
}

export function dateFr(date: string | null) {
  return date ? date.split("-").reverse().join("/") : "—";
}