/* Page d'exemple : accueil. À remplacer par les pages de l'appli.
   afficher(el, ctx) reçoit la zone de la page et les outils du socle (voir socle/coquille.js). */
let ctxCourant, elCourant;

export async function afficher(el, ctx) {
  ctxCourant = ctx; elCourant = el;
  const { echapper, icone } = ctx;

  // Prénom : dans le profil commun à toutes les applis
  const { data: profil } = await ctx.sb.from('commun_profil').select('prenom').maybeSingle();
  const notes = await ctx.donnees('notes').lister({ ordre: 'cree_le', desc: true });
  const semaine = notes.filter(n => Date.now() - new Date(n.cree_le) < 7 * 86400000).length;

  el.innerHTML = `
    <p class="doux">${profil?.prenom ? 'Bonjour ' + echapper(profil.prenom) + ' !' : 'Bonjour !'}</p>
    <div class="stats">
      <div class="stat"><small>Notes</small><strong>${notes.length}</strong></div>
      <div class="stat"><small>Cette semaine</small><strong>${semaine}</strong></div>
    </div>
    ${notes[0] ? `
    <article class="carte cliquable" id="derniere">
      <header><h3>Dernière note</h3>${icone('chevron-right', 'petite')}</header>
      <p class="note-texte">${echapper(notes[0].texte)}</p>
    </article>` : `
    <div class="etat-vide">${icone('notebook-pen', 'grande')}<strong>Aucune note</strong>
      <p>Écris ta première note pour voir comment fonctionne le modèle.</p>
      <a class="btn" href="#notes">${icone('plus', 'petite')} Écrire une note</a></div>`}`;

  el.querySelector('#derniere')?.addEventListener('click', () => ctx.aller('notes'));
}

// Appelé quand l'appli revient au premier plan ou après une synchro
export function rafraichir() { if (elCourant?.isConnected) afficher(elCourant, ctxCourant); }
