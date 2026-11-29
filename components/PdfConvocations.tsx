"use client";

import { useState } from "react";
import { dateFr } from "@/lib/sessions";
import { ASSOCIATION } from "@/lib/association";

type Salle = {
  id: string;
  nom: string;
  adresse: string;
  indications: string | null;
  planUrl: string | null;
};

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
  salles: Salle[];
};

// Télécharge une image et la prépare pour le PDF (données, format, proportions)
async function chargerImage(url: string) {
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error("Image introuvable");
  const blob = await reponse.blob();
  const donnees: string = await new Promise((ok, echec) => {
    const lecteur = new FileReader();
    lecteur.onload = () => ok(lecteur.result as string);
    lecteur.onerror = echec;
    lecteur.readAsDataURL(blob);
  });
  const dimensions: { largeur: number; hauteur: number } = await new Promise((ok, echec) => {
    const image = new window.Image();
    image.onload = () => ok({ largeur: image.naturalWidth, hauteur: image.naturalHeight });
    image.onerror = echec;
    image.src = donnees;
  });
  return {
    donnees,
    format: blob.type === "image/png" ? "PNG" : "JPEG",
    ratio: dimensions.hauteur / dimensions.largeur,
  };
}

export default function PdfConvocations(props: Props) {
  // Présélectionne la salle dont le nom correspond au lieu de la session
  const correspondance = props.salles.find(
    (s) => props.lieu && s.nom.trim().toLowerCase() === props.lieu.trim().toLowerCase()
  );
  const [ouvert, setOuvert] = useState(false);
  const [salleId, setSalleId] = useState<string>(correspondance?.id ?? props.salles[0]?.id ?? "");
  const [enCours, setEnCours] = useState(false);

  const salleChoisie = props.salles.find((s) => s.id === salleId) ?? null;

  function ouvrir() {
    if (props.destinataires.length === 0) {
      alert("Aucun stagiaire inscrit : il n'y a pas de convocation à générer.");
      return;
    }
    setOuvert(true);
  }

  async function generer() {
    setEnCours(true);

    // Chargé seulement au clic
    const {
      creerDocument,
      dessinerBandeau,
      blocInfos,
      titreSection,
      paragraphe,
      verifierPlace,
      nomFichier,
      largeurPage,
      hauteurPage,
      MARGE,
      PDF_COULEURS,
    } = await import("@/lib/pdf");

    // Plan d'accès de la salle, préparé une seule fois
    let plan: Awaited<ReturnType<typeof chargerImage>> | null = null;
    if (salleChoisie?.planUrl) {
      try {
        plan = await chargerImage(salleChoisie.planUrl);
      } catch {
        alert("Le plan d'accès n'a pas pu être chargé : les convocations seront générées sans plan.");
      }
    }

    const surUnJour = props.dateDebut === props.dateFin;
    const periode = surUnJour
      ? `le ${dateFr(props.dateDebut)}`
      : `du ${dateFr(props.dateDebut)} au ${dateFr(props.dateFin)}`;
    const titre = "Convocation";
    const sousTitre = `${props.code} — ${props.libelle} · ${periode}`;
    const editeLe = new Date().toLocaleDateString("fr-FR", { dateStyle: "long" });

    const { doc } = creerDocument({ titre, sousTitre });
    const largeurUtile = largeurPage(doc) - 2 * MARGE;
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
          ["Durée", props.dureeHeures ? `${props.dureeHeures} heures` : "—"],
        ],
        1
      );

      // Lieu de formation : texte à gauche, plan à droite
      y = titreSection(doc, y, "Lieu de formation");
      if (salleChoisie) {
        y = verifierPlace(doc, y, 62);
        const largeurTexte = plan ? largeurUtile * 0.45 : largeurUtile;
        let yTexte = y;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(...PDF_COULEURS.marine);
        doc.text(salleChoisie.nom, MARGE, yTexte);
        yTexte += 5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(...PDF_COULEURS.texte);
        const adresse = doc.splitTextToSize(salleChoisie.adresse, largeurTexte);
        doc.text(adresse, MARGE, yTexte);
        yTexte += adresse.length * 4.5 + 2;

        if (salleChoisie.indications) {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8.5);
          doc.setTextColor(...PDF_COULEURS.gris);
          const indications = doc.splitTextToSize(salleChoisie.indications, largeurTexte);
          doc.text(indications, MARGE, yTexte);
          yTexte += indications.length * 4;
        }

        let yImage = y;
        if (plan) {
          // Le plan garde ses proportions, dans un cadre de 50 % de la largeur et 60 mm de haut
          let largeurImage = largeurUtile * 0.5;
          let hauteurImage = largeurImage * plan.ratio;
          if (hauteurImage > 60) {
            hauteurImage = 60;
            largeurImage = hauteurImage / plan.ratio;
          }
          const x = largeurPage(doc) - MARGE - largeurImage;
          doc.addImage(plan.donnees, plan.format, x, y - 3, largeurImage, hauteurImage);
          doc.setDrawColor(...PDF_COULEURS.bordure);
          doc.setLineWidth(0.3);
          doc.rect(x, y - 3, largeurImage, hauteurImage, "S");
          yImage = y - 3 + hauteurImage;
        }
        y = Math.max(yTexte, yImage) + 6;
      } else {
        y = paragraphe(doc, y, props.lieu ?? "À préciser");
      }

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
      y = verifierPlace(doc, y, 18);
      const droite = largeurPage(doc) - MARGE;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...PDF_COULEURS.marine);
      doc.text("Le responsable formation", droite, y + 4, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...PDF_COULEURS.texte);
      doc.text(ASSOCIATION.nom, droite, y + 9, { align: "right" });
      y += 15;

      // Contact, sur une ligne
      paragraphe(
        doc,
        y,
        `Contact : ${ASSOCIATION.nomComplet} · ${ASSOCIATION.email} · ${ASSOCIATION.telephone}`,
        { taille: 8 }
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

    setEnCours(false);
    setOuvert(false);
  }

  return (
    <>
      <button
        onClick={ouvrir}
        className="rounded-[10px] bg-blue-700 px-4 py-2 text-sm font-semibold text-white print:hidden"
      >
        Télécharger le PDF
      </button>

      {ouvert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <h2 className="font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Dans quelle salle a lieu la formation ?</h2>
            <p className="mb-4 text-sm text-slate-500">
              L'adresse et le plan d'accès seront ajoutés sur chaque convocation.
            </p>

            {/* Choix de la salle */}
            <div className="space-y-2">
              {props.salles.map((s) => (
                <label
                  key={s.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-[14px] border p-3 border-[#e3e8f1] bg-white ${
                    salleId === s.id ? "border-[#243e79] bg-[#eef2f9]" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="salle"
                    checked={salleId === s.id}
                    onChange={() => setSalleId(s.id)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block font-semibold text-[#243e79]">{s.nom}</span>
                    <span className="block whitespace-pre-line text-sm text-slate-600">{s.adresse}</span>
                  </span>
                </label>
              ))}
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-[14px] border p-3 border-[#e3e8f1] bg-white ${
                  salleId === "" ? "border-[#243e79] bg-[#eef2f9]" : ""
                }`}
              >
                <input
                  type="radio"
                  name="salle"
                  checked={salleId === ""}
                  onChange={() => setSalleId("")}
                  className="mt-1"
                />
                <span>
                  <span className="block font-semibold">Aucune salle</span>
                  <span className="block text-sm text-slate-600">
                    Utiliser le lieu de la session : {props.lieu ?? "non renseigné"}
                  </span>
                </span>
              </label>
            </div>

            {props.salles.length === 0 && (
              <p className="mt-3 text-sm text-slate-600">
                Aucune salle enregistrée. Un responsable formation peut en ajouter dans la rubrique « Salles ».
              </p>
            )}

            {/* Aperçu de la salle choisie */}
            {salleChoisie && (
              <div className="mt-4 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
                <p className="text-sm font-semibold text-[#243e79]">Aperçu</p>
                <p className="whitespace-pre-line text-sm">{salleChoisie.adresse}</p>
                {salleChoisie.indications && (
                  <p className="mt-1 whitespace-pre-line text-sm italic text-slate-600">
                    {salleChoisie.indications}
                  </p>
                )}
                {salleChoisie.planUrl ? (
                  <img
                    src={salleChoisie.planUrl}
                    alt={`Plan d'accès — ${salleChoisie.nom}`}
                    className="mt-3 max-h-64 w-full rounded-[10px] border object-contain border-[#d6dde9]"
                  />
                ) : (
                  <p className="mt-2 text-sm text-slate-500">Cette salle n'a pas de plan d'accès.</p>
                )}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setOuvert(false)}
                disabled={enCours}
                className="rounded-[10px] border px-4 py-2 text-sm border-[#d6dde9]"
              >
                Annuler
              </button>
              <button
                onClick={generer}
                disabled={enCours}
                className="rounded-[10px] bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {enCours ? "Génération en cours…" : "Générer les convocations"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}