// @ts-nocheck
// Fonction Supabase « hub » (Hub 1.0.0). À déployer une fois, nom : hub, « Verify JWT » DÉSACTIVÉ (comme push).
// Secrets utilisés (déjà créés pour Allure) : CRON_SECRET. SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
//
// Appels possibles :
//   - depuis le Hub connecté : { action: 'agenda' }          → lit les liens iCal de hub_agendas, renvoie les événements
//                              { action: 'tester', url }      → vérifie un lien iCal avant de l'enregistrer
//   - par le planificateur « hub-matin » (en-tête x-cron-secret) : { action: 'matin' }
//       → pour chaque notification du matin qui part dans les 20 prochaines minutes, prépare son texte
//         (météo, premier événement, séance du jour) dans commun_rappels. La fonction « push » l'envoie ensuite.
import { createClient } from 'npm:@supabase/supabase-js@2';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
const J = 86400000;
const VILLE = { nom: 'Bordeaux', lat: 44.8378, lon: -0.5792 };

/* ====================== Dates et fuseaux ====================== */
function fuseauValide(tz) {
  try { new Intl.DateTimeFormat('en-CA', { timeZone: tz }); return tz; } catch { return null; }
}
// Quelques noms Windows (Outlook) vers les noms habituels
const WINDOWS = { 'Romance Standard Time': 'Europe/Paris', 'W. Europe Standard Time': 'Europe/Berlin', 'GMT Standard Time': 'Europe/London', 'UTC': 'UTC' };
const fuseau = tz => fuseauValide(tz) ?? fuseauValide(WINDOWS[tz] ?? '') ?? 'Europe/Paris';

function parties(t, tz) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { a: +p.year, m: +p.month, j: +p.day, h: +p.hour, mi: +p.minute, s: +p.second, jour: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1, date: `${p.year}-${p.month}-${p.day}` };
}
// Heure murale dans un fuseau → instant UTC (deux passes pour les changements d'heure)
function versUtc(a, m, j, h, mi, s, tz) {
  const voulu = Date.UTC(a, m - 1, j, h, mi, s);
  let t = voulu;
  for (let i = 0; i < 2; i++) {
    const p = parties(t, tz);
    t += voulu - Date.UTC(p.a, p.m - 1, p.j, p.h, p.mi, p.s);
  }
  return t;
}
const dateTexte = t => new Date(t).toISOString().slice(0, 10);

/* ====================== iCal ====================== */
async function telecharger(url) {
  const u = url.trim().replace(/^webcal:\/\//i, 'https://');
  if (!/^https?:\/\//i.test(u)) throw new Error('lien invalide');
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(u, { signal: ctrl.signal, headers: { 'User-Agent': 'hub-agenda/1.0', Accept: 'text/calendar, */*' } });
    if (!r.ok) throw new Error(`le serveur répond ${r.status}`);
    const texte = await r.text();
    if (texte.length > 8_000_000) throw new Error('agenda trop gros');
    if (!/BEGIN:VCALENDAR/i.test(texte)) throw new Error('ce lien ne renvoie pas un agenda iCal');
    return texte;
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'trop long à répondre' : e.message);
  } finally { clearTimeout(minuterie); }
}

const deplier = t => t.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
const texteIcal = v => (v ?? '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

// "DTSTART;TZID=Europe/Paris:20261215T083000" → { t (UTC ms), journee, mur: {a,m,j,h,mi,s}, tz }
function dateIcal(nom, params, valeur, tzDefaut) {
  const v = valeur.trim();
  const d = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!d) return null;
  const [, a, m, j, h, mi, s, z] = d;
  if (h === undefined || /VALUE=DATE(?!-)/i.test(params)) {
    return { t: Date.UTC(+a, +m - 1, +j), journee: true, mur: { a: +a, m: +m, j: +j, h: 0, mi: 0, s: 0 }, tz: 'UTC' };
  }
  const tz = z ? 'UTC' : fuseau((params.match(/TZID=("?)([^;:"]+)\1/i)?.[2]) ?? tzDefaut);
  return { t: versUtc(+a, +m, +j, +h, +mi, +(s ?? 0), tz), journee: false, mur: { a: +a, m: +m, j: +j, h: +h, mi: +mi, s: +(s ?? 0) }, tz };
}

