/* Page « Aujourd'hui » : le tableau de bord du matin.
   Téléphone : météo, planning, séance du jour, 5 news (ordre et blocs choisis dans Réglages).
   PC : un seul écran, météo sur 5 jours et séance en haut, planning d'aujourd'hui et de demain,
   les 5 news de Veille en dessous, et une colonne avec les applis récentes et les stats de la semaine. */
import { local } from '../../socle/base.js';
import { ic, maj, dateLongue, heure, jourLocal, plusJours, duree, pluriel, JOURS_COURTS, versDate, ligneAppli, appli } from './commun.js';
import { chargerMeteo, villeDe, moments, prochainsJours, phraseUtile, decrire } from './meteo.js';
import { chargerAgenda, chargerManuels, evenementsDu, prochain, bientot } from './agenda.js';
import { chargerAllure, seanceDuJour } from './allure.js';
import { chargerUsage, recentes, totaux } from './usage.js';

export const BLOCS = [
  { id: 'meteo', nom: 'Météo' },
  { id: 'planning', nom: 'Planning' },
  { id: 'seance', nom: 'Séance du jour' },
  { id: 'actus', nom: '5 news du matin' },
];

let ctxC, elC, minuterie, params = {}, agenda = null, manuels = [];

export async function afficher(el, ctx) {
  ctxC = ctx; elC = el;
  params = local.lire('params-hub', {});
  enTete();

  const ordre = ordreBlocs(params);
  el.innerHTML = `
    <div class="tdb">
      <section class="bloc-meteo heros degrade" style="--ordre:${ordre.indexOf('meteo')}" ${masque('meteo')}><div class="squelette" style="height:220px;opacity:.25"></div></section>
      <section class="bloc-seance" style="--ordre:${ordre.indexOf('seance')}" ${masque('seance')}><div class="carte"><div class="squelette" style="height:150px"></div></div></section>
      <section class="bloc-cote solo-pc-bloc">
        <div class="carte" id="tdb-recentes"><div class="c-tete">${ic('layout-grid')} Récentes<a class="lien" href="#applis">Toutes</a></div><div class="squelette" style="height:180px"></div></div>
        <div class="carte" id="tdb-semaine"></div>
      </section>
      <section class="bloc-planning" style="--ordre:${ordre.indexOf('planning')}" ${masque('planning')}>
        <div class="carte" id="tdb-aujourdhui"><div class="c-tete">${ic('calendar-days')} Aujourd'hui</div><div class="squelette" style="height:140px"></div></div>
        <div class="carte solo-pc-bloc" id="tdb-demain"><div class="c-tete">${ic('calendar')} Demain</div><div class="squelette" style="height:140px"></div></div>
      </section>
      <section class="bloc-actus" style="--ordre:${ordre.indexOf('actus')}" hidden></section>
    </div>
    <dialog class="fenetre" id="dlg-ev" aria-labelledby="dlg-ev-titre"></dialog>`;

  el.querySelector('.tdb').addEventListener('click', clic);

  // Paramètres à jour (Supabase), puis chaque bloc se remplit dès que ses données arrivent
  try { params = await ctx.parametres.lire(); local.ecrire('params-hub', params); } catch { /* copie locale */ }
  appliquerOrdre();
  await Promise.allSettled([blocMeteo(), blocPlanning(), blocSeance(), blocCote(), blocActus()]);

  clearInterval(minuterie);
  minuterie = setInterval(() => { enTete(); dessinerPlanning(); }, 60000);
}

export function quitter() { clearInterval(minuterie); }

export async function rafraichir() {
  enTete();
  await Promise.allSettled([blocMeteo(), blocPlanning(), blocSeance(), blocCote(), blocActus()]);
}

/* ---------- En-tête : salutation selon l'heure, date ---------- */
function enTete() {
  const h = new Date().getHours();
  const salut = h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  const prenom = local.lire('prenom', '');
  const titre = elC.parentElement.querySelector('.titre-page h1');
  if (titre) titre.innerHTML = `<small class="sur-titre">${maj(dateLongue())}</small>${salut}${prenom ? ' ' + ctxC.echapper(prenom) : ''}.`;
  if (!local.lire('prenom-lu', false) && navigator.onLine) {
    local.ecrire('prenom-lu', true);
    ctxC.sb.from('commun_profil').select('prenom').maybeSingle().then(({ data }) => {
      if (data?.prenom) { local.ecrire('prenom', data.prenom); enTete(); }
      else local.ecrire('prenom-lu', false);
    });
  }
}

