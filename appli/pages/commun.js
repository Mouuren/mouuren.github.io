/* commun.js : outils partagés par les pages du Hub (dates, durées, icônes météo, tuiles d'applis). */
import { CONFIG, echapper, jourLocal } from '../../socle/base.js';

export const J = 86400000;
export const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
export const JOURS_COURTS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export { jourLocal };

export const maj = s => s.charAt(0).toUpperCase() + s.slice(1);
/** « mardi 15 décembre » */
export const dateLongue = (d = new Date()) => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
/** Date AAAA-MM-JJ → objet Date à midi (évite les soucis de changement d'heure) */
export const versDate = s => new Date(s + 'T12:00:00');
/** Ajoute n jours à une date AAAA-MM-JJ */
export const plusJours = (s, n) => { const d = versDate(s); d.setDate(d.getDate() + n); return jourLocal(d); };
/** Écart en jours entre deux dates AAAA-MM-JJ */
export const ecartJours = (a, b) => Math.round((versDate(b) - versDate(a)) / J);
/** Lundi de la semaine (AAAA-MM-JJ) */
export const lundiDe = (d = new Date()) => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return jourLocal(x); };

/** 8:30 → « 8:30 », sans zéro devant l'heure */
export const heure = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Secondes → « 3 h 20 », « 12 min », « 0 min » */
export function duree(s) {
  const m = Math.round((s ?? 0) / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}
export const nombre = n => new Intl.NumberFormat('fr-FR').format(n ?? 0);
export const pluriel = (n, mot, motPluriel = mot + 's') => `${n} ${n > 1 ? motPluriel : mot}`;

/** Dernière utilisation : « ouverte aujourd'hui », « ouverte hier », « il y a 3 jours »…
    court : « aujourd'hui », « hier », « il y a 3 j », « le 30 oct. » (tuiles étroites) */
export function derniereOuverture(jour, court = false) {
  if (!jour) return court ? 'pas de stats' : 'pas encore de stats';
  const n = ecartJours(jour, jourLocal());
  if (n <= 0) return court ? 'aujourd\'hui' : 'ouverte aujourd\'hui';
  if (n === 1) return court ? 'hier' : 'ouverte hier';
  if (n < 31) return court ? `il y a ${n} j` : `il y a ${n} jours`;
  const d = versDate(jour);
  return court ? `le ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}` : `pas ouverte depuis le ${d.getDate()} ${MOIS[d.getMonth()]}`;
}

/* ---------- Icônes en plus du design system (météo), Lucide, licence ISC ---------- */
const SYMBOLES = {
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9"/>',
  'cloud-rain': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
  'cloud-drizzle': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v1"/><path d="M8 14v1"/><path d="M16 19v1"/><path d="M16 14v1"/><path d="M12 21v1"/><path d="M12 16v1"/>',
  'cloud-snow': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 15h.01"/><path d="M8 19h.01"/><path d="M12 17h.01"/><path d="M12 21h.01"/><path d="M16 15h.01"/><path d="M16 19h.01"/>',
  'cloud-fog': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 17H7"/><path d="M17 21H9"/>',
  'cloud-lightning': '<path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/>',
  'cloud-moon': '<path d="M13 16a3 3 0 0 1 0 6H7a5 5 0 1 1 4.9-6z"/><path d="M18.376 14.512a6 6 0 0 0 3.461-4.127c.148-.625-.659-.97-1.248-.714a4 4 0 0 1-5.259-5.26c.255-.589-.09-1.395-.716-1.248a6 6 0 0 0-4.594 5.36"/>',
  umbrella: '<path d="M12 13v7a2 2 0 0 0 4 0"/><path d="M12 2v2"/><path d="M20.992 13a1 1 0 0 0 .97-1.274 10.284 10.284 0 0 0-19.923 0A1 1 0 0 0 3 13z"/>',
  wind: '<path d="M12.8 19.6A2 2 0 1 0 14 16H2"/><path d="M17.5 8a2.5 2.5 0 1 1 2 4H2"/><path d="M9.8 4.4A2 2 0 1 1 11 8H2"/>',
  snowflake: '<path d="m10 20-1.25-2.5L6 18"/><path d="M10 4 8.75 6.5 6 6"/><path d="m14 20 1.25-2.5L18 18"/><path d="m14 4 1.25 2.5L18 6"/><path d="m17 21-3-6h-4"/><path d="m17 3-3 6 1.5 3"/><path d="M2 12h6.5L10 9"/><path d="m20 10-1.5 2 1.5 2"/><path d="M22 12h-6.5L14 15"/><path d="m4 10 1.5 2L4 14"/><path d="m7 21 3-6-1.5-3"/><path d="m7 3 3 6h4"/>',
  thermometer: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0"/>',
  'locate-fixed': '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
};
function injecterSprite() {
  if (document.getElementById('hub-sprite')) return;
  const svg = `<svg id="hub-sprite" width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(SYMBOLES).map(([n, p]) =>
    `<symbol id="hub-${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</symbol>`).join('')}</svg>`;
  document.body.insertAdjacentHTML('afterbegin', svg);
}
/** Icône : celles du Hub (météo) d'abord, sinon celles du design system */
export function ic(nom, classe = '') {
  if (SYMBOLES[nom]) { injecterSprite(); return `<svg class="icone ${classe}" aria-hidden="true"><use href="#hub-${nom}"/></svg>`; }
  return window.ds.icone(nom, classe);
}

/* ---------- Applis ---------- */
export const APPLIS = CONFIG.applis ?? [];
export const CATEGORIES = CONFIG.categories ?? [];
export const appli = id => APPLIS.find(a => a.id === id);

/** Mini-barres des 7 derniers jours (valeurs = ouvertures par jour) */
export function miniBarres(valeurs, couleur) {
  const max = Math.max(1, ...valeurs);
  return `<span class="mini-barres" aria-hidden="true" style="--c:${couleur ?? 'var(--accent)'}">${valeurs.map(v =>
    `<i class="${v ? '' : 'zero'}" style="height:${v ? 5 + Math.round(v / max * 19) : 4}px"></i>`).join('')}</span>`;
}

/** Icône d'une appli (lue sur son site), avec une pastille de couleur si l'image manque */
export const iconeAppli = a => `<span class="icone-appli" style="--c:${a.couleur ?? 'var(--accent)'}">
  <img src="${echapper(a.icone ?? '')}" alt="" loading="lazy" onerror="this.remove()"><b>${echapper((a.nom ?? '?').charAt(0))}</b></span>`;

/** Ligne d'appli : icône, nom, dernière ouverture, mini-barres. Ouvre l'appli dans un nouvel onglet. */
export const ligneAppli = (a, st) => `
  <a class="ligne-appli" href="${echapper(a.adresse)}" target="_blank" rel="noopener">
    ${iconeAppli(a)}
    <span class="la-texte"><strong>${echapper(a.nom)}</strong><small>${echapper(derniereOuverture(st?.dernier))}</small></span>
    ${miniBarres(st?.jours7 ?? [0, 0, 0, 0, 0, 0, 0], a.couleur)}
  </a>`;
