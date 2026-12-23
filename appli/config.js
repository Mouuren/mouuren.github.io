/* ============================================================
   config.js : configuration du Hub (tableau de bord du matin et accès à toutes les applis).
   Il est dans appli/, donc une mise à jour du socle ne le touche jamais.
   Après un changement de nom, de couleur ou de logo : ouvrir outils/preparer.html
   pour refaire le manifest et les icônes.
   ============================================================ */
const CONFIG = {

  // ---------- L'appli ----------
  appli: {
    id: 'hub',                  // préfixe des tables (hub_agendas…), du stockage et du cache. Ne plus le changer.
    nom: 'Hub',
    nomCourt: 'Hub',
    description: 'Le tableau de bord du matin et la porte d\'entrée de toutes mes applis.',
    version: '1.0.1',           // à monter à chaque livraison : renouvelle le cache et affiche le Quoi de neuf
  },

  // ---------- Identité : piste Aube, titres Space Grotesk, logo « soleil aube » ----------
  identite: {
    dominante: '#6d4aff',
    texteSurDominante: '#ffffff',
    secondaire: '#ff5fa2',
    teinte: 4,
    policeTitre: { nom: 'Space Grotesk', fichier: 'appli/polices/space-grotesk-700.woff2', graisse: 700 },
    policeTexte: null,          // Inter
    arrondi: 'doux',
    theme: 'auto',
    onglets: 'icones',
    fondIcone: '#7b3fa0',
  },

  // ---------- Supabase (projet commun à toutes les applis, mêmes valeurs qu'Allure) ----------
  supabase: {
    url: 'https://ioqsilclgezhabnxehkv.supabase.co',
    cle: 'sb_publishable_FhOxLNq9Xd1PnvTRbB3qGA_RXOK39Ip',
    vapid: 'BFz4YtOSvcJEEgqOuLftmGStWAFB7Mu3FZrqro4wlCwYLz4oEpjX5rBvvWUjAqdLF01yOEbkBoaFrdXNB20iFVw',
  },

  // ---------- Pages ----------
  pages: [
    { id: 'aujourdhui', titre: 'Aujourd\'hui', icone: 'sun', fichier: 'aujourdhui.js' },
    { id: 'applis', titre: 'Applis', icone: 'layout-grid', fichier: 'applis.js' },
    { id: 'stats', titre: 'Stats', icone: 'chart-column', fichier: 'stats.js' },
  ],

  // En haut de Réglages : ville, agendas, blocs d'Aujourd'hui
  blocReglages: 'reglages-hub.js',

  // ---------- Modules ----------
  modules: {
    horsLigne: true,
    push: true,
    quoiDeNeuf: true,
    export: true,
    stats: false,               // le Hub ne se compte pas lui-même dans les stats
  },

  // ---------- Données ----------
  tables: ['parametres', 'agendas', 'evenements'],
  fichiersHorsLigne: ['appli/pages/commun.js', 'appli/pages/meteo.js', 'appli/pages/agenda.js', 'appli/pages/allure.js', 'appli/pages/usage.js'],

  // ---------- Notification du matin ----------
  // Le texte est préparé par la fonction Supabase « hub » juste avant l'envoi (météo, 1er événement, séance).
  // Ici : seulement l'heure par défaut, les jours, et le texte de secours.
  rappels: [
    { id: 'matin', titre: 'Ta journée', texte: 'En semaine : météo, premier cours et séance du jour.', heure: '07:00', jours: [1, 2, 3, 4, 5], page: 'aujourdhui' },
    { id: 'matin-weekend', titre: 'Ta journée', texte: 'Le week-end : météo, planning et séance du jour.', heure: '09:00', jours: [6, 7], page: 'aujourdhui' },
  ],

  // ---------- Mes applis ----------
  // Ajouter une ligne à chaque nouvelle appli. id = l'id de l'appli (celui de son config.js, ou celui donné à usage.js
  // pour Allure et Intrigue) : c'est lui qui relie l'appli à ses stats. Les icônes sont lues directement sur son site.
  categories: [
    { id: 'perso', nom: 'Vie perso', icone: 'heart' },
    { id: 'loisirs', nom: 'Loisirs', icone: 'popcorn' },
    { id: 'etudes', nom: 'Études et stage', icone: 'graduation-cap' },
    { id: 'tech', nom: 'Tech et projets', icone: 'code' },
  ],
  applis: [
    { id: 'allure', nom: 'Allure', categorie: 'perso', adresse: '/Allure/', icone: '/Allure/icons/icon-192.png', couleur: '#ff5a1f', description: 'Sport' },
    { id: 'bilan', nom: 'Bilan de vie', categorie: 'perso', adresse: '/Bilan/', icone: '/Bilan/appli/icones/icone-192.png', couleur: '#00a676', description: 'Bilan du mois' },
    { id: 'pepite', nom: 'Pépite', categorie: 'perso', adresse: '/Pepite/', icone: '/Pepite/appli/icones/icone-192.png', couleur: '#e0207f', description: 'Achats et bons plans' },
    { id: 'intrigue', nom: 'Intrigue', categorie: 'loisirs', adresse: '/Intrigue/', icone: '/Intrigue/icon.png', couleur: '#ff9e6d', description: 'Séries, films et mangas' },
    { id: 'jeux', nom: 'Jeux', categorie: 'loisirs', adresse: '/Jeux/', icone: '/Jeux/appli/icones/icone-192.png', couleur: '#ffc21a', description: 'Mini-jeux du jour' },
    { id: 'journal', nom: 'Journal de stage', categorie: 'etudes', adresse: '/Journal/', icone: '/Journal/appli/icones/icone-192.png', couleur: '#d91f3f', description: 'Une entrée par jour' },
  ],

  // Ville par défaut de la météo (modifiable dans Réglages)
  ville: { nom: 'Bordeaux', lat: 44.8378, lon: -0.5792 },
};

self.CONFIG = CONFIG;   // lu aussi par le service worker
