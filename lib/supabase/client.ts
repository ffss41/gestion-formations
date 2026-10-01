import { createBrowserClient } from "@supabase/ssr";

// Connexion à Supabase depuis le navigateur (utilisée pour l'envoi des plans d'accès)
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!
  );
}