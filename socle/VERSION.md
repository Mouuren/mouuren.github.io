# Socle de modele-appli

Version 1.1.1 (15/12/2026) : appli à la racine du site.
- sw.js : une appli servie à https://mouuren.github.io/ (dépôt « mouuren.github.io », comme le Hub) ne met en cache
  et n'intercepte que ses propres fichiers, jamais ceux des autres applis du site. Aucun changement pour les autres applis.
- Rien à faire dans Supabase.

Version 1.1.0 (14/12/2026) : rappels plus malins.
- Un rappel peut être limité à une période (ctx.rappels.periode(du, au)) et sauté quand c'est déjà fait (ctx.rappels.fait(id)).
- SQL : 3 colonnes en plus dans commun_rappels (du, au, fait_le). Pour une base déjà en 1.0 : lancer socle/sql/maj-1.1.sql.
- Fonction push 1.1.0 à redéployer (même nom, mêmes secrets, « Verify JWT » toujours désactivé).
- Une appli en 1.0 marche telle quelle avec le socle 1.1 : rien à changer dans appli/.

Version 1.0.0 (14/12/2026) : première version.
- Coquille : connexion sans inscription, mot de passe oublié, onglets en bas (4 + « Plus ») et barre latérale sur PC, grand titre qui se réduit, pages publiques sans compte.
- Hors ligne : cache renouvelé par la version de config.js, copie locale des tables, file d'attente des changements, bandeau d'état, alerte de nouvelle version.
- Modules : notifications push et rappels (fonction push commune), Quoi de neuf, export JSON/CSV, stats d'usage.
- SQL : commun.sql (tables commun_, RLS, planificateur 15 min).
- Design system ds 1.0.

Mettre à jour le socle d'une appli : remplacer socle/, outils/, index.html et sw.js par ceux de la nouvelle version.
Ne jamais toucher à appli/ (config.js, clés, pages).
