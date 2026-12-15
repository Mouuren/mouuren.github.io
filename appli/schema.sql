-- ============================================================
-- schema.sql : tables de CETTE appli. À lancer dans Supabase → SQL Editor. Peut être relancé sans risque.
-- 1) Remplacer partout « exemple_ » par l'id de l'appli suivi de _ (ex. journal_), comme dans config.js.
-- 2) commun.sql (dans socle/sql/) doit avoir été lancé une fois, pour toutes les applis.
--
-- Règles pour que le socle (hors ligne, export) fonctionne :
-- - chaque table a un id uuid (créé par l'appli), user_id avec « default auth.uid() », cree_le et maj_le ;
-- - chaque table a la règle RLS « mes_lignes » ;
-- - chaque table est listée dans config.tables (sans le préfixe).
-- ============================================================

-- ===== Paramètres de l'appli : une ligne par personne, un objet libre =====
create table if not exists exemple_parametres (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  valeurs jsonb not null default '{}'::jsonb,
  maj_le timestamptz default now()
);

-- ===== Table d'exemple : notes (à remplacer par les tables de l'appli) =====
create table if not exists exemple_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  texte text not null check (length(texte) between 1 and 5000),
  cree_le timestamptz not null default now(),
  maj_le timestamptz not null default now()
);
create index if not exists exemple_notes_date on exemple_notes (user_id, cree_le desc);

-- ===== Sécurité : chacun ne voit que ses propres lignes =====
do $$
declare t text;
begin
  foreach t in array array['exemple_parametres', 'exemple_notes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "mes_lignes" on %I', t);
    execute format('create policy "mes_lignes" on %I for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
  end loop;
end $$;

-- ===== Accès public sans compte (facultatif, ex. un lien de partage) =====
-- Jamais de signInAnonymously : la page publique appelle une fonction qui ne renvoie QUE ce qui est partagé.
-- Exemple : une note partagée grâce à un code secret dans le lien (appli/#partage?code=…).
--
-- alter table exemple_notes add column if not exists code_partage uuid unique;
--
-- create or replace function exemple_note_partagee(p_code uuid)
-- returns table (texte text, cree_le timestamptz)
-- language sql stable security definer set search_path = public as $$
--   select texte, cree_le from exemple_notes where code_partage = p_code;
-- $$;
-- revoke execute on function exemple_note_partagee(uuid) from public;
-- grant execute on function exemple_note_partagee(uuid) to anon, authenticated;
--
-- Dans la page publique : const { data } = await ctx.sb.rpc('exemple_note_partagee', { p_code: code });