function lireEvenements(texte) {
  const lignes = deplier(texte);
  const tzCal = lignes.find(l => /^X-WR-TIMEZONE/i.test(l))?.split(':').slice(1).join(':').trim() ?? 'Europe/Paris';
  const evs = [];
  let ev = null;
  for (const l of lignes) {
    if (/^BEGIN:VEVENT/i.test(l)) { ev = { exdates: [] }; continue; }
    if (/^END:VEVENT/i.test(l)) { if (ev?.debut) evs.push(ev); ev = null; continue; }
    if (!ev) continue;
    const i = l.indexOf(':');
    if (i < 0) continue;
    const tete = l.slice(0, i), valeur = l.slice(i + 1);
    const [nom, ...ps] = tete.split(';');
    const params = ps.join(';');
    switch (nom.toUpperCase()) {
      case 'SUMMARY': ev.titre = texteIcal(valeur); break;
      case 'LOCATION': ev.lieu = texteIcal(valeur); break;
      case 'UID': ev.uid = valeur.trim(); break;
      case 'STATUS': ev.annule = /CANCELLED/i.test(valeur); break;
      case 'DTSTART': ev.debut = dateIcal(nom, params, valeur, tzCal); break;
      case 'DTEND': ev.fin = dateIcal(nom, params, valeur, tzCal); break;
      case 'DURATION': ev.duree = valeur.trim(); break;
      case 'RRULE': ev.rrule = Object.fromEntries(valeur.split(';').map(x => x.split('='))); break;
      case 'EXDATE': for (const x of valeur.split(',')) { const d = dateIcal(nom, params, x, tzCal); if (d) ev.exdates.push(d.t); } break;
      case 'RECURRENCE-ID': ev.recurrence = dateIcal(nom, params, valeur, tzCal); break;
    }
  }
  return evs;
}

function dureeIso(d) {
  const m = d?.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return 0;
  const [, w, j, h, mi, s] = m.map(x => +(x ?? 0));
  return (((w * 7 + j) * 24 + h) * 60 + mi) * 60000 + s * 1000;
}

// Déroule les événements (répétitions comprises) entre deux instants
function deplier_occurrences(evs, de, a) {
  const sortie = [];
  // Les occurrences modifiées (RECURRENCE-ID) remplacent celles de la série
  const remplaces = new Map();
  for (const e of evs) if (e.recurrence && e.uid) remplaces.set(e.uid + '|' + e.recurrence.t, true);
  for (const e of evs) {
    if (e.annule) continue;
    const longueur = e.fin ? e.fin.t - e.debut.t : e.duree ? dureeIso(e.duree) : (e.debut.journee ? J : 3600000);
    const pousser = t => {
      if (t + Math.max(longueur, 1) <= de || t >= a) return;
      if (e.exdates.includes(t)) return;
      if (!e.recurrence && e.uid && remplaces.has(e.uid + '|' + t)) return;
      sortie.push({ titre: e.titre || '(sans titre)', lieu: e.lieu || '', journee: e.debut.journee, debut: t, fin: t + longueur });
    };
    if (!e.rrule || e.recurrence) { pousser(e.debut.t); continue; }

    const r = e.rrule, freq = (r.FREQ ?? '').toUpperCase();
    const pas = Math.max(1, +(r.INTERVAL ?? 1));
    const fin = r.UNTIL ? dateIcal('UNTIL', '', r.UNTIL, e.debut.tz)?.t ?? Infinity : Infinity;
    const max = r.COUNT ? +r.COUNT : Infinity;
    const JOURS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    const parJour = r.BYDAY ? r.BYDAY.split(',').map(x => JOURS.indexOf(x.slice(-2))).filter(x => x >= 0) : null;
    const { a: a0, m: m0, j: j0, h, mi, s } = e.debut.mur;
    const tz = e.debut.tz;
    const instant = (aa, mm, jj) => e.debut.journee ? Date.UTC(aa, mm - 1, jj) : versUtc(aa, mm, jj, h, mi, s, tz);
    const base = Date.UTC(a0, m0 - 1, j0);
    const lundi0 = base - ((new Date(base).getUTCDay() + 6) % 7) * J;
    let n = 0;
    for (let k = 0; k < 3000 && n < max; k++) {
      let candidats = [];
      if (freq === 'DAILY') candidats = [base + k * pas * J];
      else if (freq === 'WEEKLY') {
        const lundi = lundi0 + k * pas * 7 * J;
        candidats = (parJour ?? [(new Date(base).getUTCDay() + 6) % 7]).slice().sort().map(d => lundi + d * J).filter(t => t >= base);
      } else if (freq === 'MONTHLY') {
        const d = new Date(Date.UTC(a0, m0 - 1 + k * pas, 1));
        const dernier = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        if (j0 <= dernier) candidats = [Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), j0)];
      } else if (freq === 'YEARLY') {
        const t = Date.UTC(a0 + k * pas, m0 - 1, j0);
        if (new Date(t).getUTCDate() === j0) candidats = [t];
      } else { pousser(e.debut.t); break; }
      let stop = false;
      for (const c of candidats) {
        const d = new Date(c);
        const t = instant(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
        if (t > fin || n >= max) { stop = true; break; }
        n++;
        if (t >= a) { stop = true; break; }
        pousser(t);
      }
      if (stop) break;
    }
  }
  return sortie;
}

