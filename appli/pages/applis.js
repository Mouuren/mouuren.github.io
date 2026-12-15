/* Page « Applis » : les 4 applis les plus ouvertes cette semaine, puis toutes les applis rangées par catégorie
   (sections repliables, état gardé sur l'appareil). La liste est dans appli/config.js (applis, categories). */
import { local } from '../../socle/base.js';
import { ic, APPLIS, CATEGORIES, iconeAppli, miniBarres, derniereOuverture } from './commun.js';
import { chargerUsage, recentes, statsAppli } from './usage.js';

let ctxC, elC;

export async function afficher(el, ctx) {
  ctxC = ctx; elC = el;
  dessiner({ lignes: local.lire('usage-lu', null)?.lignes ?? [] });
  try { dessiner(await chargerUsage(ctx)); } catch { /* on garde la copie */ }
}
export const rafraichir = () => afficher(elC, ctxC);

const tuile = (a, st, e) => `
  <a class="tuile-appli" href="${e(a.adresse)}" target="_blank" rel="noopener">
    ${iconeAppli(a)}
    <span class="ta-texte"><strong>${e(a.nom)}</strong><small>${e(a.description ?? '')}</small></span>
    <span class="ta-pied"><small>${e(derniereOuverture(st.dernier, true))}</small>${miniBarres(st.jours7, a.couleur)}</span>
  </a>`;

function dessiner(u) {
  const e = ctxC.echapper;
  if (!APPLIS.length) {
    elC.innerHTML = `<div class="etat-vide">${ic('layout-grid', 'grande')}<strong>Aucune appli</strong><p>Ajoute tes applis dans appli/config.js (liste « applis »).</p></div>`;
    return;
  }
  const replies = local.lire('categories-replies', []);
  const rec = recentes(u.lignes, 4);
  const autres = APPLIS.filter(a => !CATEGORIES.some(c => c.id === a.categorie));
  const sections = [...CATEGORIES, ...(autres.length ? [{ id: '_autres', nom: 'Autres', icone: 'ellipsis' }] : [])];
  elC.innerHTML = `
    <div>
      <h2 class="titre-section">${ic('history', 'petite')} Récentes</h2>
      <div class="grille-applis">${rec.map(({ a, st }) => tuile(a, st, e)).join('')}</div>
    </div>
    ${sections.map(c => {
      const liste = c.id === '_autres' ? autres : APPLIS.filter(a => a.categorie === c.id);
      if (!liste.length) return '';
      return `
      <details class="categorie" data-cat="${e(c.id)}" ${replies.includes(c.id) ? '' : 'open'}>
        <summary>${ic(c.icone ?? 'layout-grid', 'petite')}<span>${e(c.nom)}</span><small>${liste.length}</small>${ic('chevron-down', 'petite fleche')}</summary>
        <div class="grille-applis">${liste.map(a => tuile(a, statsAppli(u.lignes, a.id, 7), e)).join('')}</div>
      </details>`;
    }).join('')}
    <p class="legende centre">Sur iPhone, une appli s'ouvre dans Safari : iOS ne laisse pas une appli de l'écran d'accueil en ouvrir une autre.</p>`;
  elC.querySelectorAll('details.categorie').forEach(d => d.addEventListener('toggle', () => {
    const r = new Set(local.lire('categories-replies', []));
    d.open ? r.delete(d.dataset.cat) : r.add(d.dataset.cat);
    local.ecrire('categories-replies', [...r]);
  }));
}
