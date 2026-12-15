/* agenda.js : planning du jour.
   - Agendas iCal (Pronote, iCloud public…) : lus par la fonction Supabase « hub » (les liens ne sont jamais dans le site),
     qui garde le résultat dans hub_agenda_cache. Le Hub affiche ce cache tout de suite, puis le rafraîchit s'il a plus de 20 min.
   - Événements ajoutés à la main : table hub_evenements (marche hors ligne). */
import { local } from '../../socle/base.js';
import { jourLocal } from './commun.js';

const FRAICHEUR = 20 * 60000;
export const COULEUR_MANUELLE = '#ff8a3d';

/** { evenements, erreurs, maj } : d'abord la copie locale, puis Supabase, puis la fonction si c'est vieux */
export async function chargerAgenda(ctx, { forcer = false } = {}) {
  let cache = local.lire('agenda', null);
  if (!navigator.onLine) return { ...(cache ?? { evenements: [], erreurs: [] }), horsLigne: true };
  try {
    if (!cache || forcer || Date.now() - Date.parse(cache.maj_le ?? 0) > FRAICHEUR) {
      const { data, error } = await ctx.sb.functions.invoke('hub', { body: { action: 'agenda' } });
      if (error) throw error;
      if (data?.erreur) throw new Error(data.erreur);
      cache = { evenements: data.evenements ?? [], erreurs: data.erreurs ?? [], maj_le: data.maj_le ?? new Date().toISOString() };
      local.ecrire('agenda', cache);
    }
    return cache;
  } catch (e) {
    // La fonction ne répond pas : on se rabat sur le dernier résultat gardé par Supabase
    let data = null;
    try { ({ data } = await ctx.sb.from('hub_agenda_cache').select('evenements, erreurs, maj_le').maybeSingle()); } catch { /* rien */ }
    if (data) { local.ecrire('agenda', data); return { ...data, avertissement: 'Agendas non rafraîchis : ' + (e.message ?? e) }; }
    return { ...(cache ?? { evenements: [], erreurs: [] }), avertissement: 'Agendas indisponibles : ' + (e.message ?? e) };
  }
}

/** Événements manuels (toutes dates à venir et d'hier) */
export async function chargerManuels(ctx) {
  const hier = new Date(); hier.setDate(hier.getDate() - 1);
  const tous = await ctx.donnees('evenements').lister({ ordre: 'jour' });
  return tous.filter(e => e.jour >= jourLocal(hier));
}

/** Liste triée des événements d'un jour (AAAA-MM-JJ) : toute la journée d'abord, puis par heure */
export function evenementsDu(jour, agenda, manuels) {
  const liste = [];
  for (const e of agenda?.evenements ?? []) {
    if (e.journee) {
      if (e.debut <= jour && e.fin > jour) liste.push({ titre: e.titre, lieu: e.lieu, journee: true, couleur: e.couleur, source: e.nomAgenda });
    } else {
      const d = new Date(e.debut);
      if (jourLocal(d) === jour) liste.push({ titre: e.titre, lieu: e.lieu, journee: false, debut: d, fin: new Date(e.fin), couleur: e.couleur, source: e.nomAgenda });
    }
  }
  for (const e of manuels ?? []) {
    if (e.jour !== jour) continue;
    const a = h => h ? new Date(`${jour}T${h.slice(0, 5)}:00`) : null;
    liste.push({ id: e.id, manuel: true, titre: e.titre, lieu: e.lieu, journee: !e.debut, debut: a(e.debut), fin: a(e.fin), couleur: COULEUR_MANUELLE, source: 'Ajouté à la main' });
  }
  return liste.sort((x, y) => (x.journee === y.journee ? (x.debut ?? 0) - (y.debut ?? 0) : x.journee ? -1 : 1));
}

/** Le prochain événement (ou celui en cours) parmi ceux du jour */
export function prochain(liste, maintenant = new Date()) {
  return liste.find(e => !e.journee && (e.fin ?? e.debut) > maintenant) ?? null;
}

/** « dans 40 min », « dans 2 h 10 », « en cours » */
export function bientot(e, maintenant = new Date()) {
  if (!e || e.journee) return '';
  if (e.debut <= maintenant) return 'en cours';
  const m = Math.round((e.debut - maintenant) / 60000);
  if (m < 60) return `dans ${Math.max(1, m)} min`;
  if (m < 180) return `dans ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  return '';
}
