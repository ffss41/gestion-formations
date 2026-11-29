import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Écrans réservés aux administrateurs et responsables formation
const ECRANS_GESTION = [
  /^\/catalogue\/.+/,            // création, fiche, référentiel, cas concrets
  /^\/personnes\/.+/,            // création et fiches personnes
  /^\/sessions\/nouvelle$/,
  /^\/sessions\/[^/]+\/modifier$/,
  /^\/salles/,                   // salles de formation et plans d'accès
];

// Écrans de saisie d'une session : gestionnaires ou formateurs affectés
const ECRAN_SAISIE = /^\/sessions\/([0-9a-f-]{36})\/(appel|grille|stagiaire|cas-concrets)/;

// Pages accessibles sans rôle
const PAGES_SANS_ROLE = ["/", "/compte", "/acces-refuse"];

// Pages du planning et du simulateur : elles gèrent elles-mêmes leurs accès
// (secouristes : code + téléphone, Traccar : identifiant du véhicule, responsables : rôles du planning,
//  stagiaires du simulateur : code d'exercice sans compte, animateurs : sim_est_animateur)
const PAGES_AUTONOMES = /^\/(admin|app|api|icone|portail|simulateur)(\/|$)|^\/manifest\.webmanifest$/;

export async function proxy(request: NextRequest) {
  if (PAGES_AUTONOMES.test(request.nextUrl.pathname)) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const chemin = request.nextUrl.pathname;
  const redirection = (vers: string) => {
    const url = request.nextUrl.clone();
    url.pathname = vers;
    url.search = "";
    return NextResponse.redirect(url);
  };

  // Rafraîchit la session et renvoie vers /login si personne n'est connecté
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return chemin.startsWith("/login") ? response : redirection("/login");
  }
  if (chemin.startsWith("/login")) return response;

  // --- Contrôle des accès selon le rôle ---
  const { data: role } = await supabase.rpc("mon_role");
  const gestionnaire = role === "administrateur" || role === "responsable";

  if (!role) {
    return PAGES_SANS_ROLE.includes(chemin) ? response : redirection("/acces-refuse");
  }

  if (chemin.startsWith("/utilisateurs") && role !== "administrateur") {
    return redirection("/acces-refuse");
  }

  if (!gestionnaire && ECRANS_GESTION.some((motif) => motif.test(chemin))) {
    return redirection("/acces-refuse");
  }

  const saisie = chemin.match(ECRAN_SAISIE);
  if (saisie && !gestionnaire) {
    const { data: autorise } = await supabase.rpc("peut_saisir_session", { sid: saisie[1] });
    if (autorise !== true) return redirection("/acces-refuse");
  }

  return response;
}

// S'applique à toutes les pages, sauf aux images et fichiers techniques
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
