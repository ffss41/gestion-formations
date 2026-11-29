import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const ROLES: Record<string, string> = {
  administrateur: "Administrateur",
  responsable: "Responsable formation",
  formateur: "Formateur",
  consultation: "Consultation",
};

const MESSAGES: Record<string, { texte: string; erreur?: boolean }> = {
  cree: { texte: "Compte créé. Communique l'adresse et le mot de passe provisoire à la personne." },
  modifie: { texte: "Modifications enregistrées." },
  mdp: { texte: "Nouveau mot de passe provisoire enregistré." },
  supprime: { texte: "Compte supprimé." },
  existe: { texte: "Un compte existe déjà avec cette adresse e-mail.", erreur: true },
  mdp_court: { texte: "Le mot de passe doit contenir au moins 10 caractères.", erreur: true },
  soi_meme: { texte: "Tu ne peux pas retirer ton propre rôle d'administrateur ni supprimer ton propre compte.", erreur: true },
  personne_liee: { texte: "Cette fiche personne est déjà reliée à un autre compte.", erreur: true },
  sans_acces: { texte: "Choisis un rôle formations ou coche « Accès au planning » : sinon le compte ne sert à rien.", erreur: true },
  suppression_impossible: {
    texte: "Ce compte a déjà saisi des données : il ne peut pas être supprimé. Passe-le plutôt en « Aucun accès ».",
    erreur: true,
  },
};

// Vérifie côté serveur que l'utilisateur est administrateur, et renvoie son identifiant
async function verifierAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: estAdmin } = await supabase.rpc("est_admin");
  if (!user || estAdmin !== true) redirect("/");
  return user.id;
}

function texteOuVide(valeur: FormDataEntryValue | null) {
  const texte = String(valeur ?? "").trim();
  return texte === "" ? null : texte;
}

