-- ============================================================
-- maj-1.1.sql : passage du socle 1.0 au socle 1.1. À lancer UNE fois dans Supabase → SQL Editor.
-- Peut être relancé sans risque. Ne touche à aucune donnée existante.
-- Ensuite : redéployer la fonction « push » avec socle/supabase/functions/push/index.ts (1.1.0).
-- ============================================================
alter table commun_rappels
  add column if not exists du date,        -- pas d'envoi avant cette date
  add column if not exists au date,        -- pas d'envoi après cette date
  add column if not exists fait_le date;   -- déjà fait : pas d'envoi jusqu'à cette date incluse
