/* socle/coquille.js : démarrage de l'appli.
   Connexion, navigation (onglets en bas sur téléphone, barre latérale sur PC), chargement des pages,
   hors ligne, version, Quoi de neuf, stats d'usage.

   Une page = un fichier de appli/pages/ qui exporte :
     export async function afficher(el, ctx) { … }   // el : la zone de la page, ctx : les outils ci-dessous
     export function quitter() { … }                  // facultatif : appelé quand on change de page
   ctx = { config, sb, donnees, parametres, usage, rappels, utilisateur, entete, lien, aller, table, echapper, icone, toast }
   (lien = paramètres de l'adresse : #partage?code=abc → ctx.lien.get('code')) */
import { CONFIG, ID, sb, configuree, table, echapper, icone, local } from './base.js';
import { donnees, parametres, synchroniser, enAttente, oublier } from './donnees.js';
import { usage, demarrerUsage, envoyer as envoyerUsage } from './usage.js';
import * as pageReglages from './reglages.js';
import { rappels } from './push.js';

const ds = window.ds;
const M = CONFIG.modules;
const REGLAGES = { id: 'reglages', titre: 'Réglages', icone: 'settings', interne: true };
const pagesNav = CONFIG.pages.filter(p => !p.public && !p.cachee);
const toutes = [...CONFIG.pages, REGLAGES];
let utilisateur = null, pageActuelle = null, moduleActuel = null;

const route = () => location.hash.slice(1).split('?')[0];
/** Paramètres après le ? de l'adresse : #partage?code=abc → ctx.lien.get('code') */
const lienParams = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
const html = (s, ...v) => s.reduce((a, b, i) => a + b + (i < v.length ? v[i] : ''), '');
const urlPage = f => new URL('../appli/pages/' + f, import.meta.url).href;
const logo = 'appli/logo.svg';

/* ---------------- Service worker : hors ligne et notifications ---------------- */
if ('serviceWorker' in navigator && (M.horsLigne !== false || M.push)) {
  navigator.serviceWorker.register('sw.js?v=' + encodeURIComponent(CONFIG.appli.version), { updateViaCache: 'none' })
    .catch(e => console.warn('Service worker non enregistré', e));
}

/* Nouvelle version : sur iPhone, une appli installée peut rester ouverte des jours.
   Quand elle revient au premier plan, on regarde si config.js annonce une autre version. */
async function verifierVersion() {
  if (!navigator.onLine) return;
  try {
    const t = await (await fetch('appli/config.js', { cache: 'no-store' })).text();
    const v = t.match(/version:\s*['"]([^'"]+)['"]/)?.[1];
    if (v && v !== CONFIG.appli.version) bandeau('version', `Nouvelle version ${v} disponible.`, 'Mettre à jour', () => location.reload());
  } catch { /* hors ligne */ }
}

/* ---------------- Bandeaux (hors ligne, en attente, nouvelle version) ---------------- */
function bandeau(cle, texte, libelle, action) {
  let zone = document.getElementById('bandeaux');
  if (!zone) { zone = Object.assign(document.createElement('div'), { id: 'bandeaux' }); zone.setAttribute('role', 'status'); document.body.prepend(zone); }
  let b = zone.querySelector(`[data-cle="${cle}"]`);
  if (!texte) { b?.remove(); document.body.classList.toggle('avec-bandeau', !!zone.children.length); return; }
  if (!b) { b = document.createElement('div'); b.className = 'bandeau'; b.dataset.cle = cle; zone.appendChild(b); }
  b.innerHTML = `<span>${echapper(texte)}</span>` + (libelle ? `<button type="button" class="btn discret">${echapper(libelle)}</button>` : '');
  if (action) b.querySelector('button').onclick = action;
  document.body.classList.add('avec-bandeau');
}
function majHorsLigne() {
  const n = enAttente(), hors = !navigator.onLine;
  const att = n ? `${n} changement${n > 1 ? 's' : ''} en attente d'envoi` : '';
  bandeau('reseau', hors ? `Hors ligne${att ? ' · ' + att : ' · tout sera envoyé au retour du réseau'}` : att);
}
window.addEventListener('donnees:etat', majHorsLigne);
window.addEventListener('donnees:synchro', e => { ds.toast(e.detail.envoyes > 1 ? `${e.detail.envoyes} changements synchronisés` : 'Synchronisé'); rafraichirPage(); });

/* ---------------- Écrans ---------------- */
function ecran(contenu, classe = '') {
  document.body.className = classe;
  document.body.querySelectorAll(':scope > :not(#bandeaux):not(.toasts):not(dialog[open])').forEach(n => n.remove());
  document.body.insertAdjacentHTML('beforeend', contenu);
}

