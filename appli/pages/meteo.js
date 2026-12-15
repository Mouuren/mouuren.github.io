/* meteo.js : météo du jour avec Open-Meteo (gratuit, sans clé, sans compte), appelé directement depuis le Hub.
   La dernière prévision est gardée sur l'appareil : sans réseau, elle reste affichée avec son heure. */
import { local } from '../../socle/base.js';
import { CONFIG } from '../../socle/base.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const FRAICHEUR = 30 * 60000;   // on redemande au bout de 30 minutes

/** Ville choisie dans Réglages, sinon celle de config.js */
export const villeDe = params => (params?.ville?.lat != null ? params.ville : CONFIG.ville);

export async function chargerMeteo(ville, { forcer = false } = {}) {
  const cle = `${(+ville.lat).toFixed(2)},${(+ville.lon).toFixed(2)}`;
  const copie = local.lire('meteo', null);
  const recente = copie && copie.cle === cle && Date.now() - copie.t < FRAICHEUR;
  if (copie && copie.cle === cle && (recente && !forcer || !navigator.onLine)) return { ...copie, horsLigne: !navigator.onLine };
  try {
    const u = `${API}?latitude=${ville.lat}&longitude=${ville.lon}`
      + '&current=temperature_2m,apparent_temperature,weather_code,is_day'
      + '&hourly=temperature_2m,precipitation_probability,weather_code'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_gusts_10m_max'
      + '&timezone=auto&forecast_days=6';
    const r = await fetch(u);
    if (!r.ok) throw new Error('Open-Meteo répond ' + r.status);
    const donnees = await r.json();
    const sortie = { cle, t: Date.now(), donnees };
    local.ecrire('meteo', sortie);
    return sortie;
  } catch (e) {
    if (copie && copie.cle === cle) return { ...copie, horsLigne: true };
    throw e;
  }
}

/** Recherche d'une ville (Réglages) */
export async function chercherVille(nom) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nom)}&count=6&language=fr&format=json`);
  if (!r.ok) throw new Error('Recherche impossible');
  const d = await r.json();
  return (d.results ?? []).map(v => ({ nom: v.name, detail: [v.admin1, v.country].filter(Boolean).join(', '), lat: +v.latitude.toFixed(4), lon: +v.longitude.toFixed(4) }));
}

/* ---------- Codes météo (WMO) ---------- */
export function decrire(code, jour = true) {
  if (code === 0) return { texte: jour ? 'Ensoleillé' : 'Ciel dégagé', icone: jour ? 'sun' : 'moon' };
  if (code <= 2) return { texte: code === 1 ? 'Plutôt ensoleillé' : 'Éclaircies', icone: jour ? 'cloud-sun' : 'cloud-moon' };
  if (code === 3) return { texte: 'Couvert', icone: 'cloud' };
  if (code <= 48) return { texte: 'Brouillard', icone: 'cloud-fog' };
  if (code <= 57) return { texte: 'Bruine', icone: 'cloud-drizzle' };
  if (code <= 67) return { texte: 'Pluie', icone: 'cloud-rain' };
  if (code <= 77) return { texte: 'Neige', icone: 'cloud-snow' };
  if (code <= 82) return { texte: 'Averses', icone: 'cloud-rain' };
  if (code <= 86) return { texte: 'Averses de neige', icone: 'cloud-snow' };
  return { texte: 'Orages', icone: 'cloud-lightning' };
}
const neige = c => (c >= 71 && c <= 77) || c === 85 || c === 86;

/** Index de l'heure h d'aujourd'hui dans les prévisions horaires (le fuseau est celui de la ville) */
const indexHeure = (d, h) => d.hourly.time.findIndex(t => t.startsWith(d.daily.time[0]) && +t.slice(11, 13) === h);

/** Matin, midi, soir : température à 9 h, 13 h, 18 h, et risque de pluie maximum sur le créneau */
export function moments(d) {
  const creneau = (nom, h, de, a) => {
    const i = indexHeure(d, h);
    const probas = [];
    for (let x = de; x < a; x++) { const k = indexHeure(d, x); if (k >= 0) probas.push(d.hourly.precipitation_probability[k] ?? 0); }
    return { nom, temp: Math.round(d.hourly.temperature_2m[i]), ...decrire(d.hourly.weather_code[i], h < 19), pluie: Math.max(0, ...probas) };
  };
  return [creneau('Matin', 9, 6, 11), creneau('Midi', 13, 11, 15), creneau('Soir', 18, 15, 21)];
}

/** Les 5 jours suivants (PC) */
export const prochainsJours = d => d.daily.time.slice(1, 6).map((t, k) => ({
  date: t, max: Math.round(d.daily.temperature_2m_max[k + 1]), min: Math.round(d.daily.temperature_2m_min[k + 1]),
  pluie: d.daily.precipitation_probability_max[k + 1] ?? 0, ...decrire(d.daily.weather_code[k + 1]),
}));

/** Heure actuelle dans le fuseau de la ville (0 à 23) */
const heureVille = d => +(d.current.time ?? '').slice(11, 13) || new Date().getHours();

/** Une phrase utile seulement quand il y a lieu : pluie, neige, gel, vent, chaleur. Sinon ''. */
export function phraseUtile(d) {
  const maintenant = heureVille(d);
  const c = d.current.weather_code;
  if (c >= 51 && c <= 67 || c >= 80 && c <= 82) return { icone: 'umbrella', texte: 'Il pleut en ce moment, prends un parapluie.' };
  for (let h = Math.max(maintenant, 6); h <= 21; h++) {
    const i = indexHeure(d, h);
    if (i < 0) continue;
    if (neige(d.hourly.weather_code[i])) return { icone: 'snowflake', texte: `Neige prévue vers ${h} h.` };
    if ((d.hourly.precipitation_probability[i] ?? 0) >= 50) return { icone: 'umbrella', texte: `Pluie vers ${h} h, prends un parapluie.` };
  }
  const min = d.daily.temperature_2m_min[0], max = d.daily.temperature_2m_max[0];
  if (min <= 0) return { icone: 'thermometer', texte: maintenant < 12 ? 'Gel ce matin : attention au verglas.' : 'Gel cette nuit.' };
  if ((d.daily.wind_gusts_10m_max[0] ?? 0) >= 60) return { icone: 'wind', texte: `Rafales jusqu'à ${Math.round(d.daily.wind_gusts_10m_max[0])} km/h.` };
  if (max >= 30) return { icone: 'thermometer', texte: `Jusqu'à ${Math.round(max)}° aujourd'hui : pense à boire.` };
  return null;
}
