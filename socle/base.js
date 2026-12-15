/* socle/base.js : ce dont tous les modules ont besoin (config, client Supabase, stockage local). */
export const CONFIG = window.CONFIG;
export const ID = CONFIG.appli.id;
export const VERSION_SOCLE = '1.1.1';

// Toutes les applis sont sur mouuren.github.io : elles partagent le stockage du navigateur.
// Chaque clé est donc préfixée par l'id de l'appli, et chaque appli a sa propre session Supabase.
export const configuree = !/TON-PROJET|A_REMPLACER/.test(CONFIG.supabase.url + CONFIG.supabase.cle);
export const sb = window.supabase.createClient(
  configuree ? CONFIG.supabase.url : 'https://exemple.supabase.co',
  configuree ? CONFIG.supabase.cle : 'cle',
  { auth: { storageKey: ID + '-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

/** Nom réel d'une table de l'appli : table('notes') → 'exemple_notes' */
export const table = nom => ID + '_' + nom;

/** Stockage local préfixé, qui ne plante jamais (navigation privée, stockage plein…) */
export const local = {
  lire(nom, defaut = null) {
    try { const v = localStorage.getItem(ID + ':' + nom); return v === null ? defaut : JSON.parse(v); } catch { return defaut; }
  },
  ecrire(nom, valeur) {
    try { localStorage.setItem(ID + ':' + nom, JSON.stringify(valeur)); } catch { /* stockage indisponible */ }
  },
  effacer(nom) { try { localStorage.removeItem(ID + ':' + nom); } catch { /* rien */ } },
};

/** Vrai si l'erreur vient du réseau (et pas d'un refus de Supabase) */
export const erreurReseau = e => !navigator.onLine || /failed to fetch|network|load failed|fetch|timeout|aborted/i.test(e?.message ?? String(e ?? ''));

/** Échappe un texte avant de l'insérer dans du HTML */
export const echapper = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Date locale au format AAAA-MM-JJ */
export const jourLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const fuseau = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'; } catch { return 'Europe/Paris'; } };

export const icone = (nom, classe) => window.ds.icone(nom, classe);
