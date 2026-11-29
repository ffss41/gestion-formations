import Link from "next/link";

export default function AccesRefuse() {
  return (
    <main className="max-w-lg p-6 lg:p-8">
      <h1 className="mb-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Accès réservé</h1>
      <p className="mb-2 text-sm">Ton rôle ne te permet pas d'ouvrir cette page.</p>
      <p className="mb-6 text-sm opacity-70">
        Un formateur n'a accès qu'aux sessions où il est affecté. Si tu penses qu'il s'agit d'une
        erreur, contacte un administrateur.
      </p>
      <Link href="/" className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">Retour à l'accueil</Link>
    </main>
  );
}