# Gestion des formations — FFSS 41

Logiciel web de gestion des formations de l'association FFSS 41 (Loir-et-Cher) :
catalogue et référentiels, sessions, suivi pédagogique, cas concrets, documents
et suivi des formations continues.

- **Adresse en ligne** : https://gestion-formations-one.vercel.app
- **Coût** : 0 € (offres gratuites de GitHub, Supabase et Vercel)
- **Référent technique et RGPD** : à compléter (nom, contact)

---

## 1. Qui détient les accès ?

Tout repose sur l'adresse e-mail Gmail de l'association : c'est la clé de tout le reste.

| Service | Rôle | Connexion |
| --- | --- | --- |
| Gmail de l'association | Récupération de tous les comptes | Mot de passe + double authentification |
| GitHub (`ffss41`) | Code source, sauvegardes | E-mail de l'association + double authentification |
| Supabase | Base de données et comptes utilisateurs | « Continue with GitHub » (compte `ffss41`) |
| Vercel | Hébergement du site | « Continue with GitHub » (compte `ffss41`) |

**Codes à conserver en lieu sûr** (coffre-fort de mots de passe ou enveloppe scellée
confiée au comité) : mot de passe Gmail, codes de récupération GitHub, mot de passe
de la base Supabase, phrase secrète des sauvegardes.

---

## 2. Comment c'est construit

| Élément | Outil |
| --- | --- |
| Interface et logique | Next.js (React, TypeScript), Tailwind CSS |
| Base de données et connexion | Supabase (PostgreSQL), région UE |
| Hébergement | Vercel, mise à jour automatique à chaque envoi sur GitHub |
| Sauvegardes | GitHub Actions, chaque nuit, chiffrées, conservées 90 jours |

### Organisation du code

- `app/` : les pages du logiciel (une page = un dossier contenant `page.tsx`)
- `lib/` : les outils partagés (connexion Supabase, référentiels, échéances, rôles…)
- `components/` : les composants réutilisables (bouton d'impression)
- `proxy.ts` : contrôle de connexion et des accès par rôle, avant chaque page
- `.github/workflows/sauvegarde.yml` : la sauvegarde automatique

### Sécurité

- Les droits sont appliqués **dans la base** (règles RLS de Supabase) **et** dans les écrans.
- Rôles : administrateur, responsable formation, formateur (uniquement ses sessions), consultation.
- Toutes les saisies pédagogiques et les décisions sont tracées dans la table `journal_modifications`.
- Données conservées 30 ans (décision du comité).

---

## 3. Variables d'environnement

À renseigner dans `.env.local` (poste de développement) **et** dans Vercel
(Settings → Environment Variables). Leurs valeurs ne doivent jamais être publiées.

| Nom | Où la trouver |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → bouton Connect → App Frameworks → Next.js |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ou `..._ANON_KEY`) | Idem |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret keys |

Secrets GitHub (Settings → Secrets and variables → Actions) utilisés par la sauvegarde :
`SUPABASE_DB_URL` (adresse « Session pooler » avec le mot de passe de la base) et
`BACKUP_PASSPHRASE` (phrase secrète de chiffrement).

---

## 4. Installer le projet sur un nouvel ordinateur

Prérequis : Node.js (version LTS), Git, VS Code.

```bash
git clone https://github.com/ffss41/gestion-formations.git
cd gestion-formations
npm install
# créer le fichier .env.local avec les 3 variables ci-dessus
npm run dev
```

Puis ouvrir http://localhost:3000.

**Cycle de travail** : modifier → tester sur localhost → Commit → Sync.
Vercel met le site en ligne automatiquement ; vérifier la coche verte sur GitHub.

> Sur l'offre gratuite de Vercel, les commits doivent être signés avec l'adresse e-mail
> du compte GitHub `ffss41` (`git config user.email "…"`), sinon le déploiement est bloqué.

---

## 5. Sauvegardes et restauration

### Vérifier les sauvegardes

GitHub → dépôt → onglet **Actions** → « Sauvegarde quotidienne ». Chaque nuit doit
avoir une coche verte. En cas d'échec, GitHub envoie un e-mail à l'association.
Une sauvegarde peut être lancée à la main avec **Run workflow**.

### Récupérer une sauvegarde

1. Dans l'exécution voulue, télécharger l'artefact `sauvegarde-AAAA-MM-JJ`.
2. Ouvrir le `.7z` (par exemple avec The Unarchiver sur Mac) avec la phrase secrète.
3. On obtient `roles.sql`, `schema.sql` et `data.sql`.

### Restaurer

⚠️ À faire de préférence dans un **nouveau projet Supabase**, jamais par-dessus des
données en service sans avoir fait une sauvegarde manuelle juste avant.

1. Installer l'outil `psql` (sur Mac : `brew install libpq`, puis suivre les instructions affichées).
2. Récupérer l'adresse « Session pooler » du projet de destination.
3. Lancer, dans le dossier contenant les 3 fichiers :

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "ADRESSE_SESSION_POOLER_DU_PROJET"
```

4. Si c'est un nouveau projet : mettre à jour les 3 variables d'environnement
   (`.env.local` et Vercel) avec les clés du nouveau projet, puis relancer un déploiement.
5. Se connecter et vérifier les comptes dans l'écran **Utilisateurs**. Recréer si besoin
   les comptes manquants, avec leur rôle et leur fiche personne.

---

## 6. Opérations courantes

| Besoin | Où |
| --- | --- |
| Créer un compte, changer un rôle, réinitialiser un mot de passe | Accueil → Utilisateurs (administrateurs) |
| Désactiver un bénévole qui part | Utilisateurs → rôle « Aucun accès » (ne pas supprimer : traçabilité) |
| Nouveau référentiel annuel | Catalogue → formation → Référentiel → « Nouvelle version » → modifier → « Activer » |
| Nouvelle banque de cas concrets | Même principe : elle suit la version du référentiel |
| Ajouter une formation continue | Catalogue → + Nouvelle formation → « renouvelle… » |
| Diplômes obtenus hors logiciel | Personnes → fiche → Diplômes |
| Informations en en-tête des documents | Fichier `lib/association.ts` |

Une version de référentiel utilisée par une session **clôturée** est verrouillée :
les anciennes sessions gardent toujours leur référentiel d'origine.

---

## 7. Structure de la base (tables principales)

- **Catalogue** : `types_formation`, `referentiels` (versions), `chapitres`, `competences`, `objectifs`
- **Cas concrets** : `cas_concrets`, `objectifs_cas`, `sous_objectifs_cas`
- **Personnes** : `personnes`, `habilitations`, `diplomes`
- **Sessions** : `sessions`, `affectations` (formateurs), `inscriptions` (stagiaires et décisions)
- **Suivi** : `presences`, `evaluations`, `passages`, `passage_stagiaires`, `resultats_cas`, `observations_cas`
- **Sécurité** : `profils` (rôle de chaque compte), `journal_modifications` (historique complet)