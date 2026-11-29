import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dateFr } from "@/lib/sessions";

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

export default async function Appel({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ jour?: string; demi?: string }>;
}) {
  const { id } = await params;
  const { jour: jourDemande, demi: demiDemandee } = await searchParams;
  const supabase = await createClient();

  const { data: s } = await supabase
    .from("sessions")
    .select("id, date_debut, date_fin, types_formation(code)")
    .eq("id", id)
    .single();
  if (!s) notFound();

  const jours = joursEntre(s.date_debut, s.date_fin);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const jour =
    jourDemande && jours.includes(jourDemande)
      ? jourDemande
      : jours.includes(aujourdhui) ? aujourdhui : jours[0];
  const demi = demiDemandee === "apres_midi" ? "apres_midi" : "matin";
  const page = `/sessions/${id}/appel?jour=${jour}&demi=${demi}`;

  const { data: inscriptions } = await supabase
    .from("inscriptions")
    .select("id, personnes(nom, prenom)")
    .eq("session_id", id)
    .eq("statut", "inscrit");

  const stagiaires = (inscriptions ?? []).sort((a: any, b: any) =>
    `${a.personnes?.nom} ${a.personnes?.prenom}`.localeCompare(
      `${b.personnes?.nom} ${b.personnes?.prenom}`
    )
  );
  const ids = stagiaires.map((i: any) => i.id);

  const { data: presences } = ids.length
    ? await supabase
        .from("presences")
        .select("inscription_id, present")
        .eq("jour", jour)
        .eq("demi_journee", demi)
        .in("inscription_id", ids)
    : { data: [] };

  const etat = new Map((presences ?? []).map((p: any) => [p.inscription_id, p.present]));
  const nonSaisis = ids.filter((i: string) => !etat.has(i));
  const nbPresents = [...etat.values()].filter((v) => v).length;
  const nbAbsents = [...etat.values()].filter((v) => !v).length;

  // --- Actions ---

  async function marquer(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.from("presences").upsert(
      {
        inscription_id: String(formData.get("inscription_id")),
        jour,
        demi_journee: demi,
        present: formData.get("present") === "1",
      },
      { onConflict: "inscription_id,jour,demi_journee" }
    );
    if (error) throw new Error(error.message);
    redirect(page);
  }

  async function tousLesAutresPresents() {
    "use server";
    if (nonSaisis.length === 0) redirect(page);
    const supabase = await createClient();
    const { error } = await supabase.from("presences").upsert(
      nonSaisis.map((inscriptionId: string) => ({
        inscription_id: inscriptionId,
        jour,
        demi_journee: demi,
        present: true,
      })),
      { onConflict: "inscription_id,jour,demi_journee" }
    );
    if (error) throw new Error(error.message);
    redirect(page);
  }

  const onglet = (actif: boolean) =>
    `rounded-full px-3 py-2 text-sm font-semibold ${actif ? "bg-blue-700 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`;

  return (
    <main className="mx-auto max-w-xl p-4">
      <Link href={`/sessions/${id}`} className="text-sm font-semibold no-underline hover:underline">← Session</Link>
      <h1 className="mt-3 font-titre text-[21px] font-bold text-[#1a2e5c]">Appel — {(s as any).types_formation?.code}</h1>

      {/* Choix du jour */}
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {jours.map((j) => (
          <Link key={j} href={`/sessions/${id}/appel?jour=${j}&demi=${demi}`}
            className={`shrink-0 ${onglet(j === jour)}`}>
            {dateFr(j).slice(0, 5)}
          </Link>
        ))}
      </div>

      {/* Matin / après-midi */}
      <div className="mt-2 flex gap-2">
        <Link href={`/sessions/${id}/appel?jour=${jour}&demi=matin`} className={`flex-1 text-center ${onglet(demi === "matin")}`}>
          Matin
        </Link>
        <Link href={`/sessions/${id}/appel?jour=${jour}&demi=apres_midi`} className={`flex-1 text-center ${onglet(demi === "apres_midi")}`}>
          Après-midi
        </Link>
      </div>

      <p className="mt-4 text-sm">
        <span className="text-green-600">{nbPresents} présent(s)</span> ·{" "}
        <span className="text-red-600">{nbAbsents} absent(s)</span> ·{" "}
        <span className="opacity-70">{nonSaisis.length} non saisi(s)</span>
      </p>

      {/* Liste des stagiaires */}
      <ul className="mt-3 divide-y rounded-[14px] border border-[#e3e8f1] bg-white">
        {stagiaires.map((i: any) => {
          const present = etat.get(i.id);
          return (
            <li key={i.id} className="flex items-center gap-2 p-3">
              <span className="flex-1">{i.personnes?.nom} {i.personnes?.prenom}</span>
              <form action={marquer}>
                <input type="hidden" name="inscription_id" value={i.id} />
                <input type="hidden" name="present" value="1" />
                <button className={`rounded-lg px-3 py-3 text-sm font-semibold ${present === true ? "bg-green-600 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`}>
                  Présent
                </button>
              </form>
              <form action={marquer}>
                <input type="hidden" name="inscription_id" value={i.id} />
                <input type="hidden" name="present" value="0" />
                <button className={`rounded-lg px-3 py-3 text-sm font-semibold ${present === false ? "bg-red-600 text-white" : "border border-[#d6dde9] bg-white text-[#243e79]"}`}>
                  Absent
                </button>
              </form>
            </li>
          );
        })}
        {stagiaires.length === 0 && <li className="p-3 text-sm opacity-70">Aucun stagiaire inscrit.</li>}
      </ul>

      {nonSaisis.length > 0 && (
        <form action={tousLesAutresPresents} className="mt-4">
          <button className="w-full rounded bg-green-600 px-4 py-3 text-white">
            Marquer les {nonSaisis.length} autre(s) présent(s)
          </button>
        </form>
      )}
    </main>
  );
}