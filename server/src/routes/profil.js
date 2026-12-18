import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { pool, premiereLigne } from '../db.js';
import { exigerRole } from '../auth.js';
import { departement, validerFiche } from '../patient.js';
import { aujourdhui } from './tableauDeBord.js';

// « Mon profil » du patient connecté. Le dossier visé est toujours celui
// de la session : aucun numéro de dossier n'est lu dans la requête.
// L'identité (nom, prénom, naissance, sexe, sécurité sociale) n'est pas
// modifiable ici : elle se corrige à l'accueil, sur justificatif.

const routeur = Router();
routeur.use(exigerRole('patient'));

const MDP_MIN = 12;

async function lireProfil(dossier) {
  return premiereLigne(
    `SELECT p.num_dossier               AS dossier,
            p.num_secu                  AS "numSecu",
            p.prenom_patient            AS prenom,
            p.nom_patient               AS nom,
            p.date_naissance            AS "dateNaissance",
            p.sexe,
            p.numero_voie               AS "numeroVoie",
            p.libelle_voie              AS "libelleVoie",
            p.telephone_patient         AS telephone,
            p.email_patient             AS email,
            p.date_creation_dossier     AS "dateCreation",
            p.nom_contact_urgence       AS "contactUrgence",
            p.telephone_contact_urgence AS "telephoneUrgence",
            p.code_insee                AS "codeInsee",
            v.nom_ville                 AS ville,
            v.code_postal               AS "codePostal"
       FROM PATIENT p
       JOIN VILLE v ON v.code_insee = p.code_insee
      WHERE p.num_dossier = $1`,
    [dossier],
  );
}

// Profil complet et liste des communes connues
routeur.get('/', async (req, res, next) => {
  try {
    const profil = await lireProfil(req.session.utilisateur.identifiant);
    if (!profil) return res.status(404).json({ message: 'Votre dossier est introuvable.' });
    // Le numéro de sécurité sociale ne quitte le serveur que masqué.
    const { numSecu, ...reste } = profil;
    res.json({
      profil: {
        ...reste,
        departement: departement(reste.codeInsee),
        numSecuMasque: `${numSecu.slice(0, 1)} •• •• •• ••• ••• ${numSecu.slice(-2)}`,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Coordonnées : adresse, téléphone, e-mail, contact d'urgence
routeur.patch('/', async (req, res, next) => {
  try {
    // Le compte en ligne est actif : la contrainte du schéma exige une adresse e-mail.
    const { valeurs: v, erreurs } = await validerFiche(req.body, {
      identite: false,
      emailObligatoire: true,
      dossier: req.session.utilisateur.identifiant,
      aujourdhui: aujourdhui(),
    });
    if (Object.keys(erreurs).length) {
      return res.status(400).json({ message: 'Certains champs sont à corriger.', erreurs });
    }

    await pool.query(
      `UPDATE PATIENT
          SET numero_voie = $2, libelle_voie = $3, code_insee = $4,
              telephone_patient = $5, email_patient = $6,
              nom_contact_urgence = $7, telephone_contact_urgence = $8
        WHERE num_dossier = $1`,
      [
        req.session.utilisateur.identifiant,
        v.numeroVoie,
        v.libelleVoie,
        v.codeInsee,
        v.telephone,
        v.email,
        v.contactUrgence || null,
        v.telephoneUrgence || null,
      ],
    );
    const profil = await lireProfil(req.session.utilisateur.identifiant);
    delete profil.numSecu;
    res.json({ message: 'Vos coordonnées sont enregistrées.', profil: { ...profil, departement: departement(profil.codeInsee) } });
  } catch (err) {
    next(err);
  }
});

// Changement de mot de passe : l'actuel est exigé.
routeur.post('/mot-de-passe', async (req, res, next) => {
  try {
    const actuel = typeof req.body?.actuel === 'string' ? req.body.actuel : '';
    const nouveau = typeof req.body?.nouveau === 'string' ? req.body.nouveau : '';

    const erreurs = {};
    if (!actuel) erreurs.actuel = 'Indiquez votre mot de passe actuel.';
    if (nouveau.length < MDP_MIN) erreurs.nouveau = `${MDP_MIN} caractères au minimum.`;
    else if (nouveau.length > 72) erreurs.nouveau = '72 caractères au maximum.';
    else if (nouveau === actuel) erreurs.nouveau = "Choisissez un mot de passe différent de l'actuel.";
    if (Object.keys(erreurs).length) {
      return res.status(400).json({ message: 'Certains champs sont à corriger.', erreurs });
    }

    const compte = await premiereLigne('SELECT mot_de_passe FROM PATIENT WHERE num_dossier = $1', [
      req.session.utilisateur.identifiant,
    ]);
    if (!compte?.mot_de_passe || !(await bcrypt.compare(actuel, compte.mot_de_passe))) {
      return res.status(400).json({
        message: 'Le mot de passe actuel est incorrect.',
        erreurs: { actuel: 'Le mot de passe actuel est incorrect.' },
      });
    }

    await pool.query('UPDATE PATIENT SET mot_de_passe = $2 WHERE num_dossier = $1', [
      req.session.utilisateur.identifiant,
      await bcrypt.hash(nouveau, 10),
    ]);
    res.json({ message: 'Votre mot de passe est modifié.' });
  } catch (err) {
    next(err);
  }
});

export default routeur;
