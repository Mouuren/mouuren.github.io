/* socle/push.js : notifications push (module « push »).
   L'abonnement de l'appareil va dans commun_push_abonnements, les réglages des rappels dans commun_rappels.
   La fonction Supabase « push », appelée toutes les 15 minutes, envoie les rappels dus.

   Depuis le socle 1.1, une page peut aussi (ctx.rappels) :
     ctx.rappels.fait('soir')                  // le rappel « soir » ne partira pas aujourd'hui (c'est déjà fait)
     ctx.rappels.fait('resume', '2027-01-24')  // … ni jusqu'à cette date incluse
     ctx.rappels.periode('2027-01-18', '2027-03-26')   // rappels de l'appli envoyés seulement entre ces dates (null = sans limite)
   Sans réseau, ces appels ne font rien (le rappel partira simplement comme avant). */
import { sb, ID, CONFIG, fuseau, echapper, icone, local, jourLocal } from './base.js';

const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const nom = CONFIG.appli.nomCourt || CONFIG.appli.nom;

export async function etatPush() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installee = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (ios && !installee) return 'installer';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'indisponible';
  if (Notification.permission === 'denied') return 'refuse';
  if (Notification.permission !== 'granted') return 'inactif';
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ? 'actif' : 'inactif';
}

const TEXTES = {
  installer: `Sur iPhone, les notifications ne marchent que si ${nom} est installée : dans Safari, touche Partager puis « Sur l'écran d'accueil », et ouvre l'appli depuis son icône.`,
  indisponible: 'Ce navigateur ne gère pas les notifications.',
  refuse: `Les notifications sont bloquées. Autorise-les dans les réglages de l'appareil (iPhone : Réglages → Notifications → ${nom}).`,
  inactif: 'Les notifications ne sont pas activées sur cet appareil.',
  actif: 'Les notifications sont activées sur cet appareil.',
};

async function activer() {
  if (!CONFIG.supabase.vapid || /A_REMPLACER/.test(CONFIG.supabase.vapid)) throw new Error('Clé VAPID manquante dans appli/config.js');
  if (await Notification.requestPermission() !== 'granted') return;
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CONFIG.supabase.vapid) });
  const j = sub.toJSON();
  const { error } = await sb.from('commun_push_abonnements').upsert({ appli: ID, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' });
  if (error) throw error;
}

async function desactiver() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) { await sb.from('commun_push_abonnements').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
}

async function tester() {
  const { data, error } = await sb.functions.invoke('push', { body: { appli: ID, test: true } });
  if (error) throw new Error('la fonction « push » ne répond pas (' + (error.message ?? error) + ')');
  if (data?.envoyees) return 'Test envoyé : la notification arrive dans quelques secondes.';
  if (data?.abonnes === 0) return 'Aucun appareil abonné côté serveur : désactive puis réactive.';
  return data?.erreurs?.[0] ? 'Envoi refusé : ' + data.erreurs[0].slice(0, 160) : 'Rien n\'a été envoyé.';
}

/** Période et « déjà fait » des rappels de l'appli (colonnes du, au, fait_le de commun_rappels) */
export const rappels = {
  async fait(id, jusquau = jourLocal()) {
    if (!CONFIG.modules.push || !navigator.onLine) return;
    const deja = local.lire('rappels-fait', {});
    if (deja[id] && deja[id] >= jusquau) return;          // déjà signalé : pas de requête inutile
    const { error } = await sb.from('commun_rappels').update({ fait_le: jusquau }).eq('appli', ID).eq('rappel', id);
    if (!error) local.ecrire('rappels-fait', { ...deja, [id]: jusquau });
  },
  async periode(du = null, au = null) {
    if (!CONFIG.modules.push) return;
    const avant = local.lire('rappels-periode', {});
    local.ecrire('rappels-periode', { du, au });
    if (!navigator.onLine || (avant.du === du && avant.au === au && avant.envoye)) return;
    const { error } = await sb.from('commun_rappels').update({ du, au }).eq('appli', ID);
    if (!error) local.ecrire('rappels-periode', { du, au, envoye: true });
  },
};

