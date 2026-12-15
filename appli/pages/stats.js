/* Page « Stats » : usage de chaque appli sur 7 jours, 30 jours ou l'année, rangé par catégorie.
   Par appli : ouvertures, temps passé, jours utilisés, série de jours d'affilée et graphique des 30 derniers jours.
   Les stats commencent le jour où chaque appli envoie ses données (pas d'historique avant). */
import { local } from '../../socle/base.js';
import { ic, APPLIS, CATEGORIES, iconeAppli, duree, nombre, pluriel, jourLocal, plusJours, versDate, MOIS } from './commun.js';
import { chargerUsage, statsAppli } from './usage.js';

const PERIODES = [{ id: 7, nom: '7 jours' }, { id: 30, nom: '30 jours' }, { id: 'annee', nom: 'Année' }];
let ctxC, elC, periode = local.lire('periode-stats', 7), donnees = null;

export async function afficher(el, ctx) {
  ctxC = ctx; elC = el;
  if (!PERIODES.some(p => p.id === periode)) periode = 7;
  ctx.entete.innerHTML = `<div class="segments petits" role="group" aria-label="Période">${PERIODES.map(p =>
    `<button type="button" data-p="${p.id}" aria-pressed="${p.id === periode}">${p.nom}</button>`).join('')}</div>`;
  ctx.entete.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    periode = b.dataset.p === 'annee' ? 'annee' : +b.dataset.p;
    local.ecrire('periode-stats', periode);
    ctx.entete.querySelectorAll('[data-p]').forEach(x => x.setAttribute('aria-pressed', x === b));
    dessiner();
  });
  donnees = { lignes: local.lire('usage-lu', null)?.lignes ?? [] };
  dessiner();
  try { donnees = await chargerUsage(ctx); dessiner(); } catch (e) { ctx.toast('Stats indisponibles : ' + (e.message ?? e), { type: 'ko' }); }
}
export const rafraichir = () => afficher(elC, ctxC);

/** Barres des 30 derniers jours (SVG) */
function graphique(valeurs, couleur) {
  const max = Math.max(1, ...valeurs), l = 300, h = 64, pas = l / valeurs.length;
  const auj = jourLocal();
  return `<svg class="graphe" viewBox="0 0 ${l} ${h + 16}" role="img" aria-label="Ouvertures des 30 derniers jours">
    ${valeurs.map((v, k) => {
      const bh = v ? Math.max(4, Math.round(v / max * h)) : 2;
      return `<rect x="${(k * pas + 1).toFixed(1)}" y="${h - bh}" width="${(pas - 2).toFixed(1)}" height="${bh}" rx="2" fill="${v ? couleur : 'var(--bord)'}"><title>${versDate(plusJours(auj, k - 29)).getDate()} ${MOIS[versDate(plusJours(auj, k - 29)).getMonth()]} : ${v}</title></rect>`;
    }).join('')}
    <text x="0" y="${h + 14}" class="graphe-t">il y a 30 j</text><text x="${l}" y="${h + 14}" text-anchor="end" class="graphe-t">aujourd'hui</text>
  </svg>`;
}

function dessiner() {
  const e = ctxC.echapper;
  const lignes = donnees?.lignes ?? [];
  const st = new Map(APPLIS.map(a => [a.id, statsAppli(lignes, a.id, periode)]));
  const somme = (liste, k) => liste.reduce((s, a) => s + st.get(a.id)[k], 0);
  const rien = !lignes.length;
  elC.innerHTML = `
    <div class="stats">
      <div class="stat"><small>Ouvertures</small><strong>${nombre(somme(APPLIS, 'ouvertures'))}</strong></div>
      <div class="stat"><small>Temps dans mes applis</small><strong>${duree(somme(APPLIS, 'secondes'))}</strong></div>
      <div class="stat"><small>Applis utilisées</small><strong>${APPLIS.filter(a => st.get(a.id).ouvertures > 0).length}<span class="sur"> / ${APPLIS.length}</span></strong></div>
    </div>
    ${rien ? `<div class="carte info-stats">${ic('info')}<p>Pas encore de stats. Elles arrivent dès que chaque appli les envoie : le Journal et le Bilan le font déjà, Allure et Intrigue après l'ajout de leur fichier usage.js (voir le README du Hub).</p></div>` : ''}
    ${CATEGORIES.map(c => {
      const liste = APPLIS.filter(a => a.categorie === c.id);
      if (!liste.length) return '';
      return `
      <div>
        <h2 class="titre-section">${ic(c.icone ?? 'layout-grid', 'petite')} ${e(c.nom)}<span class="total">${pluriel(somme(liste, 'ouvertures'), 'ouverture')} · ${duree(somme(liste, 'secondes'))}</span></h2>
        <div class="grille-stats">${liste.map(a => {
          const s = st.get(a.id);
          return `
          <article class="carte stat-appli">
            <header>${iconeAppli(a)}<div><strong>${e(a.nom)}</strong><small>${s.serie ? `${ic('flame', 'petite')} ${pluriel(s.serie, 'jour')} d'affilée` : 'pas de série en cours'}</small></div></header>
            <div class="chiffres">
              <div><b>${nombre(s.ouvertures)}</b><small>ouvertures</small></div>
              <div><b>${duree(s.secondes)}</b><small>temps</small></div>
              <div><b>${s.joursActifs}</b><small>jours utilisés</small></div>
              ${s.actions ? `<div><b>${nombre(s.actions)}</b><small>actions</small></div>` : ''}
            </div>
            ${graphique(s.jours30, a.couleur ?? 'var(--accent)')}
          </article>`;
        }).join('')}</div>
      </div>`;
    }).join('')}`;
}
