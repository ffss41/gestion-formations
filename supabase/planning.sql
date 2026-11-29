-- =========================================================
-- PLANNING FFSS 41 — tables dans le Supabase commun (ffss41)
-- =========================================================

-- 1) Membres
create table if not exists planning_membres (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  prenom text not null,
  telephone text not null unique check (telephone ~ '^0[1-9][0-9]{8}$'),
  qualification text not null default 'PSE1'
    check (qualification in ('PSC','PSE1','PSE2','CH_EQ','INF','MEDECIN','STAGIAIRE')),
  conducteur boolean not null default false,
  formateur boolean not null default false,
  mineur boolean not null default false,
  bloque boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2) Véhicules (+ géolocalisation)
create table if not exists planning_vehicules (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  type text,
  actif boolean not null default true,
  suivi_gps boolean not null default false,
  cle_traccar text unique default replace(gen_random_uuid()::text, '-', ''),
  statut_geoloc text not null default 'indisponible'
    check (statut_geoloc in ('disponible','en_intervention','en_transport','indisponible')),
  latitude double precision,
  longitude double precision,
  vitesse_kmh double precision,
  precision_m double precision,
  derniere_position timestamptz
);

-- 3) Événements
create table if not exists planning_evenements (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'DPS'
    check (type in (
      'DPS','PREFECTURE','FORMATION','FORMATION_CONTINUE','ASTREINTE','REUNION',
      'JURY','EVENEMENT_ASSO','PREPARATION_DPS','CEREMONIE','DEFILE',
      'ASSEMBLEE_GENERALE','GALETTE','DEFILE_13','DEFILE_14','TRAIL_CHATEAUX',
      'MARATHON_CHEVERNY'
    )),
  fc_type text check (fc_type is null or fc_type in ('PSE','FORMATEUR')),
  titre text not null,
  lieu text,
  lieu_precis text,
  date_debut date not null,
  date_fin date,
  heure_debut time,
  heure_fin time,
  heure_debut_2 time,
  heure_fin_2 time,
  note_horaires text,
  note_diagonale text,
  convoi text,
  note_titre text,
  circuits jsonb,
  nb_prevus int,
  vehicules_bas text,
  nb_places int,
  infos text,
  consignes text,
  tenue text,
  participants_externes text,
  hors_departement boolean not null default false,
  statut text not null default 'EN_ATTENTE'
    check (statut in ('CONFIRME','EN_ATTENTE','ANNULE','REPORTE')),
  convocation_envoyee boolean not null default false,
  message_rdv boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (date_fin is null or date_fin >= date_debut)
);

-- 4) Inscriptions (membre de l'association OU renfort extérieur)
create table if not exists planning_affectations (
  id uuid primary key default gen_random_uuid(),
  evenement_id uuid not null references planning_evenements(id) on delete cascade,
  membre_id uuid references planning_membres(id) on delete cascade,
  externe text,
  role text,
  fonction text,
  equipe int,
  statut_presence text not null default 'INSCRIT'
    check (statut_presence in ('INSCRIT','EXCUSE','ABSENT','EN_ATTENTE')),
  unique (evenement_id, membre_id),
  constraint planning_affectations_membre_ou_externe
    check (membre_id is not null or externe is not null)
);

-- 5) Véhicules par événement
create table if not exists planning_evenement_vehicules (
  evenement_id uuid not null references planning_evenements(id) on delete cascade,
  vehicule_id uuid not null references planning_vehicules(id) on delete cascade,
  primary key (evenement_id, vehicule_id)
);

-- 6) Responsables du planning (sera fusionné avec "profils" à l'étape 37)
create table if not exists planning_responsables (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prenom text,
  nom text,
  email text,
  roles text[] not null default '{RESPONSABLE}',
  created_at timestamptz not null default now()
);

-- 7) Réglages (code commun de l'association)
create table if not exists planning_parametres (
  cle text primary key,
  valeur text not null
);

create index if not exists planning_evenements_date_idx on planning_evenements (date_debut);
create index if not exists planning_affectations_evenement_idx on planning_affectations (evenement_id);
create index if not exists planning_affectations_membre_idx on planning_affectations (membre_id);

-- =========================================================
-- SÉCURITÉ
-- =========================================================

create or replace function planning_est_responsable()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from planning_responsables
    where user_id = auth.uid()
      and ('RESPONSABLE' = any(roles) or 'ADMIN' = any(roles))
  );
$$;

alter table planning_membres             enable row level security;
alter table planning_vehicules           enable row level security;
alter table planning_evenements          enable row level security;
alter table planning_affectations        enable row level security;
alter table planning_evenement_vehicules enable row level security;
alter table planning_responsables        enable row level security;
alter table planning_parametres          enable row level security;

drop policy if exists "responsables" on planning_membres;
create policy "responsables" on planning_membres for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "responsables" on planning_vehicules;
create policy "responsables" on planning_vehicules for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "responsables" on planning_evenements;
create policy "responsables" on planning_evenements for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "responsables" on planning_affectations;
create policy "responsables" on planning_affectations for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "responsables" on planning_evenement_vehicules;
create policy "responsables" on planning_evenement_vehicules for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "responsables" on planning_parametres;
create policy "responsables" on planning_parametres for all to authenticated
  using (planning_est_responsable()) with check (planning_est_responsable());
drop policy if exists "moi" on planning_responsables;
create policy "moi" on planning_responsables for select to authenticated
  using (user_id = auth.uid());

-- Date de modification automatique
create or replace function planning_maj_date()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists planning_evenements_maj on planning_evenements;
create trigger planning_evenements_maj
  before update on planning_evenements
  for each row execute function planning_maj_date();

-- Temps réel pour la carte de géolocalisation
do $$
begin
  alter publication supabase_realtime add table planning_vehicules;
exception when duplicate_object then null;
end $$;
