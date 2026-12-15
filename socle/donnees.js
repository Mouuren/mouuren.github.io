/* socle/donnees.js : lire et écrire les tables de l'appli, avec ou sans réseau.

   Supabase fait foi. Chaque lecture réussie est gardée en copie locale : sans réseau, l'appli affiche
   cette copie. Une écriture sans réseau est appliquée tout de suite à la copie et mise en file d'attente ;
   elle part dès que le réseau revient (ou à la prochaine ouverture).

   Utilisation dans une page :
     const notes = ctx.donnees('notes');                  // table exemple_notes
     const liste = await notes.lister({ ordre: 'cree_le', desc: true });
     await notes.ajouter({ texte: 'Bonjour' });           // id créé ici (uuid), donc sans risque de doublon
     await notes.modifier(id, { texte: 'Salut' });
     await notes.supprimer(id);
     const p = await ctx.parametres.lire();  await ctx.parametres.ecrire({ ...p, objectif: 3 });

   Les tables doivent avoir une colonne id uuid (sauf parametres) et user_id avec « default auth.uid() »
   (voir appli/schema.sql). */
import { sb, table, local, erreurReseau, CONFIG } from './base.js';

const horsLigneActif = CONFIG.modules.horsLigne !== false;
const lireFile = () => local.lire('file', []);
const ecrireFile = f => { local.ecrire('file', f); signaler(); };
export const enAttente = () => lireFile().length;

function signaler() { window.dispatchEvent(new CustomEvent('donnees:etat', { detail: { attente: enAttente() } })); }

const cleCache = nom => 'cache:' + nom;
const lireCache = nom => local.lire(cleCache(nom), []);
const ecrireCache = (nom, lignes) => { if (horsLigneActif) local.ecrire(cleCache(nom), lignes); };

// Applique une opération à une liste de lignes (copie locale ou résultat du serveur)
function appliquer(lignes, op, cle) {
  if (op.type === 'supprimer') return lignes.filter(l => l[cle] !== op.id);
  const i = lignes.findIndex(l => l[cle] === op.ligne[cle]);
  if (i < 0) return op.type === 'modifier' ? lignes : [op.ligne, ...lignes];
  const copie = lignes.slice();
  copie[i] = { ...copie[i], ...op.ligne };
  return copie;
}

async function envoyer(op) {
  const q = sb.from(table(op.table));
  const { error } = op.type === 'supprimer' ? await q.delete().eq(op.cle, op.id)
    : op.type === 'modifier' ? await q.update(op.ligne).eq(op.cle, op.ligne[op.cle])
    : await q.upsert(op.ligne, { onConflict: op.cle });
  return error;
}

async function ecrire(op) {
  const file = lireFile();
  // Si des opérations attendent déjà, on garde l'ordre : celle-ci passe derrière.
  if (navigator.onLine && !file.length) {
    const err = await envoyer(op);
    if (!err) { ecrireCache(op.table, appliquer(lireCache(op.table), op, op.cle)); return { ok: true }; }
    if (!erreurReseau(err) || !horsLigneActif) throw err;
  } else if (!horsLigneActif) {
    throw new Error('Pas de connexion');
  }
  ecrireFile([...file, op]);
  ecrireCache(op.table, appliquer(lireCache(op.table), op, op.cle));
  return { ok: true, horsLigne: true };
}

/** Accès à une table de l'appli (nom sans préfixe) */
export function donnees(nom, { cle = 'id' } = {}) {
  return {
    /** Toutes les lignes. options : { ordre: 'colonne', desc: true, limite: 500 } */
    async lister({ ordre, desc = false, limite } = {}) {
      const trier = lignes => ordre ? lignes.slice().sort((a, b) => (a[ordre] > b[ordre] ? 1 : a[ordre] < b[ordre] ? -1 : 0) * (desc ? -1 : 1)) : lignes;
      if (navigator.onLine) {
        let q = sb.from(table(nom)).select('*');
        if (ordre) q = q.order(ordre, { ascending: !desc });
        if (limite) q = q.limit(limite);
        const { data, error } = await q;
        if (!error) {
          // Ce qui attend encore d'être envoyé reste visible
          const lignes = lireFile().filter(o => o.table === nom).reduce((l, o) => appliquer(l, o, o.cle), data);
          if (!limite) ecrireCache(nom, lignes);
          return trier(lignes);
        }
        if (!erreurReseau(error)) throw error;
      }
      const copie = trier(lireCache(nom));
      return limite ? copie.slice(0, limite) : copie;
    },
    async lire(id) {
      if (navigator.onLine) {
        const { data, error } = await sb.from(table(nom)).select('*').eq(cle, id).maybeSingle();
        if (!error) return data;
        if (!erreurReseau(error)) throw error;
      }
      return lireCache(nom).find(l => l[cle] === id) ?? null;
    },
    ajouter(ligne) {
      const maintenant = new Date().toISOString();
      const l = { [cle]: ligne[cle] ?? crypto.randomUUID(), cree_le: maintenant, maj_le: maintenant, ...ligne };
      return ecrire({ table: nom, cle, type: 'enregistrer', ligne: l }).then(r => ({ ...r, ligne: l }));
    },
    modifier(id, changements) {
      return ecrire({ table: nom, cle, type: 'modifier', ligne: { ...changements, [cle]: id, maj_le: new Date().toISOString() } });
    },
    supprimer(id) {
      return ecrire({ table: nom, cle, type: 'supprimer', id });
    },
  };
}

/** Paramètres de l'appli : une seule ligne par personne, un objet libre (table <id>_parametres) */
export const parametres = {
  async lire() {
    if (navigator.onLine) {
      const { data, error } = await sb.from(table('parametres')).select('valeurs').maybeSingle();
      if (!error) { local.ecrire('cache:parametres-objet', data?.valeurs ?? {}); return data?.valeurs ?? {}; }
      if (!erreurReseau(error)) throw error;
    }
    return local.lire('cache:parametres-objet', {});
  },
  async ecrire(valeurs) {
    local.ecrire('cache:parametres-objet', valeurs);
    const { data: { session } } = await sb.auth.getSession();
    return ecrire({ table: 'parametres', cle: 'user_id', type: 'enregistrer', ligne: { user_id: session?.user?.id, valeurs, maj_le: new Date().toISOString() } });
  },
};

/** Envoie la file d'attente. Appelé au démarrage, au retour du réseau et quand l'appli revient au premier plan. */
let enCours = false;
export async function synchroniser() {
  if (enCours || !navigator.onLine) return 0;
  let file = lireFile();
  if (!file.length) return 0;
  enCours = true;
  let envoyes = 0;
  try {
    while (file.length) {
      const err = await envoyer(file[0]);
      if (err && erreurReseau(err)) break;
      if (err) { console.warn('Envoi refusé par Supabase, élément retiré de la file', err.message, file[0]); window.ds?.toast('Un changement a été refusé : ' + err.message, { type: 'ko' }); }
      else envoyes++;
      file = file.slice(1);
      ecrireFile(file);
    }
  } finally { enCours = false; }
  if (envoyes) window.dispatchEvent(new CustomEvent('donnees:synchro', { detail: { envoyes } }));
  return envoyes;
}

/** À la déconnexion : on oublie la copie locale et la file */
export function oublier() {
  for (const t of CONFIG.tables ?? []) local.effacer(cleCache(t));
  local.effacer('cache:parametres-objet');
  local.effacer('file');
}

window.addEventListener('online', () => { signaler(); synchroniser(); });
window.addEventListener('offline', signaler);
