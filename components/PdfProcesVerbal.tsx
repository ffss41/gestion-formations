"use client";

import { dateFr } from "@/lib/sessions";

type Ligne = {
  nom: string;
  prenom: string;
  naissance: string;
  absences: string;
  chapitres: string;
  cas: string;
  decision: string | null; // "apte", "non_apte" ou vide
  validee: boolean;
};

type Props = {
  code: string;
  libelle: string;
  dureeHeures: number | null;
  dateDebut: string;
  dateFin: string;
  horaires: string | null;
  lieu: string | null;
  referentiel: string;
  formateurs: string[];
  referent: string | null;
  lignes: Ligne[];
};

export default function PdfProcesVerbal(props: Props) {
  async function generer() {
    // Chargé seulement au clic
    const {
      creerDocument,
      blocInfos,
      titreSection,
      paragraphe,
      tableau,
      verifierPlace,
      piedsDePage,
      nomFichier,
      largeurPage,
      MARGE,
      PDF_COULEURS,
    } = await import("@/lib/pdf");

    const periode =
      props.dateDebut === props.dateFin
        ? `le ${dateFr(props.dateDebut)}`
        : `du ${dateFr(props.dateDebut)} au ${dateFr(props.dateFin)}`;

    const { doc, y: yDepart } = creerDocument({
      titre: "Procès-verbal de session",
      sousTitre: `${props.code} — ${props.libelle} · ${periode}`,
    });
    const largeurUtile = largeurPage(doc) - 2 * MARGE;

    // ----- Informations -----
    let y = blocInfos(doc, yDepart, [
      ["Formation", props.code],
      ["Dates", periode],
      ["Horaires", props.horaires ?? "—"],
      ["Lieu", props.lieu ?? "—"],
      ["Durée", props.dureeHeures ? `${props.dureeHeures} heures` : "—"],
      ["Référentiel", `version « ${props.referentiel} »`],
    ]);
    y = paragraphe(
      doc,
      y,
      `Formateurs : ${props.formateurs.length > 0 ? props.formateurs.join(", ") : "aucun"}`,
      { taille: 8.5 }
    );

    // ----- Bilan : quatre tuiles colorées -----
    const nbAptes = props.lignes.filter((l) => l.decision === "apte" && l.validee).length;
    const nbNonAptes = props.lignes.filter((l) => l.decision === "non_apte" && l.validee).length;
    const nbSansDecision = props.lignes.length - nbAptes - nbNonAptes;

    const blanc: [number, number, number] = [255, 255, 255];
    const tuiles = [
      { valeur: props.lignes.length, libelle: "INSCRITS", fond: PDF_COULEURS.grisClair, texte: PDF_COULEURS.marine },
      { valeur: nbAptes, libelle: "APTES", fond: PDF_COULEURS.vert, texte: blanc },
      { valeur: nbNonAptes, libelle: "NON APTES", fond: PDF_COULEURS.rouge, texte: blanc },
      { valeur: nbSansDecision, libelle: "SANS DÉCISION", fond: PDF_COULEURS.jaune, texte: PDF_COULEURS.texte },
    ];

    y = titreSection(doc, y, "Bilan");
    const ecart = 4;
    const largeurTuile = (largeurUtile - 3 * ecart) / 4;
    tuiles.forEach((t, index) => {
      const x = MARGE + index * (largeurTuile + ecart);
      doc.setFillColor(...t.fond);
      doc.roundedRect(x, y, largeurTuile, 18, 2, 2, "F");
      doc.setTextColor(...t.texte);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.text(String(t.valeur), x + largeurTuile / 2, y + 9, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.text(t.libelle, x + largeurTuile / 2, y + 14.5, { align: "center" });
    });
    y += 24;

    // ----- Résultats des stagiaires -----
    const caseDecision = (l: Ligne) => {
      if (!l.decision) {
        return { content: "—", styles: { halign: "center" as const, fillColor: PDF_COULEURS.grisClair } };
      }
      const libelle = l.decision === "apte" ? "Apte" : "Non apte";
      if (!l.validee) {
        return {
          content: `${libelle}\n(non validée)`,
          styles: { halign: "center" as const, fillColor: PDF_COULEURS.jaune, fontStyle: "bold" as const },
        };
      }
      return {
        content: libelle,
        styles: {
          halign: "center" as const,
          fillColor: l.decision === "apte" ? PDF_COULEURS.vert : PDF_COULEURS.rouge,
          textColor: blanc,
          fontStyle: "bold" as const,
        },
      };
    };

    y = titreSection(doc, y, "Résultats des stagiaires");
    y = tableau(doc, y, {
      head: [["Nom", "Prénom", "Né(e) le", "Absences (demi-j.)", "Chapitres acquis", "Cas concrets (atteints / passages)", "Décision"]],
      body:
        props.lignes.length > 0
          ? props.lignes.map((l) => [
              { content: l.nom, styles: { fontStyle: "bold" as const } },
              l.prenom,
              { content: l.naissance, styles: { halign: "center" as const } },
              { content: l.absences, styles: { halign: "center" as const } },
              { content: l.chapitres, styles: { halign: "center" as const } },
              { content: l.cas, styles: { halign: "center" as const } },
              caseDecision(l),
            ])
          : [[{ content: "Aucun stagiaire inscrit.", colSpan: 7 }]],
      columnStyles: { 6: { cellWidth: 28 } },
    });

    // ----- Visas -----
    y = titreSection(doc, y, "Visas");
    y = verifierPlace(doc, y, 40);
    const largeurCadre = (largeurUtile - 8) / 2;
    const cadres: [string, string][] = [
      ["Visa du formateur référent", props.referent ?? ""],
      ["Visa du responsable formation", ""],
    ];
    cadres.forEach(([titre, nom], index) => {
      const x = MARGE + index * (largeurCadre + 8);
      doc.setDrawColor(...PDF_COULEURS.bordure);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, largeurCadre, 36, 2, 2, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...PDF_COULEURS.marine);
      doc.text(titre, x + 4, y + 6);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...PDF_COULEURS.texte);
      doc.text(`Nom : ${nom}`, x + 4, y + 13);
      doc.text("Date :", x + 4, y + 19);
      doc.text("Signature :", x + 4, y + 25);
    });

    piedsDePage(doc, `Procès-verbal · ${props.code} ${periode}`);
    doc.save(nomFichier("proces-verbal", props.code, props.dateDebut));
  }

  return (
    <button
      onClick={generer}
      className="rounded-[10px] bg-blue-700 px-4 py-2 text-sm font-semibold text-white print:hidden"
    >
      Télécharger le PDF
    </button>
  );
}