/** Bloc « Notifications » de la page Réglages */
export async function blocPush(el) {
  el.innerHTML = `
    <h2 class="titre-bloc">Notifications</h2>
    <div class="carte">
      <p id="np-etat" class="doux">…</p>
      <div class="rangee-boutons">
        <button class="btn" id="np-activer" hidden>${icone('bell', 'petite')} Activer</button>
        <button class="btn secondaire" id="np-test" hidden>Envoyer un test</button>
        <button class="btn discret" id="np-desactiver" hidden>${icone('bell-off', 'petite')} Désactiver sur cet appareil</button>
      </div>
    </div>
    <ul class="liste" id="np-rappels"></ul>`;
  const $ = s => el.querySelector(s);

  async function rafraichir() {
    const e = await etatPush();
    $('#np-etat').textContent = TEXTES[e];
    $('#np-activer').hidden = e !== 'inactif';
    $('#np-test').hidden = $('#np-desactiver').hidden = e !== 'actif';
  }
  const action = (bouton, f) => bouton.addEventListener('click', async () => {
    bouton.disabled = true;
    try { const m = await f(); if (m) window.ds.toast(m); } catch (e) { window.ds.toast('Erreur : ' + (e.message ?? e), { type: 'ko' }); }
    bouton.disabled = false;
    rafraichir();
  });
  action($('#np-activer'), async () => { await activer(); await enregistrerTout(); return 'Notifications activées.'; });
  action($('#np-desactiver'), async () => { await desactiver(); return 'Notifications désactivées sur cet appareil.'; });
  action($('#np-test'), tester);

  // Rappels proposés par l'appli (config.js), avec les réglages enregistrés
  const modeles = CONFIG.rappels ?? [];
  const { data } = modeles.length ? await sb.from('commun_rappels').select('*').eq('appli', ID) : { data: [] };
  const etat = modeles.map(m => {
    const r = data?.find(x => x.rappel === m.id);
    return { ...m, actif: r?.actif ?? false, heure: r?.heure?.slice(0, 5) ?? m.heure, jours: r?.jours ?? m.jours ?? [1, 2, 3, 4, 5, 6, 7] };
  });
  const liste = $('#np-rappels');
  liste.hidden = !etat.length;
  liste.innerHTML = etat.map((r, i) => `
    <li class="rappel" data-i="${i}">
      <div>
        <label class="choix"><span><strong>${echapper(r.titre)}</strong><small>${echapper(r.texte)}</small></span>
          <input type="checkbox" class="interrupteur" data-champ="actif" ${r.actif ? 'checked' : ''}></label>
        <div class="rappel-reglages">
          <input type="time" step="900" value="${r.heure}" data-champ="heure" aria-label="Heure">
          <div class="segments jours" role="group" aria-label="Jours">${JOURS.map((j, k) =>
            `<button type="button" data-jour="${k + 1}" aria-pressed="${r.jours.includes(k + 1)}">${j}</button>`).join('')}</div>
        </div>
      </div>
    </li>`).join('');

  const periode = local.lire('rappels-periode', {});
  const ligne = r => ({ appli: ID, rappel: r.id, titre: r.titre, texte: r.texte, url: r.page ? './#' + r.page : './', heure: r.heure, jours: r.jours, actif: r.actif, fuseau: fuseau(),
    du: periode.du ?? r.du ?? null, au: periode.au ?? r.au ?? null });
  async function enregistrerTout() {
    if (!etat.length) return;
    const { error } = await sb.from('commun_rappels').upsert(etat.map(ligne), { onConflict: 'user_id,appli,rappel' });
    if (error) throw error;
  }
  let minuterie;
  const enregistrer = () => { clearTimeout(minuterie); minuterie = setTimeout(() => enregistrerTout().then(() => window.ds.toast('Rappels enregistrés')).catch(e => window.ds.toast('Erreur : ' + e.message, { type: 'ko' })), 500); };
  liste.addEventListener('change', e => {
    const r = etat[e.target.closest('[data-i]').dataset.i];
    if (e.target.dataset.champ === 'actif') r.actif = e.target.checked;
    if (e.target.dataset.champ === 'heure' && e.target.value) r.heure = e.target.value;
    enregistrer();
  });
  liste.addEventListener('click', e => {
    const b = e.target.closest('[data-jour]');
    if (!b) return;
    const r = etat[b.closest('[data-i]').dataset.i], j = +b.dataset.jour;
    r.jours = r.jours.includes(j) ? r.jours.filter(x => x !== j) : [...r.jours, j].sort();
    b.setAttribute('aria-pressed', r.jours.includes(j));
    enregistrer();
  });
  rafraichir();
}
