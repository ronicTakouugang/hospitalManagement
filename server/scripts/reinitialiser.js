// Remet la base à zéro : supprime les tables, les recrée et recharge le
// jeu d'essai. La base doit être démarrée (npm run dev ou npm run base).

import { BASE } from '../src/config.js';
import { chargerSchemaEtJeuEssai } from './charger-sql.js';

try {
  await chargerSchemaEtJeuEssai({ vider: true });
  console.log(`Base ${BASE.database} réinitialisée avec le jeu d'essai.`);
} catch (err) {
  if (err.code === 'ECONNREFUSED') {
    console.error('La base ne répond pas. Lancez d\'abord « npm run dev » dans un autre terminal.');
  } else {
    console.error('Échec de la réinitialisation :', err.message);
  }
  process.exit(1);
}
