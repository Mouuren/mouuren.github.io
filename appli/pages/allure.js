/* allure.js : séance du jour, lue dans les tables d'Allure (semaines, seances) du même projet Supabase.
   Lecture seule : le Hub ne modifie jamais Allure. Même calcul que l'accueil d'Allure :
   objectif de la semaine (nombre de séances, durée), prochaine séance en alternant renfo et cardio. */
import { local, erreurReseau } from '../../socle/base.js';
import { J, lundiDe, jourLocal, appli } from './commun.js';

export const NOMS = { renfo: 'Renfo', cardio: 'Cardio', course: 'Course', salle: 'Salle' };
const TITRES = { renfo: 'Renforcement', cardio: 'Cardio', course: 'Course', salle: 'Salle de sport' };

/** Données brutes, gardées sur l'appareil pour le hors ligne. null si Allure n'est pas utilisable. */
export async function chargerAllure(ctx) {
  if (!appli('allure')) return null;
  if (navigator.onLine) {
    try {
      const lundi = lundiDe();
      const depuis = new Date(Date.now() - 400 * J).toISOString();
      const [s, l] = await Promise.all([
        ctx.sb.from('semaines').select('debut, nb_seances, duree_min').eq('debut', lundi).maybeSingle(),
        ctx.sb.from('seances').select('type, fait_le, duree_prevue_min, duree_reelle_min').gte('fait_le', depuis).order('fait_le', { ascending: false }),
      ]);
      if (s.error || l.error) throw s.error ?? l.error;
      const brut = { lundi, semaine: s.data, seances: l.data ?? [], t: Date.now() };
      local.ecrire('allure', brut);
      return brut;
    } catch (e) {
      if (!erreurReseau(e)) return { erreur: e.message ?? String(e) };
    }
  }
  return local.lire('allure', null);
}

// Série : jours depuis le début de la chaîne de séances, avec au plus 2 jours de repos d'affilée (comme Allure)
function serie(seances) {
  const jours = [...new Set(seances.map(s => jourLocal(new Date(s.fait_le))))].sort().reverse();
  const auj = jourLocal();
  const ecart = (a, b) => Math.round((new Date(a + 'T12:00') - new Date(b + 'T12:00')) / J);
  if (!jours.length || ecart(auj, jours[0]) > 2) return 0;
  let debut = jours[0];
  for (const j of jours.slice(1)) {
    if (ecart(debut, j) > 3) break;
    debut = j;
  }
  return ecart(auj, debut) + 1;
}

/** Ce que le Hub affiche */
export function seanceDuJour(brut) {
  if (!brut || brut.erreur) return null;
  const seances = brut.seances ?? [];
  const lundi = lundiDe();
  const semaine = brut.lundi === lundi ? brut.semaine : null;   // copie d'une semaine passée : objectif inconnu
  const debutSemaine = new Date(lundi + 'T00:00').getTime();
  const cetteSemaine = seances.filter(s => new Date(s.fait_le).getTime() >= debutSemaine);
  const auj = jourLocal();
  const duJour = seances.find(s => jourLocal(new Date(s.fait_le)) === auj);
  const prochain = seances[0]?.type === 'renfo' ? 'cardio' : 'renfo';
  const idxAuj = (new Date().getDay() + 6) % 7;
  const bande = Array.from({ length: 7 }, (_, i) => {
    const jour = jourLocal(new Date(debutSemaine + i * J + 12 * 3600000));
    const s = cetteSemaine.find(x => jourLocal(new Date(x.fait_le)) === jour);
    return { fait: !!s, type: s ? NOMS[s.type] ?? '' : '', aujourdhui: i === idxAuj };
  });
  return {
    semaine,
    faites: cetteSemaine.length,
    prevues: semaine?.nb_seances ?? null,
    duree: semaine?.duree_min ?? null,
    faiteAujourdhui: duJour ? { type: NOMS[duJour.type] ?? duJour.type, minutes: Math.round(duJour.duree_reelle_min ?? duJour.duree_prevue_min ?? 0) } : null,
    objectifAtteint: semaine ? cetteSemaine.length >= semaine.nb_seances : false,
    titre: TITRES[prochain],
    serie: serie(seances),
    bande,
  };
}
