import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";
import { ASSOCIATION } from "@/lib/association";
import PdfConvocations from "@/components/PdfConvocations";

function trierParNom(liste: any[]) {
  return [...liste].sort((a, b) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
}

export default async function Convocations({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ stagiaire?: string }>;
}) {
  const { id } = await params;
  const { stagiaire } = await searchParams;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("*, types_formation(code, libelle, duree_heures)")
    .eq("id", id)
    .single();
  if (!s) notFound();
  const tf = (s as any).types_formation;

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const tous = trierParNom(inscriptions ?? []);

  // Salles actives, avec l'adresse publique de leur plan
  const { data: sallesData } = await supabase
    .from("salles")
    .select("id, nom, adresse, indications, plan_chemin")
    .eq("actif", true)
    .order("nom");
  const salles = (sallesData ?? []).map((salle: any) => ({
    id: salle.id,
    nom: salle.nom,
    adresse: salle.adresse,
    indications: salle.indications,
    planUrl: salle.plan_chemin
      ? supabase.storage.from("plans-acces").getPublicUrl(salle.plan_chemin).data.publicUrl
      : null,
  }));

  // Une seule convocation si un stagiaire est choisi, sinon toutes
  const aImprimer = stagiaire ? tous.filter((i: any) => i.id === stagiaire) : tous;
  const destinataires = aImprimer.map((i: any) => `${i.personnes?.prenom} ${i.personnes?.nom}`);

  const aujourdhui = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
  const surUnJour = s.date_debut === s.date_fin;

  return (
    <main className="min-h-screen bg-white p-6 text-black">
      {/* ----- Commandes ----- */}
      <div className="mb-8 space-y-4">
        <div className="flex items-center gap-4">
          <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
          <PdfConvocations
            code={tf?.code ?? ""}
            libelle={tf?.libelle ?? ""}
            dureeHeures={tf?.duree_heures ?? null}
            dateDebut={s.date_debut}
            dateFin={s.date_fin}
            horaires={s.horaires}
            lieu={s.lieu}
            notes={s.notes}
            destinataires={destinataires}
            salles={salles}
          />
        </div>
        <p className="text-sm">
          {stagiaire
            ? "Une seule convocation affichée."
            : `${tous.length} convocation(s) : une par page dans le PDF.`}{" "}
          {stagiaire && (
            <Link href={`/sessions/${id}/convocations`} className="underline">Afficher toutes</Link>
          )}
        </p>
        {!stagiaire && tous.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer underline">Une seule convocation</summary>
            <ul className="mt-2 list-disc pl-6">
              {tous.map((i: any) => (
                <li key={i.id}>
                  <Link href={`/sessions/${id}/convocations?stagiaire=${i.id}`} className="underline">
                    {i.personnes?.nom} {i.personnes?.prenom}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
        {tous.length === 0 && <p className="text-sm">Aucun stagiaire inscrit.</p>}
        <hr />
      </div>

      {/* ----- Aperçu des convocations ----- */}
      {aImprimer.map((i: any, index: number) => (
        <article
          key={i.id}
          className={`mx-auto max-w-2xl text-sm leading-relaxed ${index < aImprimer.length - 1 ? "mb-16" : ""}`}
        >
          <header className="mb-10">
            <p className="font-semibold">{ASSOCIATION.nomComplet}</p>
            <p>{ASSOCIATION.adresse}</p>
            <p>{ASSOCIATION.email} · {ASSOCIATION.telephone}</p>
          </header>

          <p className="mb-10 text-right">
            <strong>{i.personnes?.prenom} {i.personnes?.nom}</strong>
            <br />
            Le {aujourdhui}
          </p>

          <h1 className="mb-8 text-center text-xl font-bold uppercase">Convocation</h1>

          <p className="mb-4">Madame, Monsieur,</p>

          <p className="mb-4">
            Nous avons le plaisir de vous confirmer votre inscription à la formation{" "}
            <strong>{tf?.libelle} ({tf?.code})</strong>, organisée par {ASSOCIATION.nom}.
          </p>

          <div className="mb-4 rounded-[10px] border border-black p-4">
            <p>
              <strong>Date{surUnJour ? "" : "s"} :</strong>{" "}
              {surUnJour
                ? `le ${dateFr(s.date_debut)}`
                : `du ${dateFr(s.date_debut)} au ${dateFr(s.date_fin)}`}
            </p>
            {s.horaires && <p><strong>Horaires :</strong> {s.horaires}</p>}
            {s.lieu && <p><strong>Lieu :</strong> {s.lieu}</p>}
            {tf?.duree_heures && <p><strong>Durée :</strong> {tf.duree_heures} heures</p>}
          </div>

          {s.notes && (
            <div className="mb-4">
              <p className="font-semibold">Informations complémentaires :</p>
              <p className="whitespace-pre-line">{s.notes}</p>
            </div>
          )}

          <p className="mb-4">
            La présence à l'intégralité de la formation est nécessaire à sa validation. Merci de vous
            présenter quelques minutes avant le début de la session. En cas d'empêchement, nous vous
            remercions de nous prévenir au plus tôt.
          </p>

          <p className="mb-12">
            Nous vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées.
          </p>

          <p className="text-right">
            Le responsable formation
            <br />
            {ASSOCIATION.nom}
          </p>
        </article>
      ))}
    </main>
  );
}