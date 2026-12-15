/* reglages-hub.js : bloc du Hub en haut de Réglages.
   Météo (ville ou position), agendas iCal (Pronote…), blocs de la page Aujourd'hui (ordre, affichés ou non). */
import { local } from '../../socle/base.js';
import { ic } from './commun.js';
import { chercherVille, villeDe } from './meteo.js';
import { BLOCS } from './aujourdhui.js';

const COULEURS = ['#6d8cff', '#a07bff', '#ff5fa2', '#ff8a3d', '#ffb547', '#2ec4a6', '#38bdf8', '#94a3b8'];

export async function reglages(el, ctx) {
  const e = ctx.echapper;
  let p = {};
  try { p = await ctx.parametres.lire(); } catch { p = local.lire('params-hub', {}); }
  const enregistrer = async (changements, message) => {
    p = { ...p, ...changements };
    local.ecrire('params-hub', p);
    try { await ctx.parametres.ecrire(p); if (message) ctx.toast(message); } catch (err) { ctx.toast('Erreur : ' + (err.message ?? err), { type: 'ko' }); }
  };

  el.innerHTML = `
    <div>
      <h2 class="titre-bloc">Météo</h2>
      <div class="carte pile">
        <p id="rh-ville" class="rh-ville"></p>
        <label class="choix"><span><strong>Utiliser ma position</strong><small>Le Hub demande la position de l'appareil (une fois par heure au plus).</small></span>
          <input type="checkbox" class="interrupteur" id="rh-gps" ${p.gps ? 'checked' : ''}></label>
        <form id="rh-cherche" class="rangee-champ">
          <label class="champ" style="flex:1"><span>Changer de ville</span><input type="search" id="rh-nom" placeholder="Ex. Bordeaux, Pessac…" autocomplete="off"></label>
          <button class="btn secondaire" type="submit">${ic('search', 'petite')} Chercher</button>
        </form>
        <ul class="liste" id="rh-resultats" hidden></ul>
      </div>
    </div>

    <div>
      <h2 class="titre-bloc">Agendas</h2>
      <ul class="liste" id="rh-agendas"></ul>
      <details class="carte aide">
        <summary>${ic('info', 'petite')} Où trouver le lien de mon agenda ?</summary>
        <p><strong>Pronote déjà dans Calendrier sur l'iPhone</strong> : Réglages → Apps → Calendrier → Comptes → Calendriers avec abonnement → celui de Pronote. Le lien est dans « Serveur ».</p>
        <p><strong>Depuis Pronote</strong> : Emploi du temps → bouton d'export iCal → copier le lien.</p>
        <p><strong>Un calendrier iCloud</strong> : dans Calendrier, touche ⓘ à côté du calendrier → Calendrier public → Partager le lien. Toute personne qui a ce lien peut lire ce calendrier : il reste stocké dans Supabase, jamais dans le code du site.</p>
      </details>
      <form class="carte pile" id="rh-ajout">
        <strong>Ajouter un agenda</strong>
        <label class="champ"><span>Nom</span><input type="text" name="nom" required maxlength="60" placeholder="Ex. Pronote"></label>
        <label class="champ"><span>Lien iCal (https:// ou webcal://)</span><input type="url" name="url" required autocomplete="off" placeholder="webcal://…"></label>
        <div class="champ"><span>Couleur</span><div class="couleurs" role="radiogroup" aria-label="Couleur">${COULEURS.map((c, i) =>
          `<label><input type="radio" name="couleur" value="${c}" ${i === 0 ? 'checked' : ''}><i style="--c:${c}"></i></label>`).join('')}</div></div>
        <p class="message-test" id="rh-test" role="status"></p>
        <div class="rangee-boutons"><button class="btn" type="submit">${ic('plus', 'petite')} Vérifier et ajouter</button></div>
      </form>
    </div>

    <div>
      <h2 class="titre-bloc">Page Aujourd'hui</h2>
      <ul class="liste" id="rh-blocs"></ul>
      <p class="legende">L'ordre compte sur téléphone. Sur PC, le tableau de bord garde sa disposition.</p>
    </div>`;
  const $ = s => el.querySelector(s);

  /* ----- Météo ----- */
  const majVille = () => {
    const v = p.gps ? { nom: 'Ma position' } : villeDe(p);
    $('#rh-ville').innerHTML = `${ic('map-pin', 'petite')} <span>Météo pour <strong>${e(v.nom)}</strong>${p.gps ? '' : v.detail ? ` <small>${e(v.detail)}</small>` : ''}</span>`;
  };
  majVille();
  $('#rh-gps').onchange = async ev => {
    if (ev.target.checked && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(() => {}, () => ctx.toast('Position refusée : la ville choisie reste utilisée.', { type: 'ko' }));
    }
    local.effacer('position');
    await enregistrer({ gps: ev.target.checked }, ev.target.checked ? 'La météo suivra ta position' : 'La météo revient à la ville choisie');
    majVille();
  };
  $('#rh-cherche').onsubmit = async ev => {
    ev.preventDefault();
    const nom = $('#rh-nom').value.trim();
    if (!nom) return;
    const zone = $('#rh-resultats');
    try {
      const villes = await chercherVille(nom);
      zone.hidden = false;
      zone.innerHTML = villes.length ? villes.map((v, i) => `<li><div><strong>${e(v.nom)}</strong><small>${e(v.detail)}</small></div><button class="btn discret" type="button" data-v="${i}">Choisir</button></li>`).join('')
        : '<li><div><small>Aucune ville trouvée.</small></div></li>';
      zone.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
        const v = villes[+b.dataset.v];
        $('#rh-gps').checked = false;
        local.effacer('position');
        await enregistrer({ ville: v, gps: false }, `Météo : ${v.nom}`);
        zone.hidden = true; $('#rh-nom').value = '';
        majVille();
      });
    } catch (err) { ctx.toast('Recherche impossible : ' + (err.message ?? err), { type: 'ko' }); }
  };

  /* ----- Agendas ----- */
  const agendas = ctx.donnees('agendas');
  let liste = [];
  async function dessinerAgendas() {
    try { liste = await agendas.lister({ ordre: 'ordre' }); } catch { liste = []; }
    const z = $('#rh-agendas');
    z.innerHTML = liste.length ? liste.map(a => `
      <li data-id="${e(a.id)}">
        <i class="pastille" style="--c:${e(a.couleur)}"></i>
        <div><strong>${e(a.nom)}</strong><small class="coupe">${e(a.url.replace(/^(webcal|https?):\/\//, '').slice(0, 48))}…</small></div>
        <input type="checkbox" class="interrupteur" data-actif aria-label="Afficher ${e(a.nom)}" ${a.actif ? 'checked' : ''}>
        <button class="btn discret icone-seule" type="button" data-suppr aria-label="Supprimer ${e(a.nom)}">${ic('trash-2', 'petite')}</button>
      </li>`).join('') + `<li><div><small>Le planning se met à jour toutes les 20 minutes quand le Hub est ouvert.</small></div><button class="btn discret" type="button" id="rh-rafraichir">${ic('refresh-cw', 'petite')} Rafraîchir</button></li>`
      : '<li><div><strong>Aucun agenda</strong><small>Ajoute le lien iCal de Pronote ci-dessous.</small></div></li>';
    z.querySelectorAll('[data-actif]').forEach(c => c.onchange = async () => {
      await agendas.modifier(c.closest('li').dataset.id, { actif: c.checked }).catch(err => ctx.toast('Erreur : ' + err.message, { type: 'ko' }));
      local.effacer('agenda');
    });
    z.querySelectorAll('[data-suppr]').forEach(b => b.onclick = async () => {
      const a = liste.find(x => x.id === b.closest('li').dataset.id);
      await agendas.supprimer(a.id);
      local.effacer('agenda');
      dessinerAgendas();
      ctx.toast(`${a.nom} supprimé`, { annuler: async () => { await agendas.ajouter(a); dessinerAgendas(); } });
    });
    $('#rh-rafraichir')?.addEventListener('click', async ev => {
      ev.currentTarget.disabled = true;
      const { data, error } = await ctx.sb.functions.invoke('hub', { body: { action: 'agenda' } });
      ev.currentTarget.disabled = false;
      if (error || data?.erreur) return ctx.toast('Erreur : ' + (error?.message ?? data.erreur), { type: 'ko' });
      local.ecrire('agenda', { evenements: data.evenements, erreurs: data.erreurs, maj_le: data.maj_le });
      ctx.toast(data.erreurs?.length ? `${data.erreurs[0].nom} : ${data.erreurs[0].message}` : `${data.evenements.length} événements sur les prochains jours`, data.erreurs?.length ? { type: 'ko' } : {});
    });
  }
  dessinerAgendas();

  $('#rh-ajout').onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const url = String(f.get('url')).trim();
    const msg = $('#rh-test');
    if (!/^(https?|webcal):\/\//i.test(url)) { msg.textContent = 'Le lien doit commencer par https:// ou webcal://'; return; }
    if (!navigator.onLine) { msg.textContent = 'Il faut une connexion pour vérifier le lien.'; return; }
    const bouton = ev.submitter; bouton.disabled = true;
    msg.textContent = 'Vérification du lien…';
    const { data, error } = await ctx.sb.functions.invoke('hub', { body: { action: 'tester', url } });
    bouton.disabled = false;
    if (error || !data?.ok) { msg.textContent = 'Ce lien ne marche pas : ' + (data?.erreur ?? error?.message ?? 'erreur inconnue'); return; }
    await agendas.ajouter({ nom: String(f.get('nom')).trim(), url, couleur: f.get('couleur'), actif: true, ordre: liste.length });
    local.effacer('agenda');
    msg.textContent = '';
    ev.target.reset();
    const pr = data.prochain;
    ctx.toast(pr ? `Agenda ajouté. Prochain : ${pr.titre}, ${new Date(pr.debut).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', hour: pr.journee ? undefined : '2-digit', minute: pr.journee ? undefined : '2-digit' })}` : `Agenda ajouté (${data.total} événements, aucun dans les 2 semaines)`);
    dessinerAgendas();
  };

  /* ----- Blocs de la page Aujourd'hui ----- */
  function dessinerBlocs() {
    const ordre = [...(p.blocs ?? []).filter(id => BLOCS.some(b => b.id === id)), ...BLOCS.map(b => b.id).filter(id => !(p.blocs ?? []).includes(id))];
    const masques = p.masques ?? [];
    $('#rh-blocs').innerHTML = ordre.map((id, i) => `
      <li data-b="${id}">
        <input type="checkbox" class="interrupteur" data-voir aria-label="Afficher ${e(BLOCS.find(b => b.id === id).nom)}" ${masques.includes(id) ? '' : 'checked'}>
        <div><strong>${e(BLOCS.find(b => b.id === id).nom)}</strong></div>
        <button class="btn discret icone-seule" type="button" data-monter aria-label="Monter" ${i === 0 ? 'disabled' : ''}>${ic('chevron-up', 'petite')}</button>
        <button class="btn discret icone-seule" type="button" data-descendre aria-label="Descendre" ${i === ordre.length - 1 ? 'disabled' : ''}>${ic('chevron-down', 'petite')}</button>
      </li>`).join('');
    $('#rh-blocs').querySelectorAll('li').forEach(li => {
      const id = li.dataset.b, i = ordre.indexOf(id);
      li.querySelector('[data-voir]').onchange = ev => {
        const m = new Set(p.masques ?? []);
        ev.target.checked ? m.delete(id) : m.add(id);
        enregistrer({ masques: [...m] });
      };
      const deplacer = d => { const o = ordre.slice(); [o[i], o[i + d]] = [o[i + d], o[i]]; enregistrer({ blocs: o }); dessinerBlocs(); };
      li.querySelector('[data-monter]').onclick = () => deplacer(-1);
      li.querySelector('[data-descendre]').onclick = () => deplacer(1);
    });
  }
  dessinerBlocs();
}
