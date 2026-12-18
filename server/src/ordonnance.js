// Rédaction d'une ordonnance : règles et transaction d'enregistrement.
// Isolé des routes pour être testé directement contre la base
// (server/tests/ordonnance.test.js). Requêtes commentées dans
// database/requetes_ordonnance.sql.
import { pool } from './db.js';
import { aujourdhui } from './routes/tableauDeBord.js';

/** Fenêtre des consultations proposées comme contexte (jours). */
export const RECENT_JOURS = 30;
/** Limite d'une colonne SMALLINT (durée, quantité). */
export const SMALLINT_MAX = 32767;
const POSOLOGIE_MAX = 100;

export class RefusOrdonnance extends Error {
  constructor(statut, message, erreurs = null) {
    super(message);
    this.statut = statut;
    this.erreurs = erreurs;
  }
}

function entierPositif(v) {
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v;
  return Number.isInteger(n) && n > 0 && n <= SMALLINT_MAX ? n : null;
}

/**
 * Valide les lignes reçues. Le navigateur n'envoie que les lignes complètes ;
 * le serveur ne fait confiance à rien et refuse toute ligne invalide.
 * @returns {{medicament:string, posologie:string, duree:number, quantite:number}[]}
 */
export function validerLignes(lignes) {
  if (!Array.isArray(lignes) || lignes.length === 0) {
    throw new RefusOrdonnance(400, 'Une ordonnance compte au moins un médicament.', { lignes: 'Ajoutez au moins un médicament.' });
  }
  if (lignes.length > 30) throw new RefusOrdonnance(400, "L'ordonnance compte trop de lignes.");
  return lignes.map((l, i) => {
    const medicament = typeof l?.medicament === 'string' ? l.medicament.trim() : '';
    const posologie = typeof l?.posologie === 'string' ? l.posologie.trim() : '';
    const duree = entierPositif(l?.duree);
    const quantite = entierPositif(l?.quantite);
    if (!medicament || !posologie || posologie.length > POSOLOGIE_MAX || !duree || !quantite) {
      throw new RefusOrdonnance(400, `La ligne ${i + 1} est incomplète ou invalide.`);
    }
    return { medicament, posologie, duree, quantite };
  });
}

/** Contexte reçu : { type: 'sejour' | 'rdv', id }. */
export function validerContexte(c) {
  const type = c?.type;
  const id = typeof c?.id === 'string' ? c.id.trim() : '';
  if (!['sejour', 'rdv'].includes(type) || !id) {
    throw new RefusOrdonnance(400, 'Choisissez le séjour ou la consultation de cette ordonnance.', { contexte: 'Choisissez un contexte.' });
  }
  return { type, id };
}

/**
 * Enregistre la PRESCRIPTION puis ses LIGNE_PRESCRIPTION dans une seule
 * transaction : si une ligne échoue, rien n'est enregistré.
 * La date est celle du serveur ; le prescripteur vient de la session.
 * @returns {Promise<string>} numéro de l'ordonnance
 */
export async function enregistrerOrdonnance({ matricule, dossier, contexte, lignes }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Seul un médecin au compte actif prescrit (relu en base, pas seulement
    // dans la session : la fonction ou le compte ont pu changer depuis).
    const { rowCount: medecin } = await client.query(
      `SELECT 1
         FROM PERSONNEL p
         JOIN FONCTION f ON f.code_fonction = p.code_fonction
        WHERE p.matricule = $1 AND f.libelle_fonction = 'médecin' AND p.compte_actif`,
      [matricule],
    );
    if (!medecin) throw new RefusOrdonnance(403, 'Seul un médecin peut rédiger une ordonnance.');

    // Le contexte appartient au patient et reste admissible ; FOR SHARE
    // empêche qu'on clôture le séjour pendant l'enregistrement.
    const jour = aujourdhui();
    const { rowCount: admissible } =
      contexte.type === 'sejour'
        ? await client.query(
            `SELECT 1 FROM HOSPITALISATION
              WHERE num_hospitalisation = $1 AND num_dossier = $2 AND date_sortie IS NULL
                FOR SHARE`,
            [contexte.id, dossier],
          )
        : await client.query(
            `SELECT 1 FROM RENDEZ_VOUS
              WHERE num_rdv = $1 AND num_dossier = $2 AND statut_rdv = 'honoré'
                AND date_rdv BETWEEN $3::date - $4::int AND $3::date
                FOR SHARE`,
            [contexte.id, dossier, jour, RECENT_JOURS],
          );
    if (!admissible) {
      throw new RefusOrdonnance(409, "Ce séjour ou cette consultation ne peut plus recevoir d'ordonnance. Rechargez la page.");
    }

    const { rows } = await client.query(
      `INSERT INTO PRESCRIPTION (num_prescription, date_prescription, observations_prescription,
                                matricule, num_rdv, num_hospitalisation)
       SELECT 'PRE' || LPAD(n::text, GREATEST(4, length(n::text)), '0'), $1, NULL, $2, $3, $4
         FROM (SELECT COALESCE(MAX(SUBSTRING(num_prescription FROM 4)::int), 0) + 1 AS n
                 FROM PRESCRIPTION
                WHERE num_prescription ~ '^PRE[0-9]+$') suivant
       RETURNING num_prescription AS numero`,
      [jour, matricule, contexte.type === 'rdv' ? contexte.id : null, contexte.type === 'sejour' ? contexte.id : null],
    );
    const numero = rows[0].numero;

    // Un médicament désactivé dans le référentiel n'est plus prescriptible
    // (il reste lisible sur les ordonnances passées).
    const { rows: retires } = await client.query(
      `SELECT denomination_medicament || ' ' || dosage_unitaire AS libelle
         FROM MEDICAMENT
        WHERE code_medicament = ANY($1::varchar[]) AND NOT actif_medicament`,
      [lignes.map((l) => l.medicament)],
    );
    if (retires.length) {
      throw new RefusOrdonnance(400, `${retires[0].libelle} n'est plus proposé à la prescription. Rien n'a été enregistré.`);
    }

    // Une requête par ligne : la première qui échoue annule tout.
    for (const l of lignes) {
      await client.query(
        `INSERT INTO LIGNE_PRESCRIPTION (num_prescription, code_medicament, posologie,
                                        duree_traitement, quantite_prescrite)
         VALUES ($1, $2, $3, $4, $5)`,
        [numero, l.medicament, l.posologie, l.duree, l.quantite],
      );
    }

    await client.query('COMMIT');
    return numero;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
