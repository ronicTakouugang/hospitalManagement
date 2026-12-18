import { Router } from 'express';
import { pool, premiereLigne } from '../db.js';
import { exigerRole } from '../auth.js';
import { aujourdhui } from './tableauDeBord.js';

// Actions des tableaux de bord. Chaque route vérifie le rôle, puis que
// l'objet visé relève bien de l'utilisateur (son unité, son dossier...).
// Les mises à jour portent leurs conditions dans le WHERE : si l'état a
// changé entre l'affichage et le clic, rien n'est modifié et on le dit.

const routeur = Router();
const RESPONSABLE = "responsable d'unité";
const MODES_SORTIE = ['domicile', 'transfert', 'autre établissement'];

function texte(v) {
  return typeof v === 'string' ? v.trim() : '';
}

async function uniteDuResponsable(matricule) {
  const u = await premiereLigne('SELECT code_unite AS code FROM UNITE WHERE matricule_responsable = $1', [
    matricule,
  ]);
  return u?.code ?? null;
}

async function executer(texteSql, parametres) {
  const { rowCount } = await pool.query(texteSql, parametres);
  return rowCount;
}

// Affecter un lit de son unité à un patient en attente.
routeur.post('/hospitalisations/:sejour/lit', exigerRole(RESPONSABLE), async (req, res, next) => {
  try {
    const unite = await uniteDuResponsable(req.session.utilisateur.identifiant);
    const lit = texte(req.body?.lit);
    if (!unite) return res.status(403).json({ message: "Aucune unité ne vous est confiée." });
    if (!lit) return res.status(400).json({ message: 'Choisissez un lit.' });

    const n = await executer(
      `UPDATE HOSPITALISATION h
          SET code_unite = $2, num_lit = $3
        WHERE h.num_hospitalisation = $1
          AND h.code_unite IS NULL
          AND h.date_sortie IS NULL
          AND EXISTS (SELECT 1 FROM LIT l
                       WHERE l.code_unite = $2 AND l.num_lit = $3 AND NOT l.lit_hors_service)
          AND NOT EXISTS (SELECT 1 FROM HOSPITALISATION o
                           WHERE o.code_unite = $2 AND o.num_lit = $3 AND o.date_sortie IS NULL)`,
      [req.params.sejour, unite, lit],
    );
    if (n === 0) {
      return res.status(409).json({
        message: "Ce lit n'est plus disponible ou le patient a déjà été placé. La page a été actualisée.",
      });
    }
    res.json({ message: `Le patient est placé en lit ${lit}.` });
  } catch (err) {
    next(err);
  }
});

// Enregistrer la sortie d'un patient de son unité (libère le lit).
routeur.post('/hospitalisations/:sejour/sortie', exigerRole(RESPONSABLE), async (req, res, next) => {
  try {
    const unite = await uniteDuResponsable(req.session.utilisateur.identifiant);
    const date = texte(req.body?.dateSortie);
    const mode = texte(req.body?.modeSortie);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
      return res.status(400).json({ message: 'Indiquez une date de sortie valide.' });
    }
    if (!MODES_SORTIE.includes(mode)) {
      return res.status(400).json({ message: 'Choisissez un mode de sortie.' });
    }
    if (date > aujourdhui()) {
      return res.status(400).json({ message: 'La date de sortie ne peut pas être dans le futur.' });
    }

    const sejour = await premiereLigne(
      `SELECT date_entree AS "dateEntree" FROM HOSPITALISATION
        WHERE num_hospitalisation = $1 AND code_unite = $2 AND date_sortie IS NULL`,
      [req.params.sejour, unite],
    );
    if (!sejour) return res.status(409).json({ message: "Ce séjour n'est plus en cours dans votre unité." });
    if (date < sejour.dateEntree) {
      return res.status(400).json({ message: "La date de sortie ne peut pas précéder la date d'entrée." });
    }

    await executer(
      `UPDATE HOSPITALISATION SET date_sortie = $3, mode_sortie = $4
        WHERE num_hospitalisation = $1 AND code_unite = $2 AND date_sortie IS NULL`,
      [req.params.sejour, unite, date, mode],
    );
    res.json({ message: 'La sortie est enregistrée, le lit est libre.' });
  } catch (err) {
    next(err);
  }
});

// Mettre un lit hors service ou le remettre en service.
routeur.patch('/lits/:lit', exigerRole(RESPONSABLE), async (req, res, next) => {
  try {
    const unite = await uniteDuResponsable(req.session.utilisateur.identifiant);
    const horsService = req.body?.horsService;
    if (typeof horsService !== 'boolean') return res.status(400).json({ message: 'Requête invalide.' });

    const n = await executer(
      `UPDATE LIT l SET lit_hors_service = $3
        WHERE l.code_unite = $1 AND l.num_lit = $2
          AND ($3 = FALSE OR NOT EXISTS (SELECT 1 FROM HOSPITALISATION h
                                          WHERE h.code_unite = l.code_unite AND h.num_lit = l.num_lit
                                            AND h.date_sortie IS NULL))`,
      [unite, req.params.lit, horsService],
    );
    if (n === 0) return res.status(409).json({ message: 'Un lit occupé ne peut pas être mis hors service.' });
    res.json({
      message: horsService ? `Le lit ${req.params.lit} est hors service.` : `Le lit ${req.params.lit} est remis en service.`,
    });
  } catch (err) {
    next(err);
  }
});

// Activer ou désactiver le compte d'un membre du personnel.
routeur.patch('/personnel/:matricule/compte', exigerRole('administrateur'), async (req, res, next) => {
  try {
    const actif = req.body?.actif;
    if (typeof actif !== 'boolean') return res.status(400).json({ message: 'Requête invalide.' });
    if (req.params.matricule === req.session.utilisateur.identifiant && !actif) {
      return res.status(400).json({ message: 'Vous ne pouvez pas désactiver votre propre compte.' });
    }
    const n = await executer('UPDATE PERSONNEL SET compte_actif = $2 WHERE matricule = $1', [
      req.params.matricule,
      actif,
    ]);
    if (n === 0) return res.status(404).json({ message: 'Ce membre du personnel est introuvable.' });
    res.json({ message: actif ? 'Le compte est activé.' : "Le compte est désactivé. L'historique est conservé." });
  } catch (err) {
    next(err);
  }
});

// Un patient annule l'un de ses rendez-vous à venir.
routeur.post('/rendez-vous/:rdv/annulation', exigerRole('patient'), async (req, res, next) => {
  try {
    const n = await executer(
      `UPDATE RENDEZ_VOUS SET statut_rdv = 'annulé'
        WHERE num_rdv = $1 AND num_dossier = $2
          AND statut_rdv = 'planifié' AND date_rdv >= $3`,
      [req.params.rdv, req.session.utilisateur.identifiant, aujourdhui()],
    );
    if (n === 0) return res.status(409).json({ message: "Ce rendez-vous ne peut plus être annulé." });
    res.json({ message: 'Votre rendez-vous est annulé.' });
  } catch (err) {
    next(err);
  }
});

export default routeur;
