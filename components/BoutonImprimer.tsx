"use client";

// Ouvre la fenêtre d'impression du navigateur (impression ou PDF)
export default function BoutonImprimer() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded bg-blue-700 px-4 py-2 text-white print:hidden"
    >
      Imprimer / Enregistrer en PDF
    </button>
  );
}