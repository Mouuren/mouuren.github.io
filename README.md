# modele-appli

Modèle pour créer mes applis perso : PWA installable sur iPhone et site sur PC, synchronisés par Supabase, hébergés sur GitHub Pages, 0 €.
HTML, CSS et JS sans framework, design system commun (ds 1.0).

## Ce qu'il y a dedans

```
appli/            ← propre à chaque appli, jamais écrasé par une mise à jour
  config.js         LE fichier à modifier : nom, couleurs, polices, Supabase, pages, modules
  pages/            une page = un fichier (accueil.js et notes.js sont des exemples)
  nouveautes.js     textes du « Quoi de neuf »
  logo.svg          logo (sert aussi à fabriquer les icônes)
  icones/, manifest.json   fabriqués par outils/preparer.html
  style.css         styles de l'appli ; theme.css : finitions facultatives
  schema.sql        tables de l'appli
socle/            ← commun à toutes les applis, remplacé en bloc lors d'une mise à jour
  coquille.js       connexion, navigation, hors ligne, version
  donnees.js        lire et écrire les tables, avec ou sans réseau
  push.js, export.js, usage.js, reglages.js   modules
  ds/1.0/           design system
  sql/commun.sql    tables communes à toutes les applis (une seule fois)
  supabase/functions/push   fonction commune (déployée une seule fois)
outils/           preparer.html (manifest et icônes), generer-cles.html (clés de notification)
index.html, sw.js ← socle aussi
```

## Une seule fois pour toutes les applis

Le projet Supabase est celui d'Allure et d'Intrigue : rien à créer.

1. **SQL commun** : Supabase → SQL Editor → coller `socle/sql/commun.sql`, remplacer en bas `TON-PROJET` par le début de l'URL Supabase, lancer. Le secret du planificateur est repris tout seul dans la tâche d'Allure.
2. **Fonction push** : Supabase → Edge Functions → Deploy a new function → Via Editor. Nom : `push`. Coller `socle/supabase/functions/push/index.ts`. Dans ses réglages, **désactiver « Verify JWT »** (le planificateur l'appelle sans connexion, il est protégé par CRON_SECRET). Les secrets VAPID et CRON_SECRET existent déjà grâce à Allure.
3. **Inscriptions fermées** : Authentication → Sign In / Providers → décocher « Allow new users to sign up ». Normalement déjà fait pour Allure.
4. **Adresses autorisées** (pour « Mot de passe oublié ») : Authentication → URL Configuration → Redirect URLs → ajouter `https://mouuren.github.io/**`.

## Créer une nouvelle appli

1. Sur GitHub, ouvrir modele-appli → **Use this template** → Create a new repository. Lui donner le nom de l'appli. Le dépôt doit être public pour GitHub Pages gratuit.
2. Dans le nouveau dépôt, modifier **appli/config.js** :
   - `appli` : id (court, sans accent, il préfixe les tables), nom, nom court, version ;
   - `identite` : couleurs, polices, arrondi, thème ;
   - `supabase` : URL, clé publique et clé VAPID publique, les mêmes qu'Allure (dans son `js/supabase.js`) ;
   - `pages`, `modules`, `tables`, `rappels`.
3. Remplacer **appli/logo.svg** par le logo de l'appli. Une police à soi va dans `appli/polices/` (format woff2) et se déclare dans `identite`.
4. **Tables** : dans `appli/schema.sql`, remplacer partout `exemple_` par l'id suivi de `_` (ex. `journal_`), adapter les tables, puis le lancer dans le SQL Editor.
5. **Activer GitHub Pages** : Settings → Pages → Deploy from a branch → main, dossier / (root). L'appli sera sur `https://mouuren.github.io/<nom-du-depot>/`.
6. **Icônes** : ouvrir `https://mouuren.github.io/<nom-du-depot>/outils/preparer.html`, tout télécharger, mettre `manifest.json` dans `appli/` et les images dans `appli/icones/`. Commit, push.
7. **Sur l'iPhone** : ouvrir l'adresse dans Safari → Partager → Sur l'écran d'accueil. Les notifications ne marchent que depuis l'appli installée.

## Écrire une page

Un fichier dans `appli/pages/`, déclaré dans `config.pages` :

```js
export async function afficher(el, ctx) {
  const notes = ctx.donnees('notes');                        // table journal_notes, hors ligne compris
  const liste = await notes.lister({ ordre: 'cree_le', desc: true });
  el.innerHTML = `<ul class="liste">${liste.map(n => `<li>${ctx.echapper(n.texte)}</li>`).join('')}</ul>`;
}
export function rafraichir() { … }   // facultatif : appelé au retour au premier plan et après une synchro
```

`ctx` contient : `donnees(table)` (lister, lire, ajouter, modifier, supprimer), `parametres` (lire, ecrire), `usage.action()`, `rappels` (fait, periode : voir socle/push.js), `sb` (client Supabase), `utilisateur`, `entete` (zone à droite du titre), `lien` (paramètres après `#page?`), `aller(id)`, `toast(texte)`, `echapper(texte)`, `icone(nom)`, `config`.
Les composants (boutons, cartes, listes, fenêtres…) sont ceux du design system : voir son catalogue.

## Livrer une nouvelle version

1. Monter `version` dans `appli/config.js` (ex. 1.0.0 → 1.1.0). Le cache se renouvelle tout seul, il n'y a plus de liste de fichiers à tenir.
2. Ajouter les nouveautés de cette version dans `appli/nouveautes.js`.
3. Commit, push. Une appli restée ouverte sur l'iPhone affiche « Nouvelle version disponible » en revenant au premier plan.

## Mettre à jour le socle

Remplacer `socle/`, `outils/`, `index.html` et `sw.js` par ceux de la nouvelle version de modele-appli. Ne jamais toucher à `appli/`, où sont les clés et la config. Voir `socle/VERSION.md`.

Passage de 1.0 à 1.1 (une seule fois pour toutes les applis) : lancer `socle/sql/maj-1.1.sql` dans le SQL Editor, puis redéployer la fonction `push` avec le nouveau `socle/supabase/functions/push/index.ts`.

## Règles du projet (rappel)

- Inscriptions fermées. Les accès publics passent par la clé publique et une fonction SQL qui ne renvoie que ce qui est partagé (exemple commenté dans `appli/schema.sql`), jamais par signInAnonymously.
- Aucun service payant : tout reste dans les offres gratuites de Supabase et GitHub Pages.
- Toutes les applis partagent mouuren.github.io : le stockage, la session et le cache de chaque appli sont préfixés par son id.

## Tester sur l'ordinateur

Un service worker ne marche pas en ouvrant `index.html` par double-clic. Lancer un petit serveur dans le dossier, par exemple `python -m http.server 8000`, puis ouvrir http://localhost:8000.
