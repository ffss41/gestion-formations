"use client";

import { dateFr } from "@/lib/sessions";
import { ASSOCIATION } from "@/lib/association";

type Props = {
  code: string;
  libelle: string;
  dureeHeures: number | null;
  dateDebut: string;
  dateFin: string;
  horaires: string | null;
  lieu: string | null;
  notes: string | null;
  destinataires: string[]; // "Prénom NOM", un par convocation
};

export default function PdfConvocations(props: Props) {
  async function generer() {
    if (props.destinataires.length === 0) {
      alert("Aucun stagiaire inscrit : il n'y a pas de convocation à générer.");
      return;
    }

    // Chargé seulement au clic
    const {
      creerDocument,
      dessinerBandeau,
      blocInfos,
      titreSection,
      paragraphe,
      nomFichier,
      largeurPage,
      hauteurPage,
      MARGE,
      PDF_COULEURS,
    } = await import("@/lib/pdf");

    const surUnJour = props.dateDebut === props.dateFin;
    const periode = surUnJour
      ? `le ${dateFr(props.dateDebut)}`
      : `du ${dateFr(props.dateDebut)} au ${dateFr(props.dateFin)}`;
    const titre = "Convocation";
    const sousTitre = `${props.code} — ${props.libelle} · ${periode}`;
    const editeLe = new Date().toLocaleDateString("fr-FR", { dateStyle: "long" });

    const { doc } = creerDocument({ titre, sousTitre });
    const destinatairePage: string[] = []; // nom du stagiaire de chaque page, pour le pied de page

    props.destinataires.forEach((destinataire, index) => {
      if (index > 0) {
        doc.addPage();
        dessinerBandeau(doc, titre, sousTitre);
      }
      const pageDebut = doc.getNumberOfPages();
      let y = 36;

      // En-tête
      y = blocInfos(doc, y, [
        ["Destinataire", destinataire],
        ["Édité le", editeLe],
      ]);

      // Introduction
      y = paragraphe(doc, y + 2, "Madame, Monsieur,");
      y = paragraphe(
        doc,
        y,
        `Nous avons le plaisir de vous confirmer votre inscription à la formation ${props.libelle} (${props.code}), organisée par ${ASSOCIATION.nom}.`
      );

      // Informations pratiques
      y = titreSection(doc, y + 2, "Informations pratiques");
      y = blocInfos(
        doc,
        y,
        [
          [surUnJour ? "Date" : "Dates", periode],
          ["Horaires", props.horaires ?? "À préciser"],
          ["Lieu", props.lieu ?? "À préciser"],
          ["Durée", props.dureeHeures ? `${props.dureeHeures} heures` : "—"],
        ],
        1
      );

      // Notes de la session
      if (props.notes) {
        y = titreSection(doc, y, "Informations complémentaires");
        y = paragraphe(doc, y, props.notes);
      }

      // Consignes et politesse
      y = titreSection(doc, y + 2, "À savoir");
      y = paragraphe(
        doc,
        y,
        "La présence à l'intégralité de la formation est nécessaire à sa validation. Merci de vous présenter quelques minutes avant le début de la session. En cas d'empêchement, nous vous remercions de nous prévenir au plus tôt."
      );
      y = paragraphe(
        doc,
        y + 2,
        "Nous vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées."
      );

      // Signature, alignée à droite
      const droite = largeurPage(doc) - MARGE;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...PDF_COULEURS.marine);
      doc.text("Le responsable formation", droite, y + 6, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...PDF_COULEURS.texte);
      doc.text(ASSOCIATION.nom, droite, y + 11, { align: "right" });
      y += 20;

      // Contact
      y = titreSection(doc, y, "Contact");
      blocInfos(
        doc,
        y,
        [
          ["Association", ASSOCIATION.nomComplet],
          ["Adresse", ASSOCIATION.adresse],
          ["E-mail", ASSOCIATION.email],
          ["Téléphone", ASSOCIATION.telephone],
        ],
        1
      );

      // Mémorise le destinataire de chaque page de cette convocation
      for (let page = pageDebut; page <= doc.getNumberOfPages(); page++) {
        destinatairePage[page - 1] = destinataire;
      }
    });

    // Pied de page propre à chaque convocation
    const genereLe = new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium" });
    for (let page = 1; page <= doc.getNumberOfPages(); page++) {
      doc.setPage(page);
      const hauteur = hauteurPage(doc);
      doc.setDrawColor(...PDF_COULEURS.bordure);
      doc.setLineWidth(0.2);
      doc.line(MARGE, hauteur - 13, largeurPage(doc) - MARGE, hauteur - 13);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...PDF_COULEURS.gris);
      doc.text(
        `Convocation · ${props.code} ${periode} · ${destinatairePage[page - 1] ?? ""}     Document généré le ${genereLe}`,
        MARGE,
        hauteur - 8
      );
    }

    // Nom du fichier : au nom du stagiaire s'il n'y a qu'une convocation
    const fichier =
      props.destinataires.length === 1
        ? nomFichier("convocation", props.code, props.dateDebut, props.destinataires[0])
        : nomFichier("convocations", props.code, props.dateDebut);
    doc.save(fichier);
  }

  return (
    <button
      onClick={generer}
      className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white print:hidden"
    >
      Télécharger le PDF
    </button>
  );
}