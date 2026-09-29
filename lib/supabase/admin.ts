import { createClient } from "@supabase/supabase-js";

// ⚠️ Client avec tous les droits : à utiliser uniquement côté serveur,
// et seulement après avoir vérifié que l'utilisateur est administrateur.
export function createAdminClient() {
  const cle = process.env.SUPABASE_SECRET_KEY;
  if (!cle) throw new Error("La variable SUPABASE_SECRET_KEY est manquante.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, cle, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}