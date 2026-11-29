"use client";

import { dateFr } from "@/lib/sessions";

type Props = {
  code: string;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  horaires: string | null;
  lieu: string | null;
  jours: string[];
  stagiaires: string[];
  formateurs: string[];
};

// "2026-10-12" → "lun. 12/10"
function jourCourt(jour: string) {
  return new Date(jour + "T00:00:00Z").toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  });
}

export default function PdfEmargement(props: Props) {
  async function generer() {
    // Chargé seulement au clic
    const { creerDocument, blocInfos, titreSection, tableau, piedsDePage, nomFichier } = await import("@/lib/pdf");

    const periode =
      props.dateDebut === props.dateFin
        ? `le ${dateFr(props.dateDebut)}`
        : `du ${dateFr(props.dateDebut)} au ${dateFr(props.dateFin)}`;

    const { doc, y: yDepart } = creerDocument({
      titre: "Feuille d'émargement",
      sousTitre: `${props.code} — ${props.libelle} · ${periode}`,
      paysage: true,
    });

    let y = blocInfos(doc, yDepart, [
      ["Formation", `${props.code} — ${props.libelle}`],
      ["Dates", periode],
      ["Horaires", props.horaires ?? "—"],
      ["Lieu", props.lieu ?? "—"],
      ["Formateurs", props.formateurs.length > 0 ? props.formateurs.join(", ") : "—"],
      ["Stagiaires", String(props.stagiaires.length)],
    ]);

    // En-tête commun : une colonne par demi-journée
    const entete = [
      [
        { content: "Nom Prénom", rowSpan: 2 },
        ...props.jours.map((jour) => ({
          content: jourCourt(jour),
          colSpan: 2,
          styles: { halign: "center" as const },
        })),
      ],
      props.jours.flatMap(() => [
        { content: "Matin", styles: { halign: "center" as const } },
        { content: "Après-midi", styles: { halign: "center" as const } },
      ]),
    ];

    const lignesVides = (noms: string[]) =>
      noms.map((nom) => [nom, ...props.jours.flatMap(() => ["", ""])]);

    const optionsSignature = {
      bodyStyles: { minCellHeight: 12 },
      columnStyles: { 0: { cellWidth: 55, fontStyle: "bold" as const } },
      alternateRowStyles: { fillColor: [255, 255, 255] as [number, number, number] },
    };

    y = titreSection(doc, y, "Stagiaires");
    y = tableau(doc, y, {
      head: entete,
      body: props.stagiaires.length > 0 ? lignesVides(props.stagiaires) : [["Aucun stagiaire inscrit."]],
      ...optionsSignature,
    });

    y = titreSection(doc, y, "Formateurs");
    tableau(doc, y, {
      head: entete,
      body: props.formateurs.length > 0 ? lignesVides(props.formateurs) : [["Aucun formateur affecté."]],
      ...optionsSignature,
    });

    piedsDePage(doc, `Feuille d'émargement · ${props.code} ${periode}`);
    doc.save(nomFichier("emargement", props.code, props.dateDebut));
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