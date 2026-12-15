/* socle/reglages.js : la page Réglages, fournie à toutes les applis.
   Apparence, notifications, export, version, déconnexion. Une appli peut y ajouter son propre bloc :
   config.blocReglages = 'mes-reglages.js', fichier de appli/pages/ qui exporte reglages(el, ctx). */
import { CONFIG, VERSION_SOCLE, echapper, icone } from './base.js';
import { blocPush } from './push.js';
import { exporterJSON, exporterCSV } from './export.js';

export async function afficher(el, ctx) {
  const m = CONFIG.modules;
  el.innerHTML = `
    <div id="rg-appli"></div>
    <div>
      <h2 class="titre-bloc">Apparence</h2>
      <div class="carte">
        <div class="segments" role="group" aria-label="Thème" id="rg-theme">
          <button type="button" data-theme="auto">${icone('sun-moon', 'petite')} Auto</button>
          <button type="button" data-theme="clair">${icone('sun', 'petite')} Clair</button>
          <button type="button" data-theme="sombre">${icone('moon', 'petite')} Sombre</button>
        </div>
      </div>
    </div>
    <div id="rg-push" ${m.push ? '' : 'hidden'}></div>
    <div ${m.export ? '' : 'hidden'}>
      <h2 class="titre-bloc">Mes données</h2>
      <ul class="liste">
        <li><div><strong>Tout exporter</strong><small>Un fichier JSON avec toutes les données de ${echapper(CONFIG.appli.nom)}</small></div>
          <button class="btn secondaire" id="rg-json">${icone('download', 'petite')} JSON</button></li>
        ${(CONFIG.tables ?? []).map(t => `
        <li><div><strong>${echapper(t)}</strong><small>Tableau CSV, s'ouvre dans Excel</small></div>
          <button class="btn discret" data-csv="${echapper(t)}">${icone('download', 'petite')} CSV</button></li>`).join('')}
      </ul>
    </div>
    <div>
      <h2 class="titre-bloc">Compte</h2>
      <ul class="liste">
        <li><label class="champ" style="flex:1"><span>Prénom (commun à toutes mes applis)</span><input type="text" id="rg-prenom" autocomplete="given-name"></label></li>
        <li class="passe-a-la-ligne"><div><strong>${echapper(ctx.utilisateur?.email ?? '')}</strong><small>Connectée</small></div>
          <button class="btn danger" id="rg-deco">${icone('log-out', 'petite')} Se déconnecter</button></li>
      </ul>
    </div>
    <p class="legende centre">${echapper(CONFIG.appli.nom)} ${echapper(CONFIG.appli.version)} · socle ${VERSION_SOCLE} · design system ${window.ds.version}</p>`;

  const $ = s => el.querySelector(s);

  // Thème
  const majTheme = () => el.querySelectorAll('#rg-theme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === window.ds.theme.get()));
  $('#rg-theme').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) { window.ds.theme.set(b.dataset.theme); majTheme(); } });
  majTheme();

  // Export
  const exporter = async (bouton, f) => {
    bouton.disabled = true;
    try { await f(); ctx.usage.action(); } catch (e) { window.ds.toast('Export impossible : ' + (e.message ?? e), { type: 'ko' }); }
    bouton.disabled = false;
  };
  $('#rg-json').addEventListener('click', e => exporter(e.currentTarget, exporterJSON));
  el.querySelectorAll('[data-csv]').forEach(b => b.addEventListener('click', () => exporter(b, () => exporterCSV(b.dataset.csv))));

  // Prénom : profil commun à toutes les applis
  const prenom = $('#rg-prenom');
  ctx.sb.from('commun_profil').select('prenom').maybeSingle().then(({ data }) => { prenom.value = data?.prenom ?? ''; });
  prenom.addEventListener('change', async () => {
    const { error } = await ctx.sb.from('commun_profil').upsert({ prenom: prenom.value.trim(), fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone }, { onConflict: 'user_id' });
    window.ds.toast(error ? 'Erreur : ' + error.message : 'Prénom enregistré', error ? { type: 'ko' } : {});
  });

  // Déconnexion
  $('#rg-deco').addEventListener('click', () => ctx.deconnecter());

  if (m.push) blocPush($('#rg-push'));

  // Bloc propre à l'appli (config.blocReglages), affiché en haut
  if (CONFIG.blocReglages) {
    const mod = await import(new URL('../appli/pages/' + CONFIG.blocReglages, import.meta.url).href);
    await mod.reglages($('#rg-appli'), ctx);
  }
}
