/* socle/usage.js : stats d'usage, une ligne par jour et par appli dans commun_usage
   (ouvertures, secondes passées appli au premier plan, actions). Le Hub et le Wrapped les liront.

   Dans une page : ctx.usage.action()  → compte une action (ex. une entrée enregistrée). */
import { sb, ID, CONFIG, local, jourLocal } from './base.js';

const actif = CONFIG.modules.stats !== false;
let debut = null;

// Compteurs du jour gardés localement, envoyés par petits paquets (pas une requête par action)
const lire = () => local.lire('usage', {});
function ajouter(champ, n) {
  if (!actif) return;
  const u = lire(), j = jourLocal();
  u[j] = u[j] ?? { ouvertures: 0, secondes: 0, actions: 0 };
  u[j][champ] += n;
  local.ecrire('usage', u);
}

function arreterChrono() {
  if (debut === null) return;
  ajouter('secondes', Math.round((Date.now() - debut) / 1000));
  debut = null;
}

let envoiEnCours = false;
export async function envoyer() {
  if (!actif || envoiEnCours || !navigator.onLine) return;
  const u = lire();
  if (!Object.keys(u).length) return;
  envoiEnCours = true;
  try {
    for (const [j, c] of Object.entries(u)) {
      const { error } = await sb.rpc('commun_usage_ajouter', { p_appli: ID, p_jour: j, p_ouvertures: c.ouvertures, p_secondes: c.secondes, p_actions: c.actions });
      if (error) break;
      // Envoyé : on retire ce qui est parti (ce qui s'est ajouté entre-temps reste pour le prochain envoi)
      const reste = lire();
      if (reste[j]) {
        for (const k of ['ouvertures', 'secondes', 'actions']) reste[j][k] -= c[k];
        if (!reste[j].ouvertures && !reste[j].secondes && !reste[j].actions) delete reste[j];
        local.ecrire('usage', reste);
      }
    }
  } finally { envoiEnCours = false; }
}

export const usage = {
  action(n = 1) { ajouter('actions', n); },
};

/** Lancé une fois la session ouverte */
export function demarrerUsage() {
  if (!actif) return;
  ajouter('ouvertures', 1);
  debut = Date.now();
  envoyer();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { arreterChrono(); envoyer(); }
    else { ajouter('ouvertures', 1); debut = Date.now(); }
  });
  addEventListener('pagehide', arreterChrono);
}
