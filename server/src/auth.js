import bcrypt from 'bcryptjs';
import { premiereLigne } from './db.js';

// Empreinte d'une chaîne aléatoire jetée : quand l'adresse n'existe pas,
// on fait quand même une vérification, pour que le temps de réponse ne
// révèle pas quelles adresses sont enregistrées.
const EMPREINTE_FACTICE = '$2b$10$9mIkVYaaqJrzdxZ2tXgLmu5u4sPSHpPjsO4Zo26zapN4qCcR1BGbm';

/**
 * Cherche le compte dans PERSONNEL puis dans PATIENT.
 * Renvoie l'utilisateur à mettre en session, ou null. Tous les cas d'échec
 * (adresse inconnue, mauvais mot de passe, compte inactif) renvoient null :
 * l'appelant affiche un message unique.
 */
export async function verifierIdentifiants(email, motDePasse) {
  const adresse = String(email ?? '').trim();
  const mdp = String(motDePasse ?? '');
  if (!adresse || !mdp) return null;

  let compteTrouve = false;

  const personnel = await premiereLigne(
    `SELECT p.matricule, p.nom_personnel, p.prenom_personnel,
            p.mot_de_passe, p.compte_actif, p.code_unite,
            f.libelle_fonction
       FROM PERSONNEL p
       JOIN FONCTION f ON f.code_fonction = p.code_fonction
      WHERE LOWER(p.email_pro) = LOWER($1)`,
    [adresse],
  );

  if (personnel) {
    compteTrouve = true;
    const ok = await bcrypt.compare(mdp, personnel.mot_de_passe);
    if (ok && personnel.compte_actif) {
      return {
        typeCompte: 'personnel',
        identifiant: personnel.matricule,
        nom: `${personnel.prenom_personnel} ${personnel.nom_personnel}`,
        role: personnel.libelle_fonction,
        codeUnite: personnel.code_unite,
      };
    }
  }

  const patient = await premiereLigne(
    `SELECT num_dossier, nom_patient, prenom_patient, mot_de_passe, compte_actif
       FROM PATIENT
      WHERE LOWER(email_patient) = LOWER($1)`,
    [adresse],
  );

  if (patient && patient.mot_de_passe) {
    compteTrouve = true;
    const ok = await bcrypt.compare(mdp, patient.mot_de_passe);
    if (ok && patient.compte_actif) {
      return {
        typeCompte: 'patient',
        identifiant: patient.num_dossier,
        nom: `${patient.prenom_patient} ${patient.nom_patient}`,
        role: 'patient',
        codeUnite: null,
      };
    }
  }

  if (!compteTrouve) {
    await bcrypt.compare(mdp, EMPREINTE_FACTICE);
  }

  return null;
}

// ---------------------------------------------------------------------
// Contrôles d'accès, côté serveur, à placer devant chaque route protégée
// ---------------------------------------------------------------------

export function exigerConnexion(req, res, next) {
  if (!req.session.utilisateur) {
    return res.status(401).json({ message: 'Merci de vous connecter pour accéder à cette page.' });
  }
  next();
}

/** exigerRole('médecin', 'infirmier') */
export function exigerRole(...roles) {
  return (req, res, next) => {
    exigerConnexion(req, res, () => {
      if (!roles.includes(req.session.utilisateur.role)) {
        return res.status(403).json({ message: "Vous n'avez pas accès à cette page." });
      }
      next();
    });
  };
}

export const TOUS_LES_ROLES = [
  'médecin',
  'infirmier',
  'secrétaire médicale',
  "responsable d'unité",
  'administrateur',
  'patient',
];
