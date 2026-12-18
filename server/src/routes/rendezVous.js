import { Router } from 'express';
import { pool, premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { FUSEAU } from '../config.js';
import { aujourdhui } from './tableauDeBord.js';
import { texte } from '../patient.js';
import {
  creneauxLibres,
  disponibilitesDuMois,
  DUREE_CONSULTATION,
  estJourOuvre,
  grilleDuJour,
  versHeure,
  versMinutes,
} from '../../../commun/creneaux.js';

// Prise de rendez-vous : le patient pour lui-même, la secrétaire médicale
// pour un patient qu'elle a cherché. Les requêtes sont commentées une à une
// dans database/requetes_rendez_vous.sql.

const routeur = Router();
const SECRETAIRE = 'secrétaire médicale';
const PRISE = ['patient', SECRETAIRE];
const MOTIF_MAX = 255;
const CRENEAU_PRIS = "Ce créneau vient d'être pris. Les créneaux libres du jour ont été mis à jour : choisissez-en un autre.";

/** Minutes écoulées depuis minuit, heure de Paris. */
export function maintenant() {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: FUSEAU, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  return Number(p.find((x) => x.type === 'hour').value) * 60 + Number(p.find((x) => x.type === 'minute').value);
}

function dateValide(t) {
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t));
}

/** Médecins au compte actif ; filtre par spécialité ou par matricule. */
const SQL_MEDECINS = `
  SELECT p.matricule, p.prenom_personnel AS prenom, p.nom_personnel AS nom,
         s.code_specialite AS "codeSpecialite", s.libelle_specialite AS specialite,
         u.libelle_unite AS unite, u.batiment, u.etage, u.telephone_unite AS "telephoneUnite"
    FROM PERSONNEL p
    JOIN FONCTION f   ON f.code_fonction = p.code_fonction
    JOIN SPECIALITE s ON s.code_specialite = p.code_specialite
    LEFT JOIN UNITE u ON u.code_unite = p.code_unite
   WHERE f.libelle_fonction = 'médecin'
     AND p.compte_actif`;

// Étape 1 : spécialités qui ont au moins un médecin au compte actif.
routeur.get('/rendez-vous/specialites', exigerRole(...PRISE), async (req, res, next) => {
  try {
    const specialites = await requete(
      `SELECT s.code_specialite AS code, s.libelle_specialite AS libelle, COUNT(*) AS medecins
         FROM SPECIALITE s
         JOIN PERSONNEL p ON p.code_specialite = s.code_specialite
         JOIN FONCTION f  ON f.code_fonction = p.code_fonction
        WHERE f.libelle_fonction = 'médecin'
          AND p.compte_actif
          AND s.actif_specialite  -- spécialité désactivée : plus proposée
        GROUP BY s.code_specialite, s.libelle_specialite
        ORDER BY s.libelle_specialite`,
    );
    res.json({ specialites });
  } catch (err) {
    next(err);
  }
});

// Étape 2 : médecins actifs d'une spécialité (ou un médecin précis, quand le
// parcours part d'un créneau choisi dans l'agenda de la secrétaire).
routeur.get('/rendez-vous/medecins', exigerRole(...PRISE), async (req, res, next) => {
  try {
    const specialite = texte(req.query.specialite);
    const matricule = texte(req.query.matricule);
    if (!specialite && !matricule) return res.status(400).json({ message: 'Choisissez une spécialité.' });
    const medecins = specialite
      ? await requete(`${SQL_MEDECINS} AND p.code_specialite = $1 ORDER BY p.nom_personnel, p.prenom_personnel`, [specialite])
      : await requete(`${SQL_MEDECINS} AND p.matricule = $1`, [matricule]);
    res.json({ medecins });
  } catch (err) {
    next(err);
  }
});

// Étape 3 : créneaux libres de chaque jour d'un mois, en une seule requête.
routeur.get('/rendez-vous/disponibilites', exigerRole(...PRISE), async (req, res, next) => {
  try {
    const matricule = texte(req.query.medecin);
    const mois = texte(req.query.mois);
    const jour = aujourdhui();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) return res.status(400).json({ message: 'Mois invalide.' });
    if (mois < jour.slice(0, 7)) return res.status(400).json({ message: 'Ce mois est passé.' });

    const medecin = await premiereLigne(`${SQL_MEDECINS} AND p.matricule = $1`, [matricule]);
    if (!medecin) return res.status(404).json({ message: "Ce médecin ne prend pas de rendez-vous." });

    const rendezVous = await requete(
      `SELECT date_rdv AS date, to_char(heure_rdv, 'HH24:MI') AS heure,
              duree_rdv AS duree, statut_rdv AS statut
         FROM RENDEZ_VOUS
        WHERE matricule = $1
          AND date_rdv >= $2::date
          AND date_rdv <  ($2::date + INTERVAL '1 month')`,
      [matricule, `${mois}-01`],
    );
    const dispo = disponibilitesDuMois({ mois, rendezVous, aujourdhui: jour, maintenant: maintenant() });
    const jours = Object.fromEntries(Object.entries(dispo).map(([d, l]) => [d, l.map(versHeure)]));
    res.json({ mois, aujourdhui: jour, duree: DUREE_CONSULTATION, jours });
  } catch (err) {
    next(err);
  }
});

class Refus extends Error {
  constructor(statut, message, extra = {}) {
    super(message);
    this.statut = statut;
    this.extra = extra;
  }
}

/**
 * Réserve un créneau dans une transaction :
 *  1. verrouille la ligne du médecin : deux réservations pour le même
 *     médecin passent l'une après l'autre ;
 *  2. relit ses rendez-vous du jour et recalcule les créneaux libres ;
 *  3. insère. La contrainte uq_rdv_creneau reste le dernier filet : si elle
 *     refuse, le créneau est annoncé comme pris.
 */