// Donne ou retire l'accès au planning (table planning_responsables)
async function reglerAccesPlanning(userId: string, email: string | null, acces: boolean) {
  const admin = createAdminClient();
  if (acces) {
    // ignoreDuplicates : si l'accès existe déjà, on ne touche à rien
    const { error } = await admin
      .from("planning_responsables")
      .upsert({ user_id: userId, email, roles: ["RESPONSABLE"] }, { onConflict: "user_id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await admin.from("planning_responsables").delete().eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}

export default async function Utilisateurs({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: estAdmin } = await supabase.rpc("est_admin");

  if (estAdmin !== true) {
    return (
      <main className="max-w-3xl p-6 lg:p-8">
        <p className="mt-4 text-sm">Cet écran est réservé aux administrateurs.</p>
      </main>
    );
  }

  const admin = createAdminClient();
  const { data: liste } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const comptes = (liste?.users ?? []).sort((a, b) => (a.email ?? "").localeCompare(b.email ?? ""));

  const { data: profilsData } = await supabase
    .from("profils")
    .select("user_id, role, personne_id, personnes(nom, prenom)");
  const profils = new Map((profilsData ?? []).map((p: any) => [p.user_id, p]));
  const personnesLiees = new Set((profilsData ?? []).map((p: any) => p.personne_id).filter(Boolean));

  // Comptes qui ont accès au planning
  const { data: planningData } = await admin.from("planning_responsables").select("user_id");
  const accesPlanning = new Set((planningData ?? []).map((p: any) => p.user_id));

  const { data: personnes } = await supabase
    .from("personnes")
    .select("id, nom, prenom")
    .order("nom")
    .order("prenom");

  // --- Actions ---

  async function creer(formData: FormData) {
    "use server";
    await verifierAdmin();
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const motDePasse = String(formData.get("mot_de_passe") ?? "");
    const role = String(formData.get("role"));
    const personneId = texteOuVide(formData.get("personne_id"));
    const planning = formData.get("planning") === "on";
    if (motDePasse.length < 10) redirect("/utilisateurs?message=mdp_court");
    if (!(role in ROLES) && role !== "aucun") redirect("/utilisateurs");
    if (role === "aucun" && !planning) redirect("/utilisateurs?message=sans_acces");

    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: motDePasse,
      email_confirm: true,
    });
    if (error) {
      if (/already|exists|registered/i.test(error.message)) redirect("/utilisateurs?message=existe");
      throw new Error(error.message);
    }

    if (role !== "aucun") {
      const supabase = await createClient();
      const { error: e2 } = await supabase
        .from("profils")
        .insert({ user_id: data.user.id, role, personne_id: personneId });
      if (e2) {
        // Annule la création du compte si le profil n'a pas pu être créé
        await admin.auth.admin.deleteUser(data.user.id);
        if (e2.code === "23505") redirect("/utilisateurs?message=personne_liee");
        throw new Error(e2.message);
      }
    }

    if (planning) await reglerAccesPlanning(data.user.id, email, true);
    redirect("/utilisateurs?message=cree");
  }

  async function modifier(formData: FormData) {
    "use server";
    const moi = await verifierAdmin();
    const userId = String(formData.get("user_id"));
    const email = texteOuVide(formData.get("email"));
    const role = String(formData.get("role"));
    const personneId = texteOuVide(formData.get("personne_id"));
    const planning = formData.get("planning") === "on";
    if (userId === moi && role !== "administrateur") redirect("/utilisateurs?message=soi_meme");

    const supabase = await createClient();
    if (role === "aucun") {
      // Aucun accès aux formations : on retire le profil, le compte existe toujours
      const { error } = await supabase.from("profils").delete().eq("user_id", userId);
      if (error) throw new Error(error.message);
    } else {
      if (!(role in ROLES)) redirect("/utilisateurs");
      const { error } = await supabase
        .from("profils")
        .upsert({ user_id: userId, role, personne_id: personneId }, { onConflict: "user_id" });
      if (error?.code === "23505") redirect("/utilisateurs?message=personne_liee");
      if (error) throw new Error(error.message);
    }

    await reglerAccesPlanning(userId, email, planning);
    redirect("/utilisateurs?message=modifie");
  }

  async function reinitialiser(formData: FormData) {
    "use server";
    await verifierAdmin();
    const userId = String(formData.get("user_id"));
    const motDePasse = String(formData.get("mot_de_passe") ?? "");
    if (motDePasse.length < 10) redirect("/utilisateurs?message=mdp_court");
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.updateUserById(userId, { password: motDePasse });
    if (error) throw new Error(error.message);
    redirect("/utilisateurs?message=mdp");
  }

  async function supprimer(formData: FormData) {
    "use server";
    const moi = await verifierAdmin();
    const userId = String(formData.get("user_id"));
    if (userId === moi) redirect("/utilisateurs?message=soi_meme");
    const admin = createAdminClient();
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) redirect("/utilisateurs?message=suppression_impossible");
    redirect("/utilisateurs?message=supprime");
  }

  // --- Interface ---

  const champ = "w-full rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]";

  const choixPersonne = (valeur: string | null) => (
    <select name="personne_id" defaultValue={valeur ?? ""} className={champ}>
      <option value="">— Aucune fiche</option>
      {(personnes ?? [])
        .filter((p: any) => p.id === valeur || !personnesLiees.has(p.id))
        .map((p: any) => (
          <option key={p.id} value={p.id}>{p.nom} {p.prenom}</option>
        ))}
    </select>
  );

  const infoMessage = message ? MESSAGES[message] : undefined;

  return (
    <main className="max-w-5xl p-6 lg:p-8">
      <h1 className="my-4 font-titre text-[28px] font-bold leading-tight text-[#1a2e5c]">Utilisateurs</h1>

      <p className="mb-4 text-sm opacity-80">
        Les administrateurs ont automatiquement accès au planning. Pour les autres comptes, coche
        « Accès au planning » (espace responsables du planning DPS et géolocalisation).
      </p>

      {infoMessage && (
        <p className={`mb-4 text-sm ${infoMessage.erreur ? "text-red-600" : "text-green-600"}`}>
          {infoMessage.texte}
        </p>
      )}

      {/* ----- Liste des comptes ----- */}
      <div className="space-y-3">
        {comptes.map((c) => {
          const profil: any = profils.get(c.id);
          const estMoi = c.id === user?.id;
          const planning = accesPlanning.has(c.id);
          return (
            <section key={c.id} className="rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {c.email}
                  {estMoi && <span className="ml-2 text-xs opacity-70">(toi)</span>}
                </p>
                <p className="flex items-center gap-2 text-xs opacity-80">
                  <span>
                    {profil
                      ? `${ROLES[profil.role]}${profil.personnes ? ` · ${profil.personnes.nom} ${profil.personnes.prenom}` : ""}`
                      : "Aucun accès aux formations"}
                  </span>
                  {(planning || profil?.role === "administrateur") && (
                    <span className="rounded bg-green-100 px-2 py-0.5 font-semibold text-green-800">Planning</span>
                  )}
                </p>
              </div>

              <form action={modifier} className="grid items-center gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
                <input type="hidden" name="user_id" value={c.id} />
                <input type="hidden" name="email" value={c.email ?? ""} />
                <select name="role" defaultValue={profil?.role ?? "aucun"} className={champ}>
                  {Object.entries(ROLES).map(([valeur, libelle]) => (
                    <option key={valeur} value={valeur}>{libelle}</option>
                  ))}
                  <option value="aucun">Aucun accès</option>
                </select>
                {choixPersonne(profil?.personne_id ?? null)}
                <label className="flex items-center gap-2 whitespace-nowrap text-sm">
                  <input type="checkbox" name="planning" defaultChecked={planning} />
                  Accès au planning
                </label>
                <button className="rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]">Enregistrer</button>
              </form>

              {!estMoi && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer underline">Mot de passe et suppression</summary>
                  <form action={reinitialiser} className="mt-2 flex flex-wrap gap-2">
                    <input type="hidden" name="user_id" value={c.id} />
                    <input name="mot_de_passe" type="text" minLength={10} required
                      placeholder="Nouveau mot de passe provisoire" className="flex-1 rounded-[10px] border px-3 py-2 text-sm border-[#d6dde9]" />
                    <button className="rounded-[10px] border px-3 py-2 border-[#d6dde9]">Définir</button>
                  </form>
                  <form action={supprimer} className="mt-2">
                    <input type="hidden" name="user_id" value={c.id} />
                    <button className="text-red-600 underline">Supprimer ce compte</button>
                  </form>
                </details>
              )}
            </section>
          );
        })}
      </div>

      {/* ----- Nouveau compte ----- */}
      <form action={creer} className="mt-8 space-y-3 rounded-[14px] border p-4 border-[#e3e8f1] bg-white">
        <p className="font-medium">Nouveau compte</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs">Adresse e-mail</span>
            <input name="email" type="email" required className={champ} />
          </label>
          <label className="block">
            <span className="text-xs">Mot de passe provisoire (10 caractères minimum)</span>
            <input name="mot_de_passe" type="text" minLength={10} required className={champ} />
          </label>
          <label className="block">
            <span className="text-xs">Rôle formations</span>
            <select name="role" defaultValue="formateur" className={champ}>
              {Object.entries(ROLES).map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>{libelle}</option>
              ))}
              <option value="aucun">Aucun accès (planning seulement)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs">Fiche personne (obligatoire pour un formateur)</span>
            {choixPersonne(null)}
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="planning" />
          Accès au planning (espace responsables du planning DPS et géolocalisation)
        </label>
        <button className="rounded-[10px] bg-blue-700 px-4 py-2 text-white font-semibold">Créer le compte</button>
      </form>
    </main>
  );
}
