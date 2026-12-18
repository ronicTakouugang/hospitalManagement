import { Router } from 'express';
import { premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { texte } from '../patient.js';
import { aujourdhui } from './tableauDeBord.js';
import { enregistrerOrdonnance, RECENT_JOURS, RefusOrdonnance, validerContexte, validerLignes } from '../ordonnance.js';

// Rédaction d'une ordonnance par un médecin. Les requêtes sont commentées
// dans database/requetes_ordonnance.sql ; la transaction est dans ../ordonnance.js.

const routeur = Router();
const MEDECIN = 'médecin';
const ACCENTS = ["'àâäéèêëîïôöùûüçœ'", "'aaaeeeeiioouuuco'"];

// Ce qu'il faut pour rédiger : le patient, le prescripteur (pour l'aperçu)
// et les contextes possibles (séjour en cours, consultations honorées récentes).
routeur.get('/patients/:dossier/ordonnance', exigerRole(MEDECIN), async (req, res, next) => {
  try {
    const dossier = req.params.dossier;
    const patient = await premiereLigne(
      `SELECT num_dossier AS dossier, prenom_patient AS prenom, nom_patient AS nom,
              date_naissance AS "dateNaissance", sexe
         FROM PATIENT WHERE num_dossier = $1`,
      [dossier],
    );
    if (!patient) return res.status(404).json({ message: "Ce dossier patient n'existe pas." });

    const prescripteur = await premiereLigne(
      `SELECT pe.prenom_personnel AS "prenomMedecin", pe.nom_personnel AS "nomMedecin",
              pe.telephone_pro AS "telephoneMedecin", s.libelle_specialite AS specialite,
              u.libelle_unite AS unite, u.batiment, u.etage, u.telephone_unite AS "telephoneUnite"
         FROM PERSONNEL pe
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
         LEFT JOIN UNITE u      ON u.code_unite = pe.code_unite
        WHERE pe.matricule = $1`,
      [req.session.utilisateur.identifiant],
    );

    const sejours = await requete(
      `SELECT h.num_hospitalisation AS id, h.date_entree AS "dateEntree",
              h.motif_admission AS motif, u.libelle_unite AS unite, h.num_lit AS lit
         FROM HOSPITALISATION h
         LEFT JOIN UNITE u ON u.code_unite = h.code_unite
        WHERE h.num_dossier = $1 AND h.date_sortie IS NULL
        ORDER BY h.date_entree DESC`,
      [dossier],
    );
    const jour = aujourdhui();
    const consultations = await requete(
      `SELECT r.num_rdv AS id, r.date_rdv AS date, r.motif_rdv AS motif,
              pe.prenom_personnel AS "prenomMedecin", pe.nom_personnel AS "nomMedecin"
         FROM RENDEZ_VOUS r
         JOIN PERSONNEL pe ON pe.matricule = r.matricule
        WHERE r.num_dossier = $1
          AND r.statut_rdv = 'honoré'
          AND r.date_rdv BETWEEN $2::date - $3::int AND $2::date
        ORDER BY r.date_rdv DESC, r.heure_rdv DESC
        LIMIT 5`,
      [dossier, jour, RECENT_JOURS],
    );

    res.json({
      jour,
      patient,
      prescripteur,
      contextes: [
        ...sejours.map((s) => ({ type: 'sejour', ...s })),
        ...consultations.map((c) => ({ type: 'rdv', ...c })),
      ],
    });
  } catch (err) {
    next(err);
  }
});

// Référentiel MEDICAMENT : autocomplétion dès deux caractères.
routeur.get('/medicaments', exigerRole(MEDECIN), async (req, res, next) => {
  try {
    const q = texte(req.query.q).slice(0, 60);
    if (q.length < 2) return res.json({ medicaments: [] });
    const medicaments = await requete(
      `SELECT code_medicament AS code, denomination_medicament AS denomination,
              dosage_unitaire AS dosage, forme_galenique AS forme
         FROM MEDICAMENT
        WHERE actif_medicament  -- un médicament désactivé n'est plus proposé
          AND (translate(lower(denomination_medicament || ' ' || dosage_unitaire), ${ACCENTS[0]}, ${ACCENTS[1]})
                 LIKE '%' || translate(lower($1), ${ACCENTS[0]}, ${ACCENTS[1]}) || '%'
               OR lower(code_medicament) LIKE lower($1) || '%')
        ORDER BY denomination_medicament, dosage_unitaire
        LIMIT 8`,
      [q.replace(/[\\%_]/g, (c) => `\\${c}`)],
    );
    res.json({ medicaments });
  } catch (err) {
    next(err);
  }
});

// Enregistrement. Ni date ni matricule ne sont lus dans la requête : la
// date est celle du serveur, le prescripteur celui de la session.
routeur.post('/patients/:dossier/ordonnances', exigerRole(MEDECIN), async (req, res, next) => {
  try {
    const contexte = validerContexte(req.body?.contexte);
    const lignes = validerLignes(req.body?.lignes);
    for (let essai = 1; ; essai++) {
      try {
        const numero = await enregistrerOrdonnance({
          matricule: req.session.utilisateur.identifiant,
          dossier: req.params.dossier,
          contexte,
          lignes,
        });
        return res.status(201).json({ message: `Ordonnance ${numero} enregistrée.`, numero });
      } catch (err) {
        // Deux ordonnances simultanées visent le même numéro : on recommence.
        if (err?.code === '23505' && err.constraint === 'pk_prescription' && essai < 3) continue;
        throw err;
      }
    }
  } catch (err) {
    if (err instanceof RefusOrdonnance) return res.status(err.statut).json({ message: err.message, erreurs: err.erreurs });
    // Erreurs de la base traduites : jamais de message SQL à l'écran.
    if (err?.code === '23505' && err.constraint === 'pk_ligne_prescription') {
      return res.status(400).json({ message: "Un même médicament figure deux fois : regroupez-le sur une seule ligne. Rien n'a été enregistré." });
    }
    if (err?.code === '23503' && err.constraint === 'fk_ligne_medicament') {
      return res.status(400).json({ message: "Un médicament n'existe pas dans le référentiel. Rien n'a été enregistré." });
    }
    if (err?.code === '23514') {
      return res.status(400).json({ message: "Une ligne contient une valeur refusée par la base. Rien n'a été enregistré." });
    }
    next(err);
  }
});

export default routeur;