const ordreBlocs = p => [...(p.blocs ?? []).filter(id => BLOCS.some(b => b.id === id)), ...BLOCS.map(b => b.id).filter(id => !(p.blocs ?? []).includes(id))];
const masque = id => (params.masques ?? []).includes(id) ? 'hidden' : '';
function appliquerOrdre() {
  const ordre = ordreBlocs(params);
  for (const b of BLOCS) {
    const s = elC.querySelector('.bloc-' + b.id);
    if (!s) continue;
    s.style.setProperty('--ordre', ordre.indexOf(b.id));
    // Le bloc des news reste caché tant qu'il n'a rien à montrer
    s.hidden = (params.masques ?? []).includes(b.id) || (b.id === 'actus' && !s.children.length);
  }
}

/* ---------- Météo ---------- */
async function positionGps() {
  const copie = local.lire('position', null);
  if (copie && Date.now() - copie.t < 3600000) return copie;
  return new Promise(ok => {
    if (!navigator.geolocation) return ok(copie);
    navigator.geolocation.getCurrentPosition(
      p => { const v = { nom: 'Ma position', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), t: Date.now() }; local.ecrire('position', v); ok(v); },
      () => ok(copie), { maximumAge: 3600000, timeout: 8000 });
  });
}

async function blocMeteo() {
  const zone = elC.querySelector('.bloc-meteo');
  if (!zone || zone.hidden) return;
  let ville = villeDe(params);
  if (params.gps) {
    const p = await positionGps();
    if (p) {
      ville = p;
      // la notification du matin utilise la dernière position connue
      if (params.ville?.lat !== p.lat || params.ville?.lon !== p.lon) { params = { ...params, ville: { nom: 'Ma position', lat: p.lat, lon: p.lon } }; ctxC.parametres.ecrire(params).catch(() => {}); }
    }
  }
  let m;
  try { m = await chargerMeteo(ville); } catch (e) {
    zone.innerHTML = `<div class="m-haut">${ic('map-pin', 'petite')} ${ctxC.echapper(ville.nom)}</div><p class="m-erreur">Météo indisponible pour l'instant.</p>`;
    return;
  }
  const d = m.donnees, c = d.current;
  const desc = decrire(c.weather_code, c.is_day !== 0);
  const p = phraseUtile(d);
  const majA = new Date(m.t);
  zone.innerHTML = `
    <div class="m-haut">${ic('map-pin', 'petite')} ${ctxC.echapper(ville.nom)} · ${m.horsLigne ? 'hors ligne, ' : ''}mis à jour ${heure(majA).replace(':', ' h ')}</div>
    <div class="m-corps">
      <div><div class="m-temp">${Math.round(c.temperature_2m)}°</div>
        <div class="m-sous">Ressenti ${Math.round(c.apparent_temperature)}° · min ${Math.round(d.daily.temperature_2m_min[0])}° max ${Math.round(d.daily.temperature_2m_max[0])}°</div></div>
      <div class="m-ciel">${ic(desc.icone)}<span>${desc.texte}</span></div>
    </div>
    <div class="moments">${moments(d).map(x => `
      <div class="moment"><span>${x.nom}</span>${ic(x.icone)}<b>${x.temp}°</b><small>${x.pluie} %</small></div>`).join('')}</div>
    <div class="jours5 solo-pc-bloc">${prochainsJours(d).map(j => `
      <div><span>${JOURS_COURTS[versDate(j.date).getDay()]}</span>${ic(j.icone)}<b>${j.max}°</b> <small>${j.min}°</small></div>`).join('')}</div>
    ${p ? `<div class="phrase">${ic(p.icone, 'petite')} ${p.texte}</div>` : ''}`;
}

/* ---------- Planning ---------- */
async function blocPlanning() {
  const zone = elC.querySelector('.bloc-planning');
  if (!zone || zone.hidden) return;
  [agenda, manuels] = await Promise.all([
    chargerAgenda(ctxC).catch(e => ({ evenements: [], erreurs: [], avertissement: e.message })),
    chargerManuels(ctxC).catch(() => []),
  ]);
  dessinerPlanning();
}

