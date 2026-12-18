import { Router } from 'express';
import { premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { aujourdhui } from './tableauDeBord.js';
import { maintenant } from './rendezVous.js';
import { JOURS_FERIES, creneauxLibres, decaler, estJourOuvre, joursDeLaSemaine, lundiDe } from '../../../commun/creneaux.js';

// Agenda de la secrétaire médicale : vue semaine (un médecin, les jours en
// colonnes) et vue jour (un jour, les médecins en colonnes). Les requêtes
// sont commentées dans database/requetes_agenda.sql.

const routeur = Router();
const SECRETAIRE = 'secrétaire médicale';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const dateValide = (t) => DATE.test(t) && !Number.isNaN(Date.parse(t));

/** Samedi ou dimanche : on avance au lundi suivant (pas de colonne week-end). */
function jourAffichable(date) {
  let d = date;
  while (!estJourOuvre(d) && !JOURS_FERIES[d]) d = decaler(d, 1);
  return d;
}

const SQL_MEDECINS = `
  SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
         s.libelle_specialite AS specialite
    FROM PERSONNEL pe
    JOIN FONCTION f        ON f.code_fonction = pe.code_fonction
    LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
   WHERE f.libelle_fonction = 'médecin' AND pe.compte_actif
   ORDER BY pe.nom_personnel, pe.prenom_personnel`;

// Tous les rendez-vous de la plage, annulés compris (ils restent visibles,
// grisés). Le filtre (matricule, date) suit l'ordre de l'index unique
// uq_rdv_creneau (matricule, date_rdv, heure_rdv) : un parcours d'index.
const SQL_RENDEZ_VOUS = `
  SELECT r.num_rdv         AS id,
         r.date_rdv        AS date,
         r.heure_rdv       AS heure,
         r.duree_rdv       AS duree,
         r.motif_rdv       AS motif,
         r.statut_rdv      AS statut,
         r.date_prise_rdv  AS "datePrise",
         r.matricule,
         p.num_dossier     AS dossier,
         p.prenom_patient  AS prenom,
         p.nom_patient     AS nom,
         p.date_naissance  AS "dateNaissance",
         pe.prenom_personnel AS "prenomMedecin",
         pe.nom_personnel    AS "nomMedecin",
         u.libelle_unite     AS unite,
         u.batiment,
         u.etage
    FROM RENDEZ_VOUS r
    JOIN PATIENT p    ON p.num_dossier = r.num_dossier
    JOIN PERSONNEL pe ON pe.matricule  = r.matricule
    LEFT JOIN UNITE u ON u.code_unite  = pe.code_unite
   WHERE r.matricule = ANY($1::varchar[])
     AND r.date_rdv BETWEEN $2 AND $3
   ORDER BY r.date_rdv, r.heure_rdv`;

// Chiffres de la période, comptés en base.
const SQL_COMPTES = `
  SELECT (COUNT(*) FILTER (WHERE statut_rdv <> 'annulé'))::int AS "rendezVous",
         (COUNT(*) FILTER (WHERE statut_rdv =  'annulé'))::int AS annules
    FROM RENDEZ_VOUS
   WHERE matricule = ANY($1::varchar[])
     AND date_rdv BETWEEN $2 AND $3`;

routeur.get('/agenda', exigerRole(SECRETAIRE), async (req, res, next) => {
  try {
    const jour = aujourdhui();
    const vue = req.query.vue === 'jour' ? 'jour' : 'semaine';
    const medecins = await requete(SQL_MEDECINS);

    let dates;
    let colonnes; // [{ matricule, date }]
    if (vue === 'semaine') {
      const demande = dateValide(String(req.query.date ?? '')) ? req.query.date : jour;
      dates = joursDeLaSemaine(lundiDe(demande));
      const medecin = medecins.find((m) => m.matricule === req.query.medecin) ?? medecins[0];
      if (!medecin) return res.json({ vue, aujourdhui: jour, maintenant: maintenant(), medecins, dates, rendezVous: [], comptes: null });
      colonnes = dates.map((date) => ({ matricule: medecin.matricule, date }));
    } else {
      dates = [jourAffichable(dateValide(String(req.query.date ?? '')) ? req.query.date : jour)];
      colonnes = medecins.map((m) => ({ matricule: m.matricule, date: dates[0] }));
    }

    const matricules = [...new Set(colonnes.map((c) => c.matricule))];
    const debut = dates[0];
    const fin = dates[dates.length - 1];
    const rendezVous = await requete(SQL_RENDEZ_VOUS, [matricules, debut, fin]);
    const comptes = await premiereLigne(SQL_COMPTES, [matricules, debut, fin]);

    // Créneaux libres : la fonction de la prise de rendez-vous, appliquée
    // colonne par colonne aux rendez-vous lus en base.
    const minute = maintenant();
    comptes.creneauxLibres = colonnes.reduce(
      (total, c) =>
        total +
        creneauxLibres({
          date: c.date,
          rendezVous: rendezVous.filter((r) => r.matricule === c.matricule && r.date === c.date),
          aujourdhui: jour,
          maintenant: minute,
        }).length,
      0,
    );

    res.json({
      vue,
      aujourdhui: jour,
      maintenant: minute,
      medecins,
      dates,
      feries: Object.fromEntries(dates.filter((d) => JOURS_FERIES[d]).map((d) => [d, JOURS_FERIES[d]])),
      rendezVous,
      comptes,
    });
  } catch (err) {
    next(err);
  }
});

// Annulation par le secrétariat : le statut passe à « annulé », la ligne
// reste (historique du patient). Seul un rendez-vous planifié, pas encore
// passé, s'annule ; deux annulations simultanées : la seconde trouve 0 ligne.
routeur.post('/agenda/rendez-vous/:id/annulation', exigerRole(SECRETAIRE), async (req, res, next) => {
  try {
    const ligne = await premiereLigne(
      `UPDATE RENDEZ_VOUS SET statut_rdv = 'annulé'
        WHERE num_rdv = $1 AND statut_rdv = 'planifié' AND date_rdv >= $2
        RETURNING num_rdv AS id`,
      [req.params.id, aujourdhui()],
    );
    if (!ligne) {
      return res.status(409).json({ message: "Ce rendez-vous ne peut plus être annulé : il est passé, honoré ou déjà annulé." });
    }
    res.json({ message: 'Le rendez-vous est annulé. Il reste visible dans l’agenda et dans l’historique du patient.' });
  } catch (err) {
    next(err);
  }
});

export default routeur;
