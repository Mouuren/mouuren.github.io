/* usage.js : stats d'usage de chaque appli, lues dans commun_usage (une ligne par jour et par appli :
   ouvertures, secondes au premier plan, actions). Les applis du socle les envoient d'elles-mêmes ;
   Allure et Intrigue grâce au petit fichier usage.js livré avec le Hub. */
import { local, erreurReseau } from '../../socle/base.js';
import { jourLocal, plusJours, ecartJours, APPLIS } from './commun.js';

export async function chargerUsage(ctx) {
  if (navigator.onLine) {
    try {
      const depuis = `${new Date().getFullYear() - 1}-12-01`;
      const { data, error } = await ctx.sb.from('commun_usage').select('appli, jour, ouvertures, secondes, actions').gte('jour', depuis).order('jour');
      if (error) throw error;
      local.ecrire('usage-lu', { t: Date.now(), lignes: data });
      return { lignes: data, t: Date.now() };
    } catch (e) {
      if (!erreurReseau(e)) throw e;
    }
  }
  return { ...(local.lire('usage-lu', null) ?? { lignes: [] }), horsLigne: true };
}

/** Stats d'une appli sur une période : { ouvertures, secondes, actions, jours (par jour), dernier, serie, jours7 } */
export function statsAppli(lignes, id, nbJours = 7) {
  const auj = jourLocal();
  const debut = nbJours === 'annee' ? `${new Date().getFullYear()}-01-01` : plusJours(auj, -(nbJours - 1));
  const miennes = lignes.filter(l => l.appli === id);
  const parJour = new Map(miennes.map(l => [l.jour, l]));
  const periode = miennes.filter(l => l.jour >= debut && l.jour <= auj);
  const somme = k => periode.reduce((s, l) => s + (l[k] ?? 0), 0);
  const actifs = miennes.filter(l => l.ouvertures > 0).map(l => l.jour).sort();
  const dernier = actifs.at(-1) ?? null;
  // Série : jours d'affilée avec au moins une ouverture, jusqu'à aujourd'hui (ou hier si pas encore ouverte aujourd'hui)
  let serie = 0;
  if (dernier && ecartJours(dernier, auj) <= 1) {
    let j = dernier;
    while (parJour.get(j)?.ouvertures > 0) { serie++; j = plusJours(j, -1); }
  }
  const derniers = n => Array.from({ length: n }, (_, k) => parJour.get(plusJours(auj, k - n + 1))?.ouvertures ?? 0);
  return {
    ouvertures: somme('ouvertures'), secondes: somme('secondes'), actions: somme('actions'),
    joursActifs: periode.filter(l => l.ouvertures > 0).length,
    dernier, serie, jours7: derniers(7), jours30: derniers(30),
  };
}

/** Les n applis les plus ouvertes ces 7 derniers jours (sinon, les premières de la liste) */
export function recentes(lignes, n = 4) {
  return APPLIS
    .map((a, rang) => ({ a, rang, st: statsAppli(lignes, a.id, 7) }))
    .sort((x, y) => y.st.ouvertures - x.st.ouvertures || (y.st.dernier ?? '').localeCompare(x.st.dernier ?? '') || x.rang - y.rang)
    .slice(0, n);
}

/** Totaux toutes applis confondues sur une période */
export function totaux(lignes, nbJours = 7) {
  const st = APPLIS.map(a => statsAppli(lignes, a.id, nbJours));
  return {
    ouvertures: st.reduce((s, x) => s + x.ouvertures, 0),
    secondes: st.reduce((s, x) => s + x.secondes, 0),
    utilisees: st.filter(x => x.ouvertures > 0).length,
  };
}
