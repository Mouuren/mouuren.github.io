/* Page d'exemple : notes. Montre l'ajout, la liste et la suppression avec « Annuler »,
   qui marchent aussi sans réseau (ctx.donnees). */
let ctxCourant, elCourant;

export async function afficher(el, ctx) {
  ctxCourant = ctx; elCourant = el;
  const { echapper, icone } = ctx;
  const notes = ctx.donnees('notes');

  el.innerHTML = `
    <form class="carte formulaire-note" id="nouvelle">
      <label class="champ"><span>Nouvelle note</span><textarea id="texte" required placeholder="Qu'est-ce que tu veux retenir ?"></textarea></label>
      <button class="btn" type="submit">${icone('plus', 'petite')} Ajouter</button>
    </form>
    <ul class="liste" id="liste"></ul>`;

  const liste = el.querySelector('#liste');
  async function dessiner() {
    const lignes = await notes.lister({ ordre: 'cree_le', desc: true });
    liste.hidden = !lignes.length;
    liste.innerHTML = lignes.map(n => `
      <li data-id="${n.id}">
        <div><span class="note-texte">${echapper(n.texte)}</span>
          <small>${new Date(n.cree_le).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>
        <button class="btn discret icone-seule" data-suppr aria-label="Supprimer">${icone('trash-2', 'petite')}</button>
      </li>`).join('');
  }

  el.querySelector('#nouvelle').addEventListener('submit', async e => {
    e.preventDefault();
    const champ = el.querySelector('#texte');
    try {
      const r = await notes.ajouter({ texte: champ.value.trim() });
      champ.value = '';
      ctx.usage.action();
      ctx.toast(r.horsLigne ? 'Note gardée, elle partira au retour du réseau' : 'Note ajoutée');
      dessiner();
    } catch (err) { ctx.toast('Erreur : ' + err.message, { type: 'ko' }); }
  });

  liste.addEventListener('click', async e => {
    if (!e.target.closest('[data-suppr]')) return;
    const id = e.target.closest('[data-id]').dataset.id;
    const note = await notes.lire(id);
    await notes.supprimer(id);
    dessiner();
    ctx.toast('Note supprimée', { annuler: async () => { await notes.ajouter(note); dessiner(); } });
  });

  await dessiner();
}

export function rafraichir() { if (elCourant?.isConnected) afficher(elCourant, ctxCourant); }
