import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function Accueil() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  async function seDeconnecter() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
      <h1 className="text-2xl font-semibold">Gestion des formations — FFSS 41</h1>
      <p>Connecté en tant que {user.email}</p>
      <Link href="/catalogue" className="underline">Catalogue des formations</Link>
      <Link href="/personnes" className="underline">Personnes</Link>
      <Link href="/sessions" className="underline">Sessions</Link>
      <form action={seDeconnecter}>
        <button className="rounded border px-3 py-2">Se déconnecter</button>
      </form>
    </main>
  );
}