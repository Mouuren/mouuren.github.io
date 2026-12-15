// @ts-nocheck
// Fonction Supabase « push » : notifications de TOUTES les applis faites avec modele-appli (socle 1.1.0).
// À déployer une seule fois. Secrets utilisés (déjà créés pour Allure) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET
// Appels possibles :
//   - le planificateur, toutes les 15 min (en-tête x-cron-secret) : envoie les rappels dus de commun_rappels ;
//   - une autre fonction du serveur (x-cron-secret) avec { user_id, appli, titre, texte, url } : envoi immédiat ;
//   - une appli connectée avec { appli, test: true } : notification de test sur ses appareils.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
const PAS = 15;   // minutes entre deux passages du planificateur

// Date, jour (1 = lundi … 7 = dimanche) et minutes depuis minuit, dans le fuseau de la personne
function local(maintenant: Date, fuseau: string) {
  let tz = fuseau;
  try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); } catch { tz = 'Europe/Paris'; }
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(maintenant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, jour: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1, minutes: +p.hour * 60 + +p.minute };
}
const enMinutes = (h: string) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

async function envoyer(userId: string, appli: string, notif: Record<string, unknown>) {
  const { data: abos, error } = await admin.from('commun_push_abonnements').select('id, endpoint, p256dh, auth').eq('user_id', userId).eq('appli', appli);
  const res = { envoyees: 0, abonnes: abos?.length ?? 0, erreurs: [] as string[] };
  if (error) res.erreurs.push(`lecture des abonnements : ${error.message}`);
  for (const a of abos ?? []) {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(notif), { TTL: 3600 });
      res.envoyees++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await admin.from('commun_push_abonnements').delete().eq('id', a.id);   // appareil désabonné
      res.erreurs.push(`${e.statusCode ?? ''} ${e.body ?? e.message}`.trim());
    }
  }
  return res;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  const corps = await req.json().catch(() => ({}));
  const secret = req.headers.get('x-cron-secret');
  const serveur = !!secret && secret === Deno.env.get('CRON_SECRET');

  // ----- Appel depuis une appli : notification de test -----
  if (!serveur) {
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
    const { data } = await admin.auth.getUser(jeton);
    if (!data?.user) return json({ erreur: 'Non autorisé' }, 401);
    if (!corps.appli) return json({ erreur: 'appli manquante' }, 400);
    return json(await envoyer(data.user.id, corps.appli, { titre: 'Notifications activées ✅', texte: 'Tout fonctionne.', url: './', tag: 'test' }));
  }

  // ----- Envoi immédiat demandé par une autre fonction du serveur -----
  if (corps.user_id && corps.appli && corps.titre) {
    return json(await envoyer(corps.user_id, corps.appli, { titre: corps.titre, texte: corps.texte ?? '', url: corps.url ?? './', tag: corps.tag }));
  }

  // ----- Passage du planificateur : rappels dus dans ce quart d'heure -----
  const maintenant = new Date();
  const { data: rappels, error } = await admin.from('commun_rappels').select('*').eq('actif', true);
  if (error) return json({ erreur: error.message }, 500);
  let total = 0;
  for (const r of rappels ?? []) {
    const loc = local(maintenant, r.fuseau);
    const debut = enMinutes(r.heure.slice(0, 5));
    if (!r.jours.includes(loc.jour) || loc.minutes < debut || loc.minutes >= debut + PAS) continue;
    // Socle 1.1 : hors de la période choisie, ou déjà fait (dates AAAA-MM-JJ, comparables comme du texte)
    if ((r.du && loc.date < r.du) || (r.au && loc.date > r.au) || (r.fait_le && r.fait_le >= loc.date)) continue;
    // clé unique par jour : si le planificateur passe deux fois, le rappel ne part qu'une fois
    const { error: deja } = await admin.from('commun_push_envoyes').insert({ user_id: r.user_id, appli: r.appli, rappel: r.rappel, cle: loc.date });
    if (deja) continue;
    total += (await envoyer(r.user_id, r.appli, { titre: r.titre, texte: r.texte, url: r.url ?? './', tag: r.appli + '-' + r.rappel })).envoyees;
  }
  await admin.from('commun_push_envoyes').delete().lt('envoye_le', new Date(Date.now() - 30 * 86400000).toISOString());
  return json({ envoyees: total });
});
