import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";

function nomComplet(p: any) {
  return p ? `${p.nom} ${p.prenom}` : "—";
}

function symbole(atteint: boolean | null) {
  return atteint === true ? "✓" : atteint === false ? "✗" : "…";
}

function couleurSymbole(atteint: boolean | null) {
  return atteint === true ? "text-green-600" : atteint === false ? "text-red-600" : "opacity-60";
}

export default async function CasConcretsSession({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("id, referentiel_id, types_formation(code)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const { data: casData } = await supabase
    .from("cas_concrets")
    .select("id, numero, titre")
    .eq("referentiel_id", s.referentiel_id)
    .order("numero");
  const cas = casData ?? [];

  const { data: inscriptionsData } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");
  const stagiaires = (inscriptionsData ?? []).sort((a: any, b: any) =>
    nomComplet(a.personnes).localeCompare(nomComplet(b.personnes))
  );

  const { data: passagesData } = await supabase
    .from("passages")
    .select(
      "id, jour, cas_concret_id, cas_concrets(numero, titre), evaluateur_1:personnes!evaluateur_1_id(nom, prenom), evaluateur_2:personnes!evaluateur_2_id(nom, prenom), passage_stagiaires(id, rang, objectif_atteint, inscription_id, inscriptions(personnes(nom, prenom)))"
    )
    .eq("session_id", id)
    .order("jour", { ascending: false });
  const passages = (passagesData ?? []) as any[];

  // Résultats par stagiaire et par cas (un stagiaire peut passer plusieurs fois le même cas)
  const resultats = new Map<string, (boolean | null)[]>();
  for (const p of [...passages].reverse()) {
    for (const ps of p.passage_stagiaires) {
      const cle = `${ps.inscription_id}__${p.cas_concret_id}`;
      resultats.set(cle, [...(resultats.get(cle) ?? []), ps.objectif_atteint]);
    }
  }

  return (
    <main className="max-w-6xl p-6 lg:p-8">
      <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
      <div className="my-4 flex items-center justify-between gap-4">
        <h1 className="font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">
          Cas concrets — {(s as any).types_formation?.code}
        </h1>
        {cas.length > 0 && (
          <Link href={`/sessions/${id}/cas-concrets/nouveau`} className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">
            + Nouveau passage
          </Link>
        )}
      </div>

      {cas.length === 0 ? (
        <p className="text-sm">
          Aucun cas concret dans la banque de cette session. Ajoute-les dans le catalogue, rubrique « Cas concrets ».
        </p>
      ) : (
        <>
          {/* ----- Tableau de suivi ----- */}
          <h2 className="mb-2 text-lg font-semibold">Suivi par stagiaire</h2>
          <p className="mb-2 text-xs opacity-70">
            ✓ objectif atteint · ✗ non atteint · … décision non prise · case vide : pas encore passé
          </p>
          <div className="mb-8 overflow-x-auto rounded-[14px] border border-[#e3e8f1] bg-white">
            <table className="border-collapse text-sm">
              <thead>
                <tr className="border-b">
                  <th className="sticky left-0 bg-[var(--background)] p-2 text-left">Stagiaire</th>
                  {cas.map((c) => (
                    <th key={c.id} title={c.titre} className="cursor-help p-2 text-center">
                      n°{c.numero}
                    </th>
                  ))}
                  <th className="p-2 text-left">Passages</th>
                </tr>
              </thead>
              <tbody>
                {stagiaires.map((i: any) => {
                  let total = 0;
                  return (
                    <tr key={i.id} className="border-b">
                      <td className="sticky left-0 whitespace-nowrap bg-[var(--background)] p-2 font-medium">
                        {nomComplet(i.personnes)}
                      </td>
                      {cas.map((c) => {
                        const liste = resultats.get(`${i.id}__${c.id}`) ?? [];
                        total += liste.length;
                        return (
                          <td key={c.id} className="p-2 text-center">
                            {liste.map((a, index) => (
                              <span key={index} className={`font-semibold ${couleurSymbole(a)}`}>{symbole(a)}</span>
                            ))}
                          </td>
                        );
                      })}
                      <td className="p-2">{total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ----- Liste des passages ----- */}
          <h2 className="mb-2 text-lg font-semibold">Passages ({passages.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="p-2">Date</th>
                  <th className="p-2">Cas concret</th>
                  <th className="p-2">Évaluateurs</th>
                  <th className="p-2">Secouristes</th>
                </tr>
              </thead>
              <tbody>
                {passages.map((p) => (
                  <tr key={p.id} className="border-b align-top">
                    <td className="whitespace-nowrap p-2">{dateFr(p.jour)}</td>
                    <td className="p-2">
                      <Link href={`/sessions/${id}/cas-concrets/${p.id}`} className="underline">
                        n°{p.cas_concrets?.numero} : {p.cas_concrets?.titre}
                      </Link>
                    </td>
                    <td className="p-2">
                      {nomComplet(p.evaluateur_1)}
                      {p.evaluateur_2 && <><br />{nomComplet(p.evaluateur_2)}</>}
                    </td>
                    <td className="p-2">
                      {[...p.passage_stagiaires]
                        .sort((a: any, b: any) => a.rang - b.rang)
                        .map((ps: any) => (
                          <div key={ps.id}>
                            <span className={`font-semibold ${couleurSymbole(ps.objectif_atteint)}`}>
                              {symbole(ps.objectif_atteint)}
                            </span>{" "}
                            {nomComplet(ps.inscriptions?.personnes)}
                          </div>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {passages.length === 0 && <p className="mt-2 text-sm opacity-70">Aucun passage pour l'instant.</p>}
          </div>
        </>
      )}
    </main>
  );
}