function dessinerPlanning() {
  if (!agenda) return;
  const e = ctxC.echapper;
  const auj = jourLocal(), demain = plusJours(auj, 1);
  const maintenant = new Date();
  const ligne = (ev, liste, avecProchain) => {
    const p = avecProchain && prochain(liste, maintenant) === ev;
    const passe = !ev.journee && (ev.fin ?? ev.debut) <= maintenant && avecProchain;
    const quand = p ? bientot(ev, maintenant) : '';
    return `
      <li class="ev ${p ? 'prochain' : ''} ${passe ? 'passe' : ''} ${ev.manuel ? 'manuel' : ''}" style="--c:${e(ev.couleur ?? 'var(--accent)')}" ${ev.manuel ? `data-ev="${e(ev.id)}" tabindex="0" role="button"` : ''}>
        <span class="ev-h">${ev.journee ? '<small>Journée</small>' : `${heure(ev.debut)}${ev.fin && ev.fin - ev.debut > 0 ? `<small>${heure(ev.fin)}</small>` : ''}`}</span>
        <span class="ev-barre"></span>
        <span class="ev-n">${e(ev.titre)}${quand ? `<em>${quand}</em>` : ''}<small>${e([ev.source, ev.lieu].filter(Boolean).join(' · '))}</small></span>
      </li>`;
  };
  const carte = (id, titre, icone, jour, avecProchain) => {
    const liste = evenementsDu(jour, agenda, manuels);
    const z = elC.querySelector('#' + id);
    if (!z) return;
    z.innerHTML = `
      <div class="c-tete">${ic(icone)} ${titre}<button class="lien" type="button" data-ajouter="${jour}">${ic('plus', 'petite')} Ajouter</button></div>
      ${liste.length ? `<ul class="evs">${liste.map(ev => ligne(ev, liste, avecProchain)).join('')}</ul>`
        : `<p class="vide-court">${avecProchain ? 'Rien de prévu aujourd\'hui.' : 'Rien de prévu demain.'}</p>`}
      ${avecProchain ? avertissements() : ''}`;
  };
  carte('tdb-aujourdhui', 'Aujourd\'hui', 'calendar-days', auj, true);
  carte('tdb-demain', 'Demain', 'calendar', demain, false);
}

function avertissements() {
  const e = ctxC.echapper;
  const lignes = [...(agenda.erreurs ?? []).map(x => `${x.nom} : ${x.message}`), ...(agenda.avertissement ? [agenda.avertissement] : [])];
  if (agenda.horsLigne) lignes.push('Hors ligne : planning de la dernière mise à jour.');
  return lignes.length ? `<p class="avert">${ic('triangle-alert', 'petite')} ${lignes.map(e).join('<br>')}</p>` : '';
}

/* ---------- Ajout et modification d'un événement manuel ---------- */
function clic(ev) {
  const ajouter = ev.target.closest('[data-ajouter]');
  if (ajouter) return fenetreEvenement({ jour: ajouter.dataset.ajouter });
  const ligne = ev.target.closest('[data-ev]');
  if (ligne) return fenetreEvenement(manuels.find(m => m.id === ligne.dataset.ev));
}
// Clavier : Entrée sur un événement ajouté à la main l'ouvre (écouteur posé une seule fois)
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches?.('.ev[data-ev]')) e.target.click();
});

