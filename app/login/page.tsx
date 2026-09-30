import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { erreur } = await searchParams;

  async function seConnecter(formData: FormData) {
    "use server";
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: String(formData.get("email")),
      password: String(formData.get("password")),
    });
    if (error) redirect("/login?erreur=1");
    redirect("/");
  }

  const champ = "mt-1.5 w-full rounded-lg border border-[#cfd6e4] px-3 py-2.5 font-normal";

  return (
    <div className="grid min-h-[calc(100vh-2rem)] lg:grid-cols-2">
      {/* ----- Panneau de gauche : identité ----- */}
      <section className="flex flex-col items-center justify-center gap-6 bg-[#243e79] px-10 py-16 text-center">
        <span className="flex h-36 w-36 items-center justify-center rounded-full bg-white shadow-lg">
          <Image src="/logo.svg" alt="FFSS" width={108} height={108} priority />
        </span>
        <div>
          <h1 className="text-4xl text-white">Gestion des formations</h1>
          <p className="mt-2 text-[#d5dcec]">FFSS 41 — Loir-et-Cher</p>
        </div>
        <span className="h-1 w-16 rounded-full bg-[#ffca08]" />
        <p className="max-w-sm text-sm text-[#d5dcec]">
          Sessions, suivi pédagogique, cas concrets et formations continues.
        </p>
      </section>

      {/* ----- Panneau de droite : formulaire ----- */}
      <main className="m-0 flex items-center justify-center rounded-none px-8 py-16 shadow-none">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Connexion</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">
            Accès réservé aux membres de l'association.
          </p>

          {erreur && (
            <p className="mb-4 rounded-lg bg-[#fde4e4] p-3 text-sm text-[#a3161c]">
              E-mail ou mot de passe incorrect.
            </p>
          )}

          <form action={seConnecter} className="space-y-4">
            <label className="block text-sm font-medium">
              E-mail
              <input name="email" type="email" required autoComplete="email" className={champ} />
            </label>
            <label className="block text-sm font-medium">
              Mot de passe
              <input name="password" type="password" required autoComplete="current-password" className={champ} />
            </label>
            <button type="submit" className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white">
              Se connecter
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}