function ecranAConfigurer() {
  ecran(html`
    <main class="page etroite">
      <div class="carte">
        <h1>${echapper(CONFIG.appli.nom)}</h1>
        <p>L'appli n'est pas encore reliée à Supabase.</p>
        <p class="doux">Ouvre <strong>appli/config.js</strong> et remplis le bloc <strong>supabase</strong> (URL, clé publique, clé VAPID). Le README explique où les trouver.</p>
      </div>
    </main>`);
}

function ecranConnexion(message = '') {
  ecran(html`
    <main class="page etroite connexion">
      <img class="logo-connexion" src="${logo}" alt="" width="72" height="72">
      <h1>${echapper(CONFIG.appli.nom)}</h1>
      <form class="carte" id="cx-form">
        <label class="champ"><span>E-mail</span><input type="email" id="cx-email" autocomplete="username" required></label>
        <label class="champ"><span>Mot de passe</span><input type="password" id="cx-mdp" autocomplete="current-password" required></label>
        <button class="btn bloc grand" type="submit">Se connecter</button>
        <button class="btn discret bloc" type="button" id="cx-oubli">Mot de passe oublié ?</button>
        <p class="message" id="cx-msg" role="alert">${echapper(message)}</p>
      </form>
    </main>`, 'ecran-connexion');
  const msg = t => { document.getElementById('cx-msg').textContent = t; };
  document.getElementById('cx-form').onsubmit = async e => {
    e.preventDefault();
    const bouton = e.submitter; bouton.disabled = true; msg('');
    const { error } = await sb.auth.signInWithPassword({ email: document.getElementById('cx-email').value.trim(), password: document.getElementById('cx-mdp').value });
    bouton.disabled = false;
    if (error) msg(/invalid login/i.test(error.message) ? 'E-mail ou mot de passe incorrect.'
      : /fetch|network/i.test(error.message) ? 'Impossible de joindre Supabase. Vérifie ta connexion.' : error.message);
  };
  document.getElementById('cx-oubli').onclick = async () => {
    const email = document.getElementById('cx-email').value.trim();
    if (!email) return msg('Écris d\'abord ton e-mail.');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    msg(error ? error.message : 'Si ce compte existe, un e-mail avec un lien vient de partir.');
  };
}

function ecranNouveauMotDePasse() {
  ecran(html`
    <main class="page etroite connexion">
      <h1>Nouveau mot de passe</h1>
      <form class="carte" id="nm-form">
        <label class="champ"><span>Nouveau mot de passe</span><input type="password" id="nm-mdp" autocomplete="new-password" minlength="8" required></label>
        <button class="btn bloc grand" type="submit">Enregistrer</button>
        <p class="message" id="nm-msg" role="alert"></p>
      </form>
    </main>`, 'ecran-connexion');
  document.getElementById('nm-form').onsubmit = async e => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: document.getElementById('nm-mdp').value });
    if (error) document.getElementById('nm-msg').textContent = error.message;
    else { ds.toast('Mot de passe changé'); history.replaceState(null, '', location.pathname); lancer(); }
  };
}

/* ---------------- Navigation ---------------- */
function construireNav() {
  const trop = pagesNav.length + 1 > 5;           // + Réglages
  const surMobile = trop ? pagesNav.slice(0, 4) : pagesNav;
  const lien = (p, classe = '') => html`
    <a href="#${p.id}" data-page="${p.id}" class="${classe}">${icone(p.icone || 'circle-alert')}<span>${echapper(p.titre)}</span></a>`;
  const nav = html`
    <nav class="onglets ${CONFIG.identite.onglets === 'texte' ? 'texte' : ''}" aria-label="Navigation">
      <a class="logo-app" href="#${pagesNav[0]?.id ?? 'reglages'}"><img src="${logo}" alt="" width="28" height="28"><span>${echapper(CONFIG.appli.nom)}</span></a>
      ${pagesNav.map(p => lien(p, surMobile.includes(p) ? '' : 'solo-pc')).join('')}
      ${trop ? html`<button type="button" class="solo-mobile" id="nav-plus">${icone('ellipsis')}<span>Plus</span></button>` : ''}
      ${lien(REGLAGES, 'bas' + (trop ? ' solo-pc' : ''))}
    </nav>
    <main class="page" id="page"></main>
    ${trop ? html`
    <dialog class="fenetre" id="fenetre-plus" aria-labelledby="plus-titre">
      <header><h3 id="plus-titre">Plus</h3><button class="btn discret icone-seule" data-fermer aria-label="Fermer">${icone('x')}</button></header>
      <ul class="liste">${[...pagesNav.slice(4), REGLAGES].map(p => html`
        <li><a class="lien-plus" href="#${p.id}" data-fermer>${icone(p.icone)}<span>${echapper(p.titre)}</span>${icone('chevron-right', 'petite')}</a></li>`).join('')}</ul>
    </dialog>` : ''}`;
  ecran(nav, 'app');
  document.getElementById('nav-plus')?.addEventListener('click', () => ds.fenetre.ouvrir('#fenetre-plus'));
}

