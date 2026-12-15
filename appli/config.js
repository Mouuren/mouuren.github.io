/* ============================================================
   config.js : LE fichier à modifier pour créer une appli.
   Il est dans appli/, donc une mise à jour du socle ne le touche jamais.
   Après un changement de nom, de couleur ou de logo : ouvrir outils/preparer.html
   pour refaire le manifest et les icônes.
   ============================================================ */
const CONFIG = {

  // ---------- L'appli ----------
  appli: {
    id: 'exemple',              // court, minuscules, sans espace ni accent. Sert de préfixe aux tables (exemple_notes),
                                // au stockage du navigateur et au cache. Ne plus le changer une fois l'appli utilisée.
    nom: 'Exemple',             // nom complet (titre de l'onglet, barre latérale)
    nomCourt: 'Exemple',        // sous l'icône de l'iPhone : 12 caractères maximum
    description: 'Une appli créée avec modele-appli.',
    version: '1.0.0',           // à monter à chaque livraison : renouvelle le cache et affiche le Quoi de neuf
  },

  // ---------- Identité (voir le catalogue du design system) ----------
  identite: {
    dominante: '#2f6bff',       // couleur pour agir : boutons, onglet actif
    texteSurDominante: '#ffffff',
    secondaire: null,           // facultative, ex. pour la progression. null = même que la dominante
    teinte: 2,                  // fonds légèrement teintés par la dominante : 0 (gris neutres) à 6
    policeTitre: null,          // null = Inter. Sinon : { nom: 'Outfit', fichier: 'appli/polices/outfit.woff2', graisse: 800 }
    policeTexte: null,          // null = Inter. Même forme que policeTitre
    arrondi: 'moyen',           // 'net', 'moyen' ou 'doux'
    theme: 'auto',              // thème par défaut : 'auto' (suit le téléphone), 'clair' ou 'sombre'
    onglets: 'icones',          // 'icones' (icône + libellé) ou 'texte' (libellés seuls, style Intrigue)
    fondIcone: '#2f6bff',       // fond de l'icône d'écran d'accueil (l'iPhone n'accepte pas la transparence)
  },

  // ---------- Supabase (projet commun à toutes les applis) ----------
  // L'URL et la clé « publishable » ne sont pas secrètes : la sécurité vient des règles RLS.
  supabase: {
    url: 'https://TON-PROJET.supabase.co',
    cle: 'sb_publishable_A_REMPLACER',
    vapid: 'CLE_PUBLIQUE_VAPID_A_REMPLACER',   // la même que dans Allure (notifications)
  },

  // ---------- Pages ----------
  // Chaque page est un fichier de appli/pages/. 4 pages maximum dans les onglets du téléphone
  // (Réglages est ajouté automatiquement en dernier ; au-delà, un onglet « Plus » regroupe le reste).
  // Icônes : noms Lucide disponibles dans socle/ds/1.0/icones.svg (voir le catalogue).
  pages: [
    { id: 'accueil', titre: 'Accueil', icone: 'house', fichier: 'accueil.js' },
    { id: 'notes', titre: 'Notes', icone: 'notebook-pen', fichier: 'notes.js' },
    // Page accessible sans compte (lien de partage) : elle n'apparaît pas dans les onglets.
    // { id: 'partage', titre: 'Partage', fichier: 'partage.js', public: true },
  ],

  // Bloc à ajouter en haut de la page Réglages (facultatif) : fichier de appli/pages/ qui exporte reglages(el, ctx)
  blocReglages: null,

  // ---------- Modules : true = activé ----------
  modules: {
    horsLigne: true,    // l'appli s'ouvre sans réseau, les changements partent au retour du réseau
    push: false,        // notifications (rappels ci-dessous) : demande la fonction « push » déployée une fois
    quoiDeNeuf: true,   // fenêtre affichée une fois après chaque nouvelle version (textes dans nouveautes.js)
    export: true,       // export JSON / CSV dans Réglages
    stats: true,        // stats d'usage (ouvertures, temps passé, actions) pour le Hub et le Wrapped
  },

  // ---------- Données ----------
  // Tables de l'appli SANS le préfixe : utilisées par l'export et le mode hors ligne.
  tables: ['notes', 'parametres'],
  // Fichiers en plus à garder pour le hors ligne (images, données…), ex. ['appli/img/fond.jpg']
  fichiersHorsLigne: [],

  // ---------- Rappels (si modules.push) ----------
  // Proposés dans Réglages, où chacun peut être activé et son heure changée.
  // jours : 1 = lundi … 7 = dimanche. Les heures sont arrondies au quart d'heure.
  // du / au (facultatifs, AAAA-MM-JJ) : période d'envoi. Une page peut aussi la régler avec ctx.rappels.periode(du, au)
  // et éviter un rappel inutile avec ctx.rappels.fait(id) (socle 1.1).
  rappels: [
    // { id: 'soir', titre: 'Petit point du soir', texte: 'Deux minutes pour noter ta journée ?', heure: '19:00', jours: [1, 2, 3, 4, 5], page: 'notes' },
  ],
};

self.CONFIG = CONFIG;   // lu aussi par le service worker
