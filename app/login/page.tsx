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

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <form action={seConnecter} className="w-full max-w-sm space-y-4 rounded-lg border p-6">
        <h1 className="text-xl font-semibold">Gestion des formations</h1>
        {erreur && (
          <p className="text-sm text-red-600">E-mail ou mot de passe incorrect.</p>
        )}
        <input name="email" type="email" required placeholder="E-mail"
          className="w-full rounded border px-3 py-2" />
        <input name="password" type="password" required placeholder="Mot de passe"
          className="w-full rounded border px-3 py-2" />
        <button type="submit" className="w-full rounded bg-blue-700 px-3 py-2 text-white">
          Se connecter
        </button>
      </form>
    </main>
  );
}