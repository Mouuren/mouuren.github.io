# Hub

Le tableau de bord du matin et la porte d'entrée de toutes mes applis : météo, planning du jour (Pronote et ajouts à la main), séance du jour d'Allure, toutes les applis rangées par catégorie et leurs stats d'usage.
PWA installable sur iPhone et site sur PC, synchronisés par Supabase, hébergés sur GitHub Pages, 0 €. Créée avec modele-appli (socle 1.1.1). Aucune API payante.

Adresse : https://mouuren.github.io/ (la racine du site : le dépôt s'appelle exactement `mouuren.github.io`).

## Pages

- **Aujourd'hui** : « Bonjour Marina » et la date, la météo (matin, midi, soir, phrase utile en cas de pluie, gel, vent fort ou chaleur), le planning du jour avec le prochain cours mis en avant, la séance du jour d'Allure avec la semaine en 7 ronds. Sur PC : un seul écran avec en plus la météo sur 5 jours, le planning de demain, les applis récentes et les stats de la semaine.
- **Applis** : les 4 plus ouvertes cette semaine, puis toutes les applis par catégorie (sections repliables). Une appli s'ouvre dans un nouvel onglet. Sur iPhone elle s'ouvre dans Safari : iOS ne laisse pas une appli de l'écran d'accueil en ouvrir une autre.
- **Stats** : 7 jours, 30 jours ou l'année. Par appli : ouvertures, temps passé, jours utilisés, série, graphique des 30 derniers jours. Total par catégorie.
- **Réglages** : ville de la météo ou « ma position », agendas iCal, ordre et affichage des blocs d'Aujourd'hui, notifications du matin, thème, export.

## D'où viennent les données

- **Météo** : Open-Meteo, gratuit, sans clé, appelé directement par le Hub. La dernière prévision reste affichée hors ligne.
- **Planning** : les liens iCal (Pronote…) sont stockés dans la table `hub_agendas`, jamais dans le code du site. La fonction Supabase `hub` les lit et garde le résultat dans `hub_agenda_cache`. Le Hub rafraîchit toutes les 20 minutes quand il est ouvert. Les événements ajoutés à la main (table `hub_evenements`) marchent hors ligne.
- **Séance du jour** : lue dans les tables d'Allure `semaines` et `seances`, en lecture seule. Même calcul que l'accueil d'Allure.
- **Stats** : table commune `commun_usage`. Le Journal et le Bilan l'alimentent déjà. Allure et Intrigue l'alimentent avec le fichier `usage-hub.js` (étape 7). Les stats commencent ce jour-là, il n'y a pas d'historique avant.
- **Notification du matin** : la tâche `hub-matin` appelle la fonction `hub` 5 minutes avant chaque passage de `commun-push`. Elle prépare le texte (« 6°, éclaircies, pluie vers 17 h. 8 h 30 : Base de données (+2). Séance : cardio 30 min. ») et `commun-push` l'envoie à l'heure choisie.

## Mise en ligne (une seule fois)

Le projet Supabase est celui d'Allure : les clés sont déjà dans `appli/config.js`.

1. **Dépôt** : sur GitHub, modele-appli → Use this template → Create a new repository, nom **exactement** `mouuren.github.io`, public. Remplacer tout son contenu par celui du dossier `mouuren.github.io` du zip, commit, push.
2. **GitHub Pages** : Settings → Pages → Deploy from a branch → `main`, dossier `/ (root)`. Le site s'ouvre à https://mouuren.github.io/. Les autres applis (/Allure/, /Journal/…) ne changent pas.
3. **Tables du Hub** : Supabase → SQL Editor → coller `appli/schema.sql` → Run. Il crée les tables `hub_` et la tâche planifiée `hub-matin`. On peut le relancer sans risque.
4. **Fonction** : Supabase → Edge Functions → Deploy a new function → Via Editor, nom `hub`, coller `appli/supabase/functions/hub/index.ts` → Deploy. Puis dans les réglages de la fonction, désactiver **Verify JWT** (comme pour `push`). Le secret `CRON_SECRET` existe déjà.
5. **iPhone** : ouvrir https://mouuren.github.io/ dans Safari → Partager → Sur l'écran d'accueil. Se connecter avec le compte habituel.
6. **Réglages du Hub** : Agendas → coller le lien iCal de Pronote (« Où trouver le lien » explique comment) → Vérifier et ajouter. Puis Notifications → Activer, et cocher « Ta journée » en semaine et/ou le week-end.
7. **Stats d'Allure et d'Intrigue** : copier `usage-hub.js` et `index.html` du dossier `pour-Allure` dans le dépôt Allure, et ceux de `pour-Intrigue` dans le dépôt Intrigue, en remplaçant. Commit, push (messages dans les fichiers COMMIT). Ces `index.html` sont ceux livrés le 14/12 avec 3 lignes en plus à la fin ; rien d'autre ne change, pas même le cache.

Vérifier que tout est en place : Supabase → Database → Cron Jobs doit montrer `commun-push` (toutes les 15 min) et `hub-matin` (à 10, 25, 40 et 55).

## Ajouter une appli au Hub

Dans `appli/config.js`, liste `applis` : une ligne avec son `id` (celui de son config.js), son nom, sa catégorie, son adresse et son icône. Les catégories sont dans la liste `categories`. Monter `version`, commit, push.

## Livrer une nouvelle version

Monter `version` dans `appli/config.js`, ajouter les nouveautés dans `appli/nouveautes.js`, commit, push.

## Mettre à jour le socle

Remplacer `socle/`, `outils/`, `index.html` et `sw.js` par ceux de modele-appli. Ne jamais toucher à `appli/` (config, clés, pages). Le socle 1.1.1 du Hub ne change que `sw.js` : à la racine du site, le service worker ne touche qu'aux fichiers du Hub, jamais à ceux des autres applis.

## Fichiers propres au Hub (appli/)

```
config.js              identité, Supabase, pages, modules, notifications du matin, liste des applis et catégories, ville
schema.sql             tables hub_ (parametres, agendas, evenements, agenda_cache), RLS, tâche hub-matin
supabase/functions/hub/index.ts   lecture des iCal et texte de la notification du matin
pages/aujourdhui.js    tableau de bord du matin
pages/applis.js        récentes et catégories
pages/stats.js         stats d'usage
pages/reglages-hub.js  bloc en haut de Réglages
pages/meteo.js, agenda.js, allure.js, usage.js, commun.js   données et outils partagés
style.css, theme.css, logo.svg, icones/, polices/, manifest.json, nouveautes.js, LICENCES.md
```
