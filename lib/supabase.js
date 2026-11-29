import { createClient } from '@supabase/supabase-js';
import { createBrowserClient } from '@supabase/ssr';

const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL;

// Les formations utilisent PUBLISHABLE_KEY, l'ancien planning ANON_KEY : on accepte les deux
const CLE_PUBLIQUE =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Client "public" : utilisé par les responsables connectés.
// Dans le navigateur, la connexion est gardée dans des cookies,
// partagés avec le logiciel des formations (une seule connexion pour tout).
export const supabase =
  typeof window !== 'undefined'
    ? createBrowserClient(URL_SUPABASE, CLE_PUBLIQUE)
    : createClient(URL_SUPABASE, CLE_PUBLIQUE, { auth: { persistSession: false } });

// Clé secrète (formations : SECRET_KEY, ancien planning : SERVICE_ROLE_KEY)
export function cleSecrete() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

// Client "serveur" : utilisé UNIQUEMENT côté serveur (jamais dans le navigateur)
// pour les secouristes, Traccar et la gestion des comptes
export function supabaseServeur() {
  return createClient(URL_SUPABASE, cleSecrete(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
