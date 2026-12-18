// Mise hors service d'un lit : une seule règle, partagée par le tableau de
// bord du responsable d'unité (routes/actions.js) et l'écran « Unités et
// lits » de l'administrateur (routes/unites.js).
//
// « Occupé » n'est pas stocké : c'est un séjour sans date de sortie sur ce
// lit. La condition est dans le WHERE de l'UPDATE, donc vérifiée au moment
// même de l'écriture : si un patient est placé entre l'affichage et le
// clic, rien n'est modifié.
import { pool } from './db.js';

const SQL_BASCULE = `
  UPDATE LIT l SET lit_hors_service = $3
   WHERE l.code_unite = $1 AND l.num_lit = $2
     AND ($3 = FALSE OR NOT EXISTS (
           SELECT 1 FROM HOSPITALISATION h
            WHERE h.code_unite = l.code_unite AND h.num_lit = l.num_lit
              AND h.date_sortie IS NULL))`;

/**
 * @returns {Promise<'ok'|'introuvable'|'occupe'>}
 */
export async function basculerHorsService(unite, lit, horsService) {
  const { rowCount } = await pool.query(SQL_BASCULE, [unite, lit, horsService]);
  if (rowCount === 1) return 'ok';
  const { rowCount: existe } = await pool.query('SELECT 1 FROM LIT WHERE code_unite = $1 AND num_lit = $2', [unite, lit]);
  return existe ? 'occupe' : 'introuvable';
}

export const MESSAGES_BASCULE = {
  occupe: "Ce lit est occupé : il ne peut pas être mis hors service tant que le patient n'est pas sorti.",
  introuvable: "Ce lit n'existe pas dans cette unité.",
};