async function lireAgendas(userId) {
  const { data: agendas, error } = await admin.from('hub_agendas').select('id, nom, url, couleur').eq('user_id', userId).eq('actif', true).order('ordre');
  if (error) throw error;
  const maintenant = Date.now();
  const de = maintenant - 2 * J, a = maintenant + 9 * J;
  const evenements = [], erreurs = [];
  await Promise.all((agendas ?? []).map(async ag => {
    try {
      const occ = deplier_occurrences(lireEvenements(await telecharger(ag.url)), de, a);
      for (const o of occ) evenements.push({
        titre: o.titre, lieu: o.lieu, journee: o.journee, agenda: ag.id, nomAgenda: ag.nom, couleur: ag.couleur,
        debut: o.journee ? dateTexte(o.debut) : new Date(o.debut).toISOString(),
        fin: o.journee ? dateTexte(o.fin) : new Date(o.fin).toISOString(),
      });
    } catch (e) { erreurs.push({ agenda: ag.id, nom: ag.nom, message: String(e.message ?? e) }); }
  }));
  evenements.sort((x, y) => (x.debut < y.debut ? -1 : 1));
  const ligne = { user_id: userId, evenements, erreurs, maj_le: new Date().toISOString() };
  await admin.from('hub_agenda_cache').upsert(ligne, { onConflict: 'user_id' });
  return ligne;
}

/* ====================== Notification du matin ====================== */
const WMO = c => c === 0 ? 'ciel dégagé' : c <= 2 ? 'éclaircies' : c === 3 ? 'couvert' : c <= 48 ? 'brouillard' : c <= 57 ? 'bruine'
  : c <= 67 ? 'pluie' : c <= 77 ? 'neige' : c <= 82 ? 'averses' : c <= 86 ? 'averses de neige' : 'orages';