function fenetreEvenement(ev = {}) {
  const e = ctxC.echapper;
  const d = elC.querySelector('#dlg-ev');
  const existe = !!ev.id;
  d.innerHTML = `
    <header><h3 id="dlg-ev-titre">${existe ? 'Modifier' : 'Ajouter au planning'}</h3><button class="btn discret icone-seule" data-fermer aria-label="Fermer">${ic('x')}</button></header>
    <form id="f-ev" class="pile">
      <label class="champ"><span>Quoi</span><input type="text" name="titre" required maxlength="200" value="${e(ev.titre ?? '')}" placeholder="Ex. Rendre le rapport"></label>
      <label class="champ"><span>Jour</span><input name="jour" type="date" required value="${e(ev.jour ?? jourLocal())}"></label>
      <div class="deux">
        <label class="champ"><span>Début</span><input name="debut" type="time" value="${e(ev.debut?.slice(0, 5) ?? '')}"></label>
        <label class="champ"><span>Fin</span><input name="fin" type="time" value="${e(ev.fin?.slice(0, 5) ?? '')}"></label>
      </div>
      <small class="doux">Sans heure de début : affiché « Journée ».</small>
      <label class="champ"><span>Où (facultatif)</span><input type="text" name="lieu" maxlength="200" value="${e(ev.lieu ?? '')}"></label>
      <div class="rangee-boutons">
        <button class="btn" type="submit">${ic('check', 'petite')} Enregistrer</button>
        ${existe ? `<button class="btn danger" type="button" id="ev-suppr">${ic('trash-2', 'petite')} Supprimer</button>` : ''}
      </div>
    </form>`;
  window.ds.fenetre.ouvrir(d);
  const table = ctxC.donnees('evenements');
  d.querySelector('#f-ev').onsubmit = async f => {
    f.preventDefault();
    const v = Object.fromEntries(new FormData(f.target));
    const ligne = { titre: v.titre.trim(), jour: v.jour, debut: v.debut || null, fin: v.debut && v.fin ? v.fin : null, lieu: v.lieu.trim() || null };
    try {
      if (existe) await table.modifier(ev.id, ligne); else await table.ajouter(ligne);
      window.ds.fenetre.fermer(d);
      ctxC.toast(existe ? 'Modifié' : 'Ajouté au planning');
      manuels = await chargerManuels(ctxC);
      dessinerPlanning();
    } catch (err) { ctxC.toast('Erreur : ' + (err.message ?? err), { type: 'ko' }); }
  };
  d.querySelector('#ev-suppr')?.addEventListener('click', async () => {
    try {
      await table.supprimer(ev.id);
      window.ds.fenetre.fermer(d);
      manuels = manuels.filter(m => m.id !== ev.id);
      dessinerPlanning();
      ctxC.toast('Supprimé', {
        annuler: async () => { await table.ajouter({ ...ev }); manuels = await chargerManuels(ctxC); dessinerPlanning(); },
      });
    } catch (err) { ctxC.toast('Erreur : ' + (err.message ?? err), { type: 'ko' }); }
  });
}

/* ---------- Séance du jour (Allure) ---------- */
async function blocSeance() {
  const zone = elC.querySelector('.bloc-seance');
  if (!zone || zone.hidden) return;
  const a = appli('allure');
  const brut = await chargerAllure(ctxC).catch(() => null);
  const s = seanceDuJour(brut);
  if (!a || !s) {
    zone.innerHTML = `<div class="carte"><div class="c-tete">${ic('dumbbell')} Séance du jour</div>
      <p class="vide-court">${brut?.erreur ? 'Impossible de lire Allure : ' + ctxC.echapper(brut.erreur) : 'Les séances d\'Allure ne sont pas encore disponibles.'}</p></div>`;
    return;
  }
  const lienAllure = `<a class="btn bloc" href="${ctxC.echapper(a.adresse)}" target="_blank" rel="noopener">${ic('external-link', 'petite')} Ouvrir Allure</a>`;
  let titre, sous;
  if (s.faiteAujourdhui) {
    titre = `Séance faite${s.faiteAujourdhui.minutes ? ` : ${s.faiteAujourdhui.type.toLowerCase()}, ${s.faiteAujourdhui.minutes} min` : ''}`;
    sous = 'Quelques minutes d\'étirements ce soir aideront à récupérer.';
  } else if (!s.semaine) {
    titre = 'Pas encore d\'objectif';
    sous = 'Choisis ton objectif de la semaine dans Allure.';
  } else if (s.objectifAtteint) {
    titre = 'Objectif atteint';
    sous = `Séance bonus ? ${s.titre}, ${s.duree} min.`;
  } else {
    titre = `${s.titre}, ${s.duree} min`;
    sous = '';
  }
  const compte = s.prevues ? `${pluriel(s.faites, 'séance faite', 'séances faites')} sur ${s.prevues} cette semaine` : `${pluriel(s.faites, 'séance', 'séances')} cette semaine`;
  zone.innerHTML = `
    <div class="carte">
      <div class="c-tete">${ic('dumbbell')} Séance du jour${s.serie ? `<span class="serie">${ic('flame', 'petite')} ${s.serie} j</span>` : ''}</div>
      <h3 class="s-titre">${titre}</h3>
      <p class="s-sous">${compte}${sous ? `<br>${sous}` : ''}</p>
      <div class="bande" aria-label="Séances de la semaine">${s.bande.map((j, i) => `
        <div><span>${'LMMJVSD'[i]}</span><i class="rond ${j.fait ? 'fait' : j.aujourdhui ? 'ici' : ''}">${j.fait ? ic('check', 'petite') : ''}</i><small>${j.type}</small></div>`).join('')}</div>
      ${lienAllure}
    </div>`;
}

