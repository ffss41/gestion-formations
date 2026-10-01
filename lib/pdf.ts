import { jsPDF } from "jspdf";
import { autoTable, type UserOptions } from "jspdf-autotable";

type Couleur = [number, number, number];

// Couleurs reprises du simulateur de commandement
export const PDF_COULEURS: Record<string, Couleur> = {
  marine: [28, 59, 94],        // #1C3B5E : bandeau, titres, en-têtes de tableaux
  orange: [217, 71, 15],       // #D9470F : filet sous le bandeau, soulignés de section
  texte: [33, 41, 54],
  gris: [107, 114, 128],
  bordure: [214, 220, 228],
  ligneAlternee: [253, 246, 238],
  vert: [46, 158, 69],
  jaune: [242, 201, 76],
  rouge: [201, 41, 41],
  grisClair: [237, 242, 245],
};

const SURTITRE = "FFSS 41 · GESTION DES FORMATIONS";
export const MARGE = 14; // en millimètres

export function largeurPage(doc: jsPDF) {
  return doc.internal.pageSize.getWidth();
}

export function hauteurPage(doc: jsPDF) {
  return doc.internal.pageSize.getHeight();
}

// Nouveau document A4 avec le bandeau bleu nuit et le filet orange
export function creerDocument(options: { titre: string; sousTitre?: string; paysage?: boolean }) {
  const doc = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: options.paysage ? "landscape" : "portrait",
  });
  dessinerBandeau(doc, options.titre, options.sousTitre);
  return { doc, y: 36 };
}

// Bandeau en haut de page (utilisé aussi pour chaque convocation)
export function dessinerBandeau(doc: jsPDF, titre: string, sousTitre?: string) {
  const largeur = largeurPage(doc);
  doc.setFillColor(...PDF_COULEURS.marine);
  doc.rect(0, 0, largeur, 26, "F");
  doc.setFillColor(...PDF_COULEURS.orange);
  doc.rect(0, 26, largeur, 1.2, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(SURTITRE, MARGE, 6.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text(titre, MARGE, 15);

  if (sousTitre) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(sousTitre, MARGE, 21.5);
  }
}

// Passe à une nouvelle page si la place restante est insuffisante
export function verifierPlace(doc: jsPDF, y: number, besoin: number) {
  if (y + besoin > hauteurPage(doc) - 20) {
    doc.addPage();
    return 20;
  }
  return y;
}

// Bloc d'informations "Libellé  Valeur" sur plusieurs colonnes
export function blocInfos(doc: jsPDF, y: number, paires: [string, string][], colonnes = 2) {
  const largeurColonne = (largeurPage(doc) - 2 * MARGE) / colonnes;
  const largeurLibelle = 30;

  paires.forEach(([libelle, valeur], index) => {
    const x = MARGE + (index % colonnes) * largeurColonne;
    const yLigne = y + Math.floor(index / colonnes) * 6;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COULEURS.marine);
    doc.text(libelle, x, yLigne);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(...PDF_COULEURS.texte);
    const lignes = doc.splitTextToSize(valeur || "—", largeurColonne - largeurLibelle - 4);
    doc.text(lignes[0], x + largeurLibelle, yLigne);
  });

  return y + Math.ceil(paires.length / colonnes) * 6 + 4;
}

// Titre de section en majuscules, souligné d'un trait orange
export function titreSection(doc: jsPDF, y: number, texte: string) {
  y = verifierPlace(doc, y, 20);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...PDF_COULEURS.marine);
  doc.text(texte.toUpperCase(), MARGE, y + 4);
  doc.setFillColor(...PDF_COULEURS.orange);
  doc.rect(MARGE, y + 6, 12, 0.8, "F");
  return y + 11;
}

// Paragraphe de texte avec retour à la ligne automatique
export function paragraphe(doc: jsPDF, y: number, texte: string, options?: { gras?: boolean; taille?: number }) {
  const taille = options?.taille ?? 10;
  doc.setFont("helvetica", options?.gras ? "bold" : "normal");
  doc.setFontSize(taille);
  doc.setTextColor(...PDF_COULEURS.texte);
  const lignes = doc.splitTextToSize(texte, largeurPage(doc) - 2 * MARGE);
  const hauteurLigne = taille * 0.45;
  y = verifierPlace(doc, y, lignes.length * hauteurLigne);
  doc.text(lignes, MARGE, y);
  return y + lignes.length * hauteurLigne + 3;
}

// Tableau à en-tête bleu nuit et lignes alternées
export function tableau(doc: jsPDF, y: number, options: UserOptions) {
  autoTable(doc, {
    startY: y,
    margin: { left: MARGE, right: MARGE, top: 20, bottom: 20 },
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: PDF_COULEURS.texte,
      lineColor: PDF_COULEURS.bordure,
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fillColor: PDF_COULEURS.marine,
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: PDF_COULEURS.ligneAlternee },
    ...options,
  });
  return (doc as any).lastAutoTable.finalY + 6;
}

// Pied de page sur toutes les pages : nom du document, date de génération, numéro de page
export function piedsDePage(doc: jsPDF, libelle: string) {
  const total = doc.getNumberOfPages();
  const genereLe = new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" });
  const largeur = largeurPage(doc);
  const hauteur = hauteurPage(doc);

  for (let page = 1; page <= total; page++) {
    doc.setPage(page);
    doc.setDrawColor(...PDF_COULEURS.bordure);
    doc.setLineWidth(0.2);
    doc.line(MARGE, hauteur - 13, largeur - MARGE, hauteur - 13);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COULEURS.gris);
    doc.text(`${libelle}     Document généré le ${genereLe}`, MARGE, hauteur - 8);
    doc.text(`Page ${page} / ${total}`, largeur - MARGE, hauteur - 8, { align: "right" });
  }
}

// Nom de fichier sans espaces ni accents : "Émargement PSE1" → "emargement-pse1"
export function nomFichier(...morceaux: string[]) {
  return (
    morceaux
      .join("-")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() + ".pdf"
  );
}