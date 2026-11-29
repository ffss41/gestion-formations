import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const ROLES: Record<string, string> = {
  administrateur: "Administrateur",
  responsable: "Responsable formation",
  formateur: "Formateur",
  consultation: "Consultation",
};

const MESSAGES: Record<string, { texte: string; erreur?: boolean }> = {
  ok: { texte: "Mot de passe modifié." },
  court: { texte: "Le mot de passe doit contenir au moins 10 caractères.", erreur: true },
  different: { texte: "Les deux mots de passe ne sont pas identiques.", erreur: true },
};

export default async function MonCompte({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { data: profil } = await supabase
    .from("profils")
    .select("role, personnes(nom, prenom)")
    .eq("user_id", user!.id)
    .maybeSingle();

  async function changerMotDePasse(formData: FormData) {
    "use server";
    const motDePasse = String(formData.get("mot_de_passe") ?? "");
    const confirmation = String(formData.get("confirmation") ?? "");
    if (motDePasse.length < 10) redirect("/compte?message=court");
    if (motDePasse !== confirmation) redirect("/compte?message=different");
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({ password: motDePasse });
    if (error) throw new Error(error.message);
    redirect("/compte?message=ok");
  }

  const infoMessage = message ? MESSAGES[message] : undefined;
  const champ = "w-full rounded-[10px] border px-3 py-2 border-[#d6dde9]";

  return (
    <main className="max-w-lg p-6 lg:p-8">
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Mon compte</h1>

      <p className="text-sm"><strong>E-mail :</strong> {user?.email}</p>
      <p className="text-sm"><strong>Rôle :</strong> {profil ? ROLES[profil.role] : "Aucun accès"}</p>
      {(profil as any)?.personnes && (
        <p className="text-sm">
          <strong>Fiche :</strong> {(profil as any).personnes.nom} {(profil as any).personnes.prenom}
        </p>
      )}

      {infoMessage && (
        <p className={`mt-4 text-sm ${infoMessage.erreur ? "text-red-600" : "text-green-600"}`}>
          {infoMessage.texte}
        </p>
      )}

      <form action={changerMotDePasse} className="mt-6 space-y-3 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <p className="font-medium">Changer mon mot de passe</p>
        <label className="block">
          <span className="text-sm">Nouveau mot de passe (10 caractères minimum)</span>
          <input name="mot_de_passe" type="password" minLength={10} required className={champ} />
        </label>
        <label className="block">
          <span className="text-sm">Confirmation</span>
          <input name="confirmation" type="password" minLength={10} required className={champ} />
        </label>
        <button className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">Changer</button>
      </form>
    </main>
  );
}