function marquerOnglet(id) {
  const horsMobile = pagesNav.slice(4).some(p => p.id === id) || (pagesNav.length + 1 > 5 && id === 'reglages');
  document.querySelectorAll('.onglets [data-page]').forEach(a =>
    a.dataset.page === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.getElementById('nav-plus')?.classList.toggle('actif', horsMobile);
}

/* Grand titre qui se réduit au défilement */
addEventListener('scroll', () => document.querySelector('.titre-page')?.classList.toggle('reduit', scrollY > 24), { passive: true });

function ctx(entete) {
  return {
    config: CONFIG, sb, donnees, parametres, usage, rappels, utilisateur, entete, table, echapper, icone,
    lien: lienParams(), toast: ds.toast, aller: id => { location.hash = id; }, deconnecter,
  };
}

async function afficherPage(id) {
  const page = toutes.find(p => p.id === id);
  if (!page) return afficherPage(pagesNav[0]?.id ?? 'reglages');
  if (!page.public && !utilisateur) return;
  try { moduleActuel?.quitter?.(); } catch { /* rien */ }
  pageActuelle = page;

  let zone = document.getElementById('page');
  if (page.public) {                                // page sans compte : pas de navigation
    ecran('<main class="page" id="page"></main>', 'public');
    zone = document.getElementById('page');
  }
  zone.innerHTML = html`
    <header class="titre-page"><h1>${echapper(page.titre)}</h1><div class="actions-titre"></div></header>
    <section id="contenu"></section>`;
  if (!page.public) marquerOnglet(page.id);
  document.title = page.titre + ' · ' + CONFIG.appli.nom;
  scrollTo(0, 0);
  const el = zone.querySelector('#contenu');
  try {
    moduleActuel = page.interne ? pageReglages : await import(urlPage(page.fichier));
    await moduleActuel.afficher(el, ctx(zone.querySelector('.actions-titre')));
  } catch (e) {
    console.error(e);
    el.innerHTML = html`<div class="etat-vide">${icone('triangle-alert', 'grande')}<strong>Cette page n'a pas pu s'afficher</strong><p>${echapper(e.message ?? e)}</p></div>`;
  }
}

function rafraichirPage() {
  if (pageActuelle && !pageActuelle.interne && moduleActuel?.rafraichir) moduleActuel.rafraichir();
}

addEventListener('hashchange', () => afficherPage(route()));

/* ---------------- Session ---------------- */
async function deconnecter() {
  oublier();
  await sb.auth.signOut();
}

let lancee = false;
async function demarrerSession(user) {
  utilisateur = user;
  if (lancee) return;
  lancee = true;
  construireNav();
  majHorsLigne();
  await afficherPage(route() || pagesNav[0]?.id || 'reglages');
  synchroniser();
  demarrerUsage();
  if (M.quoiDeNeuf) {
    try {
      const { default: nouveautes } = await import(new URL('../appli/nouveautes.js', import.meta.url).href);
      ds.quoiDeNeuf(CONFIG.appli.version, nouveautes[CONFIG.appli.version] ?? [], { icones: window.DS_ICONES });
    } catch (e) { console.warn('nouveautes.js illisible', e); }
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !utilisateur) return;
  synchroniser();
  verifierVersion();
  rafraichirPage();
});

async function lancer() {
  const id = route();
  const page = CONFIG.pages.find(p => p.id === id);
  if (page?.public) return afficherPage(id);       // accès sans compte : jamais de connexion anonyme
  if (!configuree) return ecranAConfigurer();
  const { data: { session } } = await sb.auth.getSession();
  if (session) demarrerSession(session.user);
  else ecranConnexion();
}

sb.auth.onAuthStateChange((evenement, session) => {
  if (evenement === 'PASSWORD_RECOVERY') return ecranNouveauMotDePasse();
  if (evenement === 'SIGNED_IN' && session && !lancee && !/type=recovery/.test(location.hash)) {
    if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname);
    demarrerSession(session.user);
  }
  if (evenement === 'SIGNED_OUT') { lancee = false; utilisateur = null; envoyerUsage(); ecranConnexion(); }
});

lancer();
