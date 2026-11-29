import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const NOMS_MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default async function Calendrier({
  searchParams,
}: {
  searchParams: Promise<{ mois?: string }>;
}) {
  const { mois } = await searchParams;
  const maintenant = new Date();
  const [annee, m] =
    mois && /^\d{4}-\d{2}$/.test(mois)
      ? mois.split("-").map(Number)
      : [maintenant.getFullYear(), maintenant.getMonth() + 1];

  const premier = new Date(Date.UTC(annee, m - 1, 1));
  const dernier = new Date(Date.UTC(annee, m, 0));
  const nbJours = dernier.getUTCDate();
  const decalage = (premier.getUTCDay() + 6) % 7; // lundi = première colonne

  const supabase = await createClient();
  const { data: sessions, error } = await supabase
    .from("sessions")
    .select("id, date_debut, date_fin, statut, types_formation(code)")
    .lte("date_debut", iso(dernier))
    .gte("date_fin", iso(premier))
    .neq("statut", "annulee")
    .order("date_debut");
  if (error) return <p className="p-6 text-red-600">Erreur : {error.message}</p>;

  // Cases du calendrier : vides avant le 1er et après le dernier jour
  const cases: (string | null)[] = [
    ...Array(decalage).fill(null),
    ...Array.from({ length: nbJours }, (_, i) => iso(new Date(Date.UTC(annee, m - 1, i + 1)))),
  ];
  while (cases.length % 7 !== 0) cases.push(null);

  const precedent = m === 1 ? `${annee - 1}-12` : `${annee}-${String(m - 1).padStart(2, "0")}`;
  const suivant = m === 12 ? `${annee + 1}-01` : `${annee}-${String(m + 1).padStart(2, "0")}`;
  const aujourdhui = iso(new Date());

  return (
    <main className="max-w-6xl p-6 lg:p-8">
      <Link href="/sessions" className="text-sm font-semibold no-underline hover:underline">← Liste des sessions</Link>

      <div className="my-4 flex items-center justify-between gap-4">
        <Link href={`/sessions/calendrier?mois=${precedent}`} className="rounded-lg border px-3 py-1 border-[#d6dde9]">←</Link>
        <h1 className="capitalize font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">{NOMS_MOIS[m - 1]} {annee}</h1>
        <Link href={`/sessions/calendrier?mois=${suivant}`} className="rounded-lg border px-3 py-1 border-[#d6dde9]">→</Link>
      </div>

      <div className="overflow-x-auto">
        <div className="grid min-w-[700px] grid-cols-7 border-l border-t text-sm">
          {JOURS.map((j) => (
            <div key={j} className="border-b border-r p-2 text-center font-medium">{j}</div>
          ))}
          {cases.map((jour, index) => {
            const duJour = jour
              ? (sessions ?? []).filter((s: any) => s.date_debut <= jour && s.date_fin >= jour)
              : [];
            return (
              <div
                key={index}
                className={`min-h-24 border-b border-r p-1 ${jour === aujourdhui ? "ring-2 ring-inset ring-blue-600" : ""}`}
              >
                {jour && <div className="mb-1 text-xs opacity-70">{Number(jour.slice(8))}</div>}
                <div className="space-y-1">
                  {duJour.map((s: any) => (
                    <Link
                      key={s.id}
                      href={`/sessions/${s.id}`}
                      className={`block truncate rounded px-1 text-xs ${
                        s.statut === "brouillon"
                          ? "border border-dashed border-blue-600"
                          : "bg-blue-700 text-white"
                      }`}
                    >
                      {s.types_formation?.code}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="mt-2 text-xs opacity-70">En pointillés : sessions en brouillon.</p>
    </main>
  );
}