async function reserver({ matricule, dossier, date, heure, motif, pourSoi }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: medecin } = await client.query(
      `SELECT p.matricule
         FROM PERSONNEL p
         JOIN FONCTION f ON f.code_fonction = p.code_fonction
        WHERE p.matricule = $1 AND f.libelle_fonction = 'médecin' AND p.compte_actif
          FOR NO KEY UPDATE OF p`,
      [matricule],
    );
    if (!medecin.length) throw new Refus(404, "Ce médecin ne prend pas de rendez-vous.");

    const { rows: duJour } = await client.query(
      `SELECT to_char(heure_rdv, 'HH24:MI') AS heure, duree_rdv AS duree, statut_rdv AS statut
         FROM RENDEZ_VOUS
        WHERE matricule = $1 AND date_rdv = $2`,
      [matricule, date],
    );
    const libres = creneauxLibres({ date, rendezVous: duJour, aujourdhui: aujourdhui(), maintenant: maintenant() });
    if (!libres.includes(versMinutes(heure))) throw new Refus(409, CRENEAU_PRIS, { code: 'creneau_pris' });

    // Le patient n'a pas déjà un rendez-vous qui chevauche celui-ci.
    const { rows: conflit } = await client.query(
      `SELECT 1
         FROM RENDEZ_VOUS
        WHERE num_dossier = $1 AND date_rdv = $2 AND statut_rdv <> 'annulé'
          AND heure_rdv < $3::time + make_interval(mins => $4::int)
          AND heure_rdv + make_interval(mins => duree_rdv) > $3::time
        LIMIT 1`,
      [dossier, date, heure, DUREE_CONSULTATION],
    );
    if (conflit.length) {
      const qui = pourSoi ? 'Vous avez' : 'Ce patient a';
      throw new Refus(409, `${qui} déjà un rendez-vous à cette heure-là. Choisissez un autre créneau.`, { code: 'patient_occupe' });
    }

    // Numéro suivant : RDV0014, RDV0015... (sans tronquer au-delà de 9999).
    const { rows } = await client.query(
      `INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv,
                               statut_rdv, date_prise_rdv, num_dossier, matricule)
       SELECT 'RDV' || LPAD(n::text, GREATEST(4, length(n::text)), '0'),
              $1, $2, $3, $4, 'planifié', $5, $6, $7
         FROM (SELECT COALESCE(MAX(SUBSTRING(num_rdv FROM 4)::int), 0) + 1 AS n
                 FROM RENDEZ_VOUS
                WHERE num_rdv ~ '^RDV[0-9]+$') suivant
       RETURNING num_rdv AS numero`,
      [date, heure, DUREE_CONSULTATION, motif, aujourdhui(), dossier, matricule],
    );
    await client.query('COMMIT');
    return rows[0].numero;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Étape 4 : confirmation. Le serveur revérifie tout, la liste affichée ne
// garantit rien.
routeur.post('/rendez-vous', exigerRole(...PRISE), async (req, res, next) => {
  try {
    const u = req.session.utilisateur;
    const matricule = texte(req.body?.medecin);
    const date = texte(req.body?.date);
    const heure = texte(req.body?.heure);
    const motif = texte(req.body?.motif);
    const dossier = u.role === 'patient' ? u.identifiant : texte(req.body?.dossier);

    const erreurs = {};
    if (!motif) erreurs.motif = 'Indiquez le motif du rendez-vous.';
    else if (motif.length > MOTIF_MAX) erreurs.motif = `Le motif ne doit pas dépasser ${MOTIF_MAX} caractères.`;
    if (!matricule) erreurs.medecin = 'Choisissez un médecin.';
    if (!dateValide(date) || !/^\d{2}:\d{2}$/.test(heure)) erreurs.creneau = 'Choisissez un jour et un créneau.';
    if (!dossier) erreurs.patient = 'Choisissez le patient.';
    if (Object.keys(erreurs).length) {
      return res.status(400).json({ message: 'Le rendez-vous est incomplet.', erreurs });
    }

    // Un créneau hors grille, un jour fermé ou passé n'est pas « pris » :
    // il n'a jamais été proposé.
    if (!estJourOuvre(date) || date < aujourdhui() || !grilleDuJour().includes(versMinutes(heure))) {
      return res.status(400).json({ message: "Ce créneau n'est pas proposé à la réservation.", erreurs: { creneau: 'Choisissez un créneau dans la liste.' } });
    }

    if (u.role !== 'patient') {
      const patient = await premiereLigne('SELECT 1 FROM PATIENT WHERE num_dossier = $1', [dossier]);
      if (!patient) return res.status(404).json({ message: "Ce dossier patient n'existe pas." });
    }

    // Deux réservations simultanées pour des médecins différents peuvent
    // viser le même numéro : la clé primaire refuse la seconde, on recommence.
    for (let essai = 1; ; essai++) {
      try {
        const numero = await reserver({ matricule, dossier, date, heure, motif, pourSoi: u.role === 'patient' });
        return res.status(201).json({ message: 'Le rendez-vous est enregistré.', numero, dossier });
      } catch (err) {
        if (err instanceof Refus) return res.status(err.statut).json({ message: err.message, ...err.extra });
        if (err?.code === '23505' && err.constraint === 'uq_rdv_creneau') {
          return res.status(409).json({ message: CRENEAU_PRIS, code: 'creneau_pris' });
        }
        if (err?.code === '23505' && err.constraint === 'pk_rendez_vous' && essai < 3) continue;
        throw err;
      }
    }
  } catch (err) {
    next(err);
  }
});

export default routeur;
