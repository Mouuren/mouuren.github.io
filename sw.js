/* sw.js : service worker (fait partie du socle, ne pas modifier dans une appli).
   - Le numéro de version vient de appli/config.js : le monter suffit à renouveler le cache.
   - Réseau d'abord (code toujours à jour, en contournant le cache de GitHub Pages), cache si hors ligne.
   - Supabase n'est jamais mis en cache.
   - Toutes les applis sont sur mouuren.github.io et partagent le même espace de cache :
     on ne supprime que les caches de CETTE appli (préfixe = id de l'appli).
   - Socle 1.1.1 : une appli servie à la racine du site (dépôt mouuren.github.io, ex. le Hub) a une portée « / »
     qui couvre aussi les autres applis. Elle ne touche alors qu'à ses propres fichiers (/, index.html, appli/, socle/, outils/). */
importScripts('appli/config.js');

const C = self.CONFIG;
const PREFIXE = 'appli-' + C.appli.id + '-';
const CACHE = PREFIXE + C.appli.version;

const SOCLE = [
  './', 'index.html', 'appli/config.js', 'socle/avant.js', 'socle/coquille.js', 'socle/coquille.css', 'socle/base.js',
  'socle/donnees.js', 'socle/usage.js', 'socle/push.js', 'socle/export.js', 'socle/reglages.js',
  'socle/lib/supabase.js', 'socle/ds/1.0/ds.js', 'socle/ds/1.0/tokens.css', 'socle/ds/1.0/base.css',
  'socle/ds/1.0/composants.css', 'socle/ds/1.0/icones.svg', 'socle/ds/1.0/polices/inter.woff2',
];
// Fichiers de l'appli, déduits de config.js : plus de liste à tenir à la main
const APPLI = [
  'appli/theme.css', 'appli/style.css', 'appli/nouveautes.js', 'appli/logo.svg', 'appli/manifest.json',
  'appli/icones/icone-192.png', 'appli/icones/apple-touch-icon.png', 'appli/icones/favicon-32.png',
  ...C.pages.map(p => 'appli/pages/' + p.fichier),
  ...(C.blocReglages ? ['appli/pages/' + C.blocReglages] : []),
  ...[C.identite.policeTitre, C.identite.policeTexte].filter(p => p && p.fichier).map(p => p.fichier),
  ...(C.fichiersHorsLigne ?? []),
];

// Chemins qui appartiennent à cette appli
const BASE = new URL('./', self.registration.scope).pathname;
const RACINE = BASE === '/';
function aMoi(chemin) {
  if (!chemin.startsWith(BASE)) return false;
  if (!RACINE) return true;
  return chemin === '/' || chemin === '/index.html' || chemin === '/sw.js' || /^\/(appli|socle|outils)\//.test(chemin);
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c =>
    // fichier par fichier : un fichier absent (theme.css vide, police non utilisée) ne bloque pas le reste
    Promise.allSettled([...SOCLE, ...APPLI].map(f => fetch(f, { cache: 'no-cache' }).then(r => r.ok && c.put(f, r))))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(cles => Promise.all(cles.filter(k => k.startsWith(PREFIXE) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname.endsWith('supabase.co') || url.hostname.endsWith('supabase.in')) return;
  const ici = url.origin === location.origin;
  if (ici && !aMoi(url.pathname)) return;   // une autre appli du même site : on ne s'en mêle pas
  e.respondWith(
    fetch(ici ? new Request(req, { cache: 'no-cache' }) : req)
      .then(rep => {
        if (rep.ok && C.modules.horsLigne !== false) { const copie = rep.clone(); caches.open(CACHE).then(c => c.put(req, copie)); }
        return rep;
      })
      .catch(async () => (await caches.match(req, { ignoreSearch: true }))
        ?? (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
  );
});

/* ---------- Notifications (fonction Supabase « push ») ---------- */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data?.json() ?? {}; } catch { d = { texte: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.titre ?? C.appli.nom, {
    body: d.texte ?? '', icon: 'appli/icones/icone-192.png', badge: 'appli/icones/favicon-32.png',
    tag: d.tag, data: { url: d.url ?? './' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url ?? './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(liste => {
    const ouverte = liste.find(c => c.url.startsWith(self.registration.scope) && aMoi(new URL(c.url).pathname));
    if (!ouverte) return clients.openWindow(url);
    return ouverte.focus().then(c => c.navigate(url)).catch(() => ouverte);
  }));
});
