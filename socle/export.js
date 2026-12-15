/* socle/export.js : export des données de l'appli (module « export »).
   JSON : toutes les tables de config.tables dans un seul fichier. CSV : une table par fichier (ouvrable dans Excel). */
import { sb, ID, CONFIG, table, jourLocal } from './base.js';

async function toutLire(nom) {
  const lignes = [];
  for (let de = 0; ; de += 1000) {                 // Supabase renvoie 1000 lignes maximum par requête
    const { data, error } = await sb.from(table(nom)).select('*').range(de, de + 999);
    if (error) throw error;
    lignes.push(...data);
    if (data.length < 1000) return lignes;
  }
}

function telecharger(nomFichier, contenu, type) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nomFichier });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const cellule = v => {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** CSV au format français (séparateur ;) avec BOM pour qu'Excel lise bien les accents */
export function enCSV(lignes) {
  if (!lignes.length) return '﻿';
  const colonnes = [...new Set(lignes.flatMap(l => Object.keys(l)))];
  return '﻿' + [colonnes.join(';'), ...lignes.map(l => colonnes.map(c => cellule(l[c])).join(';'))].join('\r\n');
}

export async function exporterJSON() {
  const donnees = {};
  for (const t of CONFIG.tables ?? []) donnees[t] = await toutLire(t);
  const contenu = { appli: ID, version: CONFIG.appli.version, exporte_le: new Date().toISOString(), tables: donnees };
  telecharger(`${ID}-${jourLocal()}.json`, JSON.stringify(contenu, null, 2), 'application/json');
}

export async function exporterCSV(nom) {
  telecharger(`${ID}-${nom}-${jourLocal()}.csv`, enCSV(await toutLire(nom)), 'text/csv;charset=utf-8');
}

export { telecharger };
