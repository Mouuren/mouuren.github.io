-- ============================================================
-- schema.sql : tables du Hub. À lancer dans Supabase → SQL Editor. Peut être relancé sans risque.
-- Prérequis : socle/sql/commun.sql et socle/sql/maj-1.1.sql déjà lancés (c'est fait pour le Journal).
-- Tout ce qui est créé ici commence par hub_, plus la tâche planifiée « hub-matin ».
-- Le Hub LIT aussi commun_usage (stats) et les tables d'Allure semaines et seances (séance du jour),
-- sans jamais y écrire : leurs règles RLS actuelles suffisent.
-- ============================================================

-- ===== Paramètres : ville, blocs d'Aujourd'hui =====
create table if not exists hub_parametres (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  valeurs jsonb not null default '{}'::jsonb,
  maj_le timestamptz default now()
);

-- ===== Agendas : liens iCal (Pronote, iCloud public, Google…) =====
-- Les liens restent ici, jamais dans le code du site. Seule la fonction « hub » les ouvre.
create table if not exists hub_agendas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nom text not null check (length(nom) between 1 and 60),
  url text not null check (url ~* '^(https?|webcal)://' and length(url) <= 2000),
  couleur text not null default '#6d8cff',
  actif boolean not null default true,
  ordre int not null default 0,
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);

-- ===== Événements ajoutés à la main =====
create table if not exists hub_evenements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  titre text not null check (length(titre) between 1 and 200),
  jour date not null,
  debut time,               -- vide = toute la journée
  fin time,
  lieu text check (length(lieu) <= 200),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists hub_evenements_jour on hub_evenements (user_id, jour);

-- ===== Dernière lecture des agendas, écrite par la fonction « hub » =====
create table if not exists hub_agenda_cache (
  user_id uuid primary key references auth.users on delete cascade,
  evenements jsonb not null default '[]'::jsonb,
  erreurs jsonb not null default '[]'::jsonb,
  maj_le timestamptz not null default now()
);

-- ===== Sécurité : chacun ne voit que ses propres lignes =====
do $$
declare t text;
begin
  foreach t in array array['hub_parametres', 'hub_agendas', 'hub_evenements'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "mes_lignes" on %I', t);
    execute format('create policy "mes_lignes" on %I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

-- Le cache est en lecture seule pour l'appli : seule la fonction (service_role) l'écrit
alter table hub_agenda_cache enable row level security;
drop policy if exists "lecture" on hub_agenda_cache;
create policy "lecture" on hub_agenda_cache for select to authenticated using (auth.uid() = user_id);
grant select on hub_agenda_cache to authenticated;
grant all on hub_agenda_cache to service_role;

-- La fonction lit Allure (séance du jour) et le profil pour la notification du matin
grant select on commun_profil, commun_rappels, commun_usage to service_role;
grant update on commun_rappels to service_role;
do $$ begin
  execute 'grant select on semaines, seances to service_role';
exception when undefined_table then raise notice 'Tables d''Allure absentes : la séance du jour sera simplement masquée.';
end $$;

-- ===== Notification du matin : la fonction « hub » prépare le texte avant l'envoi =====
-- Elle passe 5 minutes avant chaque passage de « commun-push » (qui envoie, lui, toutes les 15 min).
-- Le secret CRON_SECRET est repris tout seul dans la tâche d'Allure déjà en place, comme pour commun-push.
do $do$
declare secret text;
begin
  select substring(command from $re$x-cron-secret["']?\s*[,:]\s*["']([^"']+)$re$) into secret
  from cron.job where command like '%x-cron-secret%' limit 1;
  if secret is null then
    raise exception 'Secret introuvable : aucune tâche avec x-cron-secret dans cron.job.';
  end if;
  perform cron.schedule('hub-matin', '10,25,40,55 * * * *', format($cmd$
    select net.http_post(
      url := 'https://ioqsilclgezhabnxehkv.supabase.co/functions/v1/hub',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', %L),
      body := '{"action":"matin"}'::jsonb,
      timeout_milliseconds := 30000
    );
  $cmd$, secret));
end $do$;
