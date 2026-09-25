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