-- ============================================================
-- commun.sql : tables et réglages partagés par TOUTES les applis (socle 1.1.0)
-- À lancer UNE fois dans Supabase → SQL Editor. Peut être relancé sans risque.
-- Ne touche à aucune table d'Allure ni d'Intrigue : tout ce qui est créé ici commence par commun_.
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ===== Profil commun (prénom, fuseau), lu par toutes les applis =====
create table if not exists commun_profil (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  prenom text,
  fuseau text default 'Europe/Paris',
  cree_le timestamptz default now()
);

-- ===== Notifications : un abonnement par appareil et par appli =====
create table if not exists commun_push_abonnements (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  appli text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  cree_le timestamptz default now()
);
create index if not exists commun_push_abonnements_appli on commun_push_abonnements (user_id, appli);

-- Rappels réglés dans chaque appli (page Réglages), envoyés par la fonction « push »
create table if not exists commun_rappels (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  appli text not null,
  rappel text not null,
  titre text not null,
  texte text not null default '',
  url text default './',
  heure time not null,
  jours int[] not null default '{1,2,3,4,5,6,7}',   -- 1 = lundi … 7 = dimanche
  actif boolean not null default true,
  fuseau text not null default 'Europe/Paris',
  maj_le timestamptz default now(),
  primary key (user_id, appli, rappel)
);
-- Socle 1.1 : période d'envoi (du, au) et « déjà fait » (pas d'envoi jusqu'à fait_le inclus)
alter table commun_rappels
  add column if not exists du date,
  add column if not exists au date,
  add column if not exists fait_le date;

-- Anti-doublons : un rappel n'est envoyé qu'une fois par jour. Seul le serveur y accède.
create table if not exists commun_push_envoyes (
  user_id uuid not null references auth.users on delete cascade,
  appli text not null,
  rappel text not null,
  cle text not null,
  envoye_le timestamptz default now(),
  primary key (user_id, appli, rappel, cle)
);

-- ===== Stats d'usage : une ligne par jour et par appli (pour le Hub et le Wrapped) =====
create table if not exists commun_usage (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  appli text not null,
  jour date not null,
  ouvertures int not null default 0,
  secondes int not null default 0,
  actions int not null default 0,
  primary key (user_id, appli, jour)
);

-- Ajoute des compteurs à la ligne du jour (la crée si besoin). Les règles RLS s'appliquent.
create or replace function commun_usage_ajouter(p_appli text, p_jour date, p_ouvertures int, p_secondes int, p_actions int)
returns void language sql security invoker set search_path = public as $$
  insert into commun_usage (user_id, appli, jour, ouvertures, secondes, actions)
  values (auth.uid(), p_appli, p_jour, greatest(p_ouvertures, 0), greatest(least(p_secondes, 86400), 0), greatest(p_actions, 0))
  on conflict (user_id, appli, jour) do update set
    ouvertures = commun_usage.ouvertures + excluded.ouvertures,
    secondes = least(commun_usage.secondes + excluded.secondes, 86400),
    actions = commun_usage.actions + excluded.actions;
$$;
revoke execute on function commun_usage_ajouter(text, date, int, int, int) from public, anon;
grant execute on function commun_usage_ajouter(text, date, int, int, int) to authenticated;

-- ===== Sécurité : chacun ne voit que ses propres lignes =====
do $$
declare t text;
begin
  foreach t in array array['commun_profil','commun_push_abonnements','commun_rappels','commun_usage'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "mes_lignes" on %I', t);
    execute format('create policy "mes_lignes" on %I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Anti-doublons : aucune règle, donc invisible depuis les applis (seul le serveur y accède)
alter table commun_push_envoyes enable row level security;

-- ===== Droits =====
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on commun_profil, commun_push_abonnements, commun_rappels, commun_usage to authenticated;
grant all on commun_profil, commun_push_abonnements, commun_rappels, commun_push_envoyes, commun_usage to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- ===== Planificateur : la fonction « push » toutes les 15 minutes =====
-- Remplace TON-PROJET par l'identifiant du projet (le début de l'URL Supabase).
-- Le secret CRON_SECRET est repris tout seul dans la tâche d'Allure déjà en place.
-- Relancer ce bloc met simplement à jour la tâche (même nom).
do $do$
declare secret text;
begin
  select substring(command from $re$x-cron-secret["']?\s*[,:]\s*["']([^"']+)$re$) into secret
  from cron.job where command like '%x-cron-secret%' limit 1;
  if secret is null then
    raise exception 'Secret introuvable : aucune tâche avec x-cron-secret dans cron.job. Remplace ce bloc par la commande avec le secret écrit en clair.';
  end if;
  perform cron.schedule('commun-push', '*/15 * * * *', format($cmd$
    select net.http_post(
      url := 'https://TON-PROJET.supabase.co/functions/v1/push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', %L),
      body := '{}'::jsonb
    );
  $cmd$, secret));
end $do$;