/* ---------- 5 news du matin (Veille, en lecture seule) ---------- */
async function lireActus() {
  // Rien tant que Veille n'est pas en ligne
  if (!(await fetch('/Veille/appli/config.js', { cache: 'no-store' })).ok) return [];
  const sources = await ctxC.sb.from('veille_sources').select('id,nom,favori');
  if (sources.error) throw sources.error;
  const favoris = sources.data.filter(s => s.favori).map(s => s.id);
  const nonLus = () => ctxC.sb.from('veille_articles').select('id,titre,lien,publie_le,groupe,source_id').eq('lu', false).order('publie_le', { ascending: false });
  const [prefere, tous] = await Promise.all([favoris.length ? nonLus().in('source_id', favoris).limit(30) : { data: [] }, nonLus().limit(60)]);
  if (tous.error) throw tous.error;
  // Favorites d'abord, puis les autres ; un article par sujet, 2 par source au maximum
  const groupes = new Set(), parSource = {}, choix = [];
  for (const a of [...(prefere.data ?? []), ...tous.data]) {
    if (groupes.has(a.groupe) || (parSource[a.source_id] ?? 0) >= 2) continue;
    groupes.add(a.groupe);
    parSource[a.source_id] = (parSource[a.source_id] ?? 0) + 1;
    choix.push({ titre: a.titre, lien: a.lien, publie_le: a.publie_le, source: sources.data.find(s => s.id === a.source_id)?.nom ?? '' });
    if (choix.length === 5) break;
  }
  return choix;
}

async function blocActus() {
  const zone = elC.querySelector('.bloc-actus');
  if (!zone || (params.masques ?? []).includes('actus')) return;
  let liste;
  try {
    liste = await lireActus();
    local.ecrire('actus', liste);
  } catch {
    liste = local.lire('actus', []);   // hors ligne : la dernière liste connue
  }
  const e = ctxC.echapper;
  const quand = iso => {
    const d = new Date(iso);
    return jourLocal(d) === jourLocal() ? heure(d) : `${JOURS_COURTS[d.getDay()]} ${heure(d)}`;
  };
  zone.innerHTML = liste.length ? `
    <div class="carte">
      <div class="c-tete">${ic('newspaper')} 5 news du matin<a class="lien" href="/Veille/" target="_blank" rel="noopener">Tout voir</a></div>
      <ul class="actus">${liste.map(a => `
        <li><a href="${/^https?:/i.test(a.lien) ? e(a.lien) : '#'}" target="_blank" rel="noopener"><strong>${e(a.titre)}</strong><small>${e(a.source)} · ${quand(a.publie_le)}</small></a></li>`).join('')}</ul>
    </div>` : '';
  zone.hidden = !liste.length || (params.masques ?? []).includes('actus');
}

/* ---------- Colonne de droite sur PC : applis récentes et semaine ---------- */
async function blocCote() {
  const zr = elC.querySelector('#tdb-recentes'), zs = elC.querySelector('#tdb-semaine');
  if (!zr || getComputedStyle(elC.querySelector('.bloc-cote')).display === 'none') return;
  const u = await chargerUsage(ctxC).catch(() => ({ lignes: [] }));
  zr.innerHTML = `<div class="c-tete">${ic('layout-grid')} Récentes<a class="lien" href="#applis">Toutes</a></div>
    <div class="lignes-applis">${recentes(u.lignes, 4).map(({ a, st }) => ligneAppli(a, st)).join('')}</div>`;
  const t = totaux(u.lignes, 7);
  zs.innerHTML = `<div class="c-tete">${ic('chart-column')} Cette semaine<a class="lien" href="#stats">Stats</a></div>
    <div class="mini-stats">
      <div><strong>${t.ouvertures}</strong><small>ouvertures</small></div>
      <div><strong>${duree(t.secondes)}</strong><small>dans tes applis</small></div>
    </div>`;
}
