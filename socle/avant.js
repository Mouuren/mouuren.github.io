/* socle/avant.js : lu juste après appli/config.js, AVANT ds.js et les feuilles de style.
   Il pose l'identité de l'appli (couleurs, polices, arrondi, thème) avant le premier affichage : pas de flash. */
(function () {
  'use strict';
  var C = window.CONFIG, html = document.documentElement;
  if (!C) { document.write('<p style="font:16px system-ui;padding:24px">appli/config.js est introuvable ou contient une erreur.</p>'); return; }
  var id = C.appli.id, ident = C.identite || {};

  // ds.js lit ces deux attributs à son chargement
  html.dataset.app = id;
  html.dataset.themeDefaut = ident.theme || 'auto';
  window.DS_ICONES = 'socle/ds/1.0/icones.svg';
  document.title = C.appli.nom;

  var ARRONDIS = {
    net: { rayon: '10px', champ: '8px', bouton: '10px' },
    moyen: { rayon: '16px', champ: '12px', bouton: '999px' },
    doux: { rayon: '22px', champ: '18px', bouton: '999px' }
  };
  var a = ARRONDIS[ident.arrondi] || ARRONDIS.moyen;

  var css = '';
  function police(p) {
    if (!p || !p.nom) return null;
    if (p.fichier) css += '@font-face{font-family:"' + p.nom + '";src:url("' + p.fichier + '") format("woff2");font-weight:100 900;font-display:swap}';
    return '"' + p.nom + '", system-ui, -apple-system, "Segoe UI", sans-serif';
  }
  var titre = police(ident.policeTitre), texte = police(ident.policeTexte);

  var v = [];
  if (ident.dominante) v.push('--accent:' + ident.dominante, '--teinte:' + ident.dominante);
  if (ident.texteSurDominante) v.push('--accent-texte:' + ident.texteSurDominante);
  if (ident.secondaire) v.push('--second:' + ident.secondaire);
  v.push('--teinte-force:' + Math.max(0, Math.min(6, +ident.teinte || 0)) + '%');
  if (texte) v.push('--police-texte:' + texte);
  if (titre) v.push('--police-titre:' + titre);
  else if (texte) v.push('--police-titre:' + texte);
  if (ident.policeTitre && ident.policeTitre.graisse) v.push('--graisse-titre:' + ident.policeTitre.graisse);
  v.push('--rayon:' + a.rayon, '--rayon-champ:' + a.champ, '--rayon-bouton:' + a.bouton);

  // Couche « appli.config » : déclarée APRÈS les couches du socle, donc elle gagne sur tokens.css,
  // et le theme.css de l'appli (hors couche) gagne encore sur elle.
  css = '@layer ds.tokens, ds.base, ds.composants, appli.config;' + css +
        '@layer appli.config{:root{' + v.join(';') + '}}';
  var style = document.createElement('style');
  style.id = 'identite';
  style.textContent = css;
  document.head.appendChild(style);

  // Couleur de la barre du navigateur et de l'iPhone
  var meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = ident.theme === 'sombre' ? '#0b0d12' : '#f4f5f7';
  document.head.appendChild(meta);
  var titreApple = document.querySelector('meta[name="apple-mobile-web-app-title"]');
  if (titreApple) titreApple.content = C.appli.nomCourt || C.appli.nom;
})();
