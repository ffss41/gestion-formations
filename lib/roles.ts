import { createClient } from "@/lib/supabase/server";

export type Role = "administrateur" | "responsable" | "formateur" | "consultation";

// Rôle de l'utilisateur connecté (null = aucun accès)
export async function monRole(): Promise<Role | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("mon_role");
  return (data as Role) ?? null;
}

// Administrateur ou responsable formation
export function estGestionnaire(role: Role | null) {
  return role === "administrateur" || role === "responsable";
}