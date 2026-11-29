import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";
import { ASSOCIATION } from "@/lib/association";
import PdfEmargement from "@/components/PdfEmargement";

// Liste tous les jours entre deux dates (incluses)
function joursEntre(debut: string, fin: string) {
  const jours: string[] = [];
  const d = new Date(debut + "T00:00:00Z");
  const f = new Date(fin + "T00:00:00Z");
  while (d <= f) {
    jours.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return jours;
}

function trierParNom(liste: any[]) {
  return [...liste].sort((a, b) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
}

export default async function Emargement({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("*, types_formation(code, libelle)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");

  const { data: affectations } = await supabase
    .from("affectations")
    .select("id, role, personnes(nom, prenom)")
    .eq("session_id", id);

  const stagiaires = trierParNom(inscriptions ?? []);
  const formateurs = trierParNom(affectations ?? []);
  const jours = joursEntre(s.date_debut, s.date_fin);
  const tf = (s as any).types_formation;

  // Noms prêts à être envoyés au bouton PDF
  const nomsStagiaires = stagiaires.map((i: any) => `${i.personnes?.nom} ${i.personnes?.prenom}`);
  const nomsFormateurs = formateurs.map(
    (a: any) => `${a.personnes?.nom} ${a.personnes?.prenom}${a.role === "referent" ? " (référent)" : ""}`
  );

  const enTeteJours = (
    <>
      <tr>
        <th rowSpan={2} className="border border-black p-1 text-left">Nom Prénom</th>
        {jours.map((j) => (
          <th key={j} colSpan={2} className="border border-black p-1">{dateFr(j)}</th>
        ))}
      </tr>
      <tr>
        {jours.map((j) => (
          <th key={j} colSpan={2} className="border border-black p-0">
            <div className="grid grid-cols-2">
              <span className="border-r border-black p-1 font-normal">Matin</span>
              <span className="p-1 font-normal">Après-midi</span>
            </div>
          </th>
        ))}
      </tr>
    </>
  );

  const ligneSignature = (cle: string, nom: string) => (
    <tr key={cle}>
      <td className="whitespace-nowrap border border-black px-2 py-4">{nom}</td>
      {jours.map((j) => (
        <td key={j} colSpan={2} className="border border-black p-0">
          <div className="grid h-12 grid-cols-2">
            <span className="border-r border-black" />
            <span />
          </div>
        </td>
      ))}
    </tr>
  );

  return (
    <main className="min-h-screen bg-white p-6 text-black">
      <div className="mb-6 flex items-center gap-4">
        <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
        <PdfEmargement
          code={tf?.code ?? ""}
          libelle={tf?.libelle ?? ""}
          dateDebut={s.date_debut}
          dateFin={s.date_fin}
          horaires={s.horaires}
          lieu={s.lieu}
          jours={jours}
          stagiaires={nomsStagiaires}
          formateurs={nomsFormateurs}
        />
      </div>

      <header className="mb-4 flex justify-between gap-4 text-sm">
        <div>
          <p className="font-semibold">{ASSOCIATION.nomComplet}</p>
          <p>{ASSOCIATION.adresse}</p>
          <p>{ASSOCIATION.email} · {ASSOCIATION.telephone}</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-bold uppercase">Feuille d'émargement</p>
          <p className="font-semibold">{tf?.code} — {tf?.libelle}</p>
          <p>
            Du {dateFr(s.date_debut)} au {dateFr(s.date_fin)}
            {s.horaires && ` · ${s.horaires}`}
          </p>
          {s.lieu && <p>Lieu : {s.lieu}</p>}
        </div>
      </header>

      <h2 className="mb-1 font-semibold">Stagiaires ({stagiaires.length})</h2>
      <table className="mb-6 w-full border-collapse text-xs">
        <thead>{enTeteJours}</thead>
        <tbody>
          {stagiaires.map((i: any) => ligneSignature(i.id, `${i.personnes?.nom} ${i.personnes?.prenom}`))}
          {stagiaires.length === 0 && (
            <tr><td colSpan={jours.length * 2 + 1} className="border border-black p-2">Aucun stagiaire inscrit.</td></tr>
          )}
        </tbody>
      </table>

      <h2 className="mb-1 font-semibold">Formateurs</h2>
      <table className="w-full border-collapse text-xs">
        <thead>{enTeteJours}</thead>
        <tbody>
          {formateurs.map((a: any) =>
            ligneSignature(
              a.id,
              `${a.personnes?.nom} ${a.personnes?.prenom}${a.role === "referent" ? " (référent)" : ""}`
            )
          )}
          {formateurs.length === 0 && (
            <tr><td colSpan={jours.length * 2 + 1} className="border border-black p-2">Aucun formateur affecté.</td></tr>
          )}
        </tbody>
      </table>
    </main>
  );
}