async function meteo(ville) {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${ville.lat}&longitude=${ville.lon}&current=temperature_2m,weather_code`
    + '&hourly=precipitation_probability,weather_code&daily=temperature_2m_min,temperature_2m_max,weather_code&timezone=auto&forecast_days=1';
  const r = await fetch(u);
  if (!r.ok) throw new Error('Open-Meteo ' + r.status);
  return r.json();
}

function phraseMeteo(m, heureLocale) {
  const t = Math.round(m.current.temperature_2m);
  let p = `${t}°, ${WMO(m.current.weather_code)}`;
  const h = m.hourly;
  for (let i = Math.max(heureLocale, 6); i <= 21 && i < h.time.length; i++) {
    if (h.weather_code[i] >= 71 && h.weather_code[i] <= 77 || h.weather_code[i] === 85 || h.weather_code[i] === 86) { p += `, neige vers ${i} h`; return p; }
    if ((h.precipitation_probability[i] ?? 0) >= 50) { p += `, pluie vers ${i} h`; return p; }
  }
  if (m.daily.temperature_2m_min[0] <= 0) p += ', gel ce matin';
  else p += `, max ${Math.round(m.daily.temperature_2m_max[0])}°`;
  return p;
}

const hm = (h, mi) => `${h} h${mi ? ' ' + String(mi).padStart(2, '0') : ''}`;
const heureCourte = (iso, tz) => { const p = parties(Date.parse(iso), tz); return hm(p.h, p.mi); };

async function phraseAgenda(userId, tz, aujourdhui) {
  let cache = null;
  try { cache = await lireAgendas(userId); } catch { /* on garde l'ancien cache */ }
  if (!cache) cache = (await admin.from('hub_agenda_cache').select('evenements').eq('user_id', userId).maybeSingle()).data;
  const evs = (cache?.evenements ?? []).filter(e => e.journee ? e.debut <= aujourdhui && e.fin > aujourdhui : parties(Date.parse(e.debut), tz).date === aujourdhui && Date.parse(e.fin) > Date.now());
  const { data: manuels } = await admin.from('hub_evenements').select('titre, debut').eq('user_id', userId).eq('jour', aujourdhui);
  const horaires = [
    ...evs.filter(e => !e.journee).map(e => ({ titre: e.titre, cle: e.debut, heure: heureCourte(e.debut, tz) })),
    ...(manuels ?? []).filter(e => e.debut).map(e => ({ titre: e.titre, cle: versIsoLocal(aujourdhui, e.debut, tz), heure: hm(+e.debut.slice(0, 2), +e.debut.slice(3, 5)) })),
  ].sort((x, y) => (x.cle < y.cle ? -1 : 1));
  const total = horaires.length + evs.filter(e => e.journee).length + (manuels ?? []).filter(e => !e.debut).length;
  if (!total) return 'Rien au planning';
  if (!horaires.length) return `${total} chose${total > 1 ? 's' : ''} au planning`;
  const premier = horaires[0];
  return `${premier.heure} : ${premier.titre}${total > 1 ? ` (+${total - 1})` : ''}`;
}
function versIsoLocal(jour, heure, tz) {
  const [a, m, j] = jour.split('-').map(Number), [h, mi] = heure.split(':').map(Number);
  return new Date(versUtc(a, m, j, h, mi, 0, tz)).toISOString();
}

// Même calcul que l'accueil d'Allure : objectif de la semaine, alternance renfo / cardio
async function phraseSeance(userId, tz) {
  const auj = parties(Date.now(), tz);
  const base = Date.UTC(auj.a, auj.m - 1, auj.j) - (auj.jour - 1) * J;
  const lundi = dateTexte(base);
  const { data: semaine, error } = await admin.from('semaines').select('nb_seances, duree_min').eq('user_id', userId).eq('debut', lundi).maybeSingle();
  if (error || !semaine) return '';
  const { data: seances } = await admin.from('seances').select('type, fait_le').eq('user_id', userId).order('fait_le', { ascending: false }).limit(20);
  const liste = seances ?? [];
  const debutSemaine = versUtc(auj.a, auj.m, auj.j, 0, 0, 0, tz) - (auj.jour - 1) * J;
  const faites = liste.filter(x => Date.parse(x.fait_le) >= debutSemaine).length;
  if (liste.some(x => parties(Date.parse(x.fait_le), tz).date === auj.date)) return 'Séance faite';
  if (faites >= semaine.nb_seances) return 'Objectif de la semaine atteint';
  const prochain = liste[0]?.type === 'renfo' ? 'cardio' : 'renfo';
  return `Séance : ${prochain} ${semaine.duree_min} min`;
}

async function preparerMatin() {
  const { data: rappels, error } = await admin.from('commun_rappels').select('*').eq('appli', 'hub').eq('actif', true);
  if (error) throw error;
  let prepares = 0;
  const erreurs = [];
  for (const r of rappels ?? []) {
    const tz = fuseau(r.fuseau);
    const loc = parties(Date.now(), tz);
    const [hh, mm] = r.heure.slice(0, 5).split(':').map(Number);
    const ecart = hh * 60 + mm - (loc.h * 60 + loc.mi);
    if (!r.jours.includes(loc.jour) || ecart < 0 || ecart > 20) continue;
    try {
      const [{ data: profil }, { data: params }] = await Promise.all([
        admin.from('commun_profil').select('prenom').eq('user_id', r.user_id).maybeSingle(),
        admin.from('hub_parametres').select('valeurs').eq('user_id', r.user_id).maybeSingle(),
      ]);
      const ville = params?.valeurs?.ville?.lat ? params.valeurs.ville : VILLE;
      const morceaux = await Promise.all([
        meteo(ville).then(m => phraseMeteo(m, hh)).catch(() => ''),
        phraseAgenda(r.user_id, tz, loc.date).catch(() => ''),
        phraseSeance(r.user_id, tz).catch(() => ''),
      ]);
      const texte = morceaux.filter(Boolean).join('. ') + '.';
      const titre = profil?.prenom ? `Bonjour ${profil.prenom}` : 'Ta journée';
      if (texte.length > 1) {
        await admin.from('commun_rappels').update({ titre, texte: texte.slice(0, 230) }).eq('user_id', r.user_id).eq('appli', 'hub').eq('rappel', r.rappel);
        prepares++;
      }
    } catch (e) { erreurs.push(String(e.message ?? e)); }
  }
  return { prepares, erreurs };
}

/* ====================== Point d'entrée ====================== */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  const corps = await req.json().catch(() => ({}));
  const secret = req.headers.get('x-cron-secret');

  try {
    if (secret && secret === Deno.env.get('CRON_SECRET')) {
      if (corps.action === 'matin') return json(await preparerMatin());
      return json({ erreur: 'action inconnue' }, 400);
    }

    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
    const { data } = await admin.auth.getUser(jeton);
    if (!data?.user) return json({ erreur: 'Non autorisé' }, 401);

    if (corps.action === 'agenda') return json(await lireAgendas(data.user.id));
    if (corps.action === 'tester') {
      const evs = lireEvenements(await telecharger(String(corps.url ?? '')));
      const prochains = deplier_occurrences(evs, Date.now(), Date.now() + 14 * J).sort((x, y) => x.debut - y.debut);
      return json({ ok: true, total: evs.length, prochain: prochains[0] ? { titre: prochains[0].titre, debut: new Date(prochains[0].debut).toISOString(), journee: prochains[0].journee } : null });
    }
    return json({ erreur: 'action inconnue' }, 400);
  } catch (e) {
    return json({ erreur: String(e.message ?? e) }, 200);
  }
});
