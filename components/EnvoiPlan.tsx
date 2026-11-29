"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TAILLE_MAX = 2 * 1024 * 1024; // 2 Mo

// Envoie l'image du plan d'accès d'une salle, puis remplace l'ancienne
export default function EnvoiPlan({
  salleId,
  cheminActuel,
}: {
  salleId: string;
  cheminActuel: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function envoyer(evenement: React.ChangeEvent<HTMLInputElement>) {
    const fichier = evenement.target.files?.[0];
    evenement.target.value = "";
    if (!fichier) return;

    if (!["image/png", "image/jpeg"].includes(fichier.type)) {
      setMessage("Format accepté : PNG ou JPG.");
      return;
    }
    if (fichier.size > TAILLE_MAX) {
      setMessage("Image trop lourde : 2 Mo maximum.");
      return;
    }

    setEnCours(true);
    setMessage("Envoi en cours…");
    const supabase = createClient();

    // Nom de fichier unique, pour éviter qu'une ancienne version reste en cache
    const extension = fichier.type === "image/png" ? "png" : "jpg";
    const chemin = `${salleId}-${Date.now()}.${extension}`;

    const { error } = await supabase.storage
      .from("plans-acces")
      .upload(chemin, fichier, { contentType: fichier.type });
    if (error) {
      setEnCours(false);
      setMessage(`Erreur lors de l'envoi : ${error.message}`);
      return;
    }

    const { error: erreurSalle } = await supabase
      .from("salles")
      .update({ plan_chemin: chemin })
      .eq("id", salleId);
    if (erreurSalle) {
      setEnCours(false);
      setMessage(`Erreur : ${erreurSalle.message}`);
      return;
    }

    // L'ancien plan n'est plus utilisé : on le supprime du stockage
    if (cheminActuel) {
      await supabase.storage.from("plans-acces").remove([cheminActuel]);
    }

    setEnCours(false);
    setMessage(null);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <label
        className={`inline-flex w-fit items-center rounded-[10px] border px-3 py-2 text-sm font-medium border-[#d6dde9] ${
          enCours ? "opacity-50" : "cursor-pointer hover:bg-slate-50"
        }`}
      >
        {cheminActuel ? "Remplacer le plan" : "Ajouter un plan"}
        <input
          type="file"
          accept="image/png,image/jpeg"
          onChange={envoyer}
          disabled={enCours}
          className="sr-only"
        />
      </label>
      {message && <p className="text-xs text-slate-600">{message}</p>}
    </div>
  );
}