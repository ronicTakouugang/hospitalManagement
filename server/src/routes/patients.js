import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { aujourdhui } from './tableauDeBord.js';
import { departement, secuLisible, texte, validerFiche } from '../patient.js';

// Dossier patient, fiche patient (création, modification, inscription en
// ligne), ordonnance imprimable, recherche de l'en-tête, communes.
// Les requêtes sont commentées une à une dans database/requetes_dossier_patient.sql.

const routeur = Router();

const SOIGNANTS = ['médecin', 'infirmier', 'secrétaire médicale', "responsable d'unité"];
const SECRETAIRE = 'secrétaire médicale';
// Comparaison sans accents ni tirets : « saint etienne » trouve « Saint-Étienne ».
const ACCENTS = ["'àâäéèêëîïôöùûüç-'", "'aaaeeeeiioouuuc '"];
const MDP_MIN = 12;

/** Neutralise les jokers de LIKE dans un texte saisi. */
function motif(q) {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// ---------------------------------------------------------------------
// Communes (publique : sert à l'inscription en ligne)
// ---------------------------------------------------------------------
routeur.get('/villes', async (req, res, next) => {
  try {
    const q = texte(req.query.q).slice(0, 60);
    if (q.length < 2) return res.json({ villes: [] });
    const lignes = await requete(
      `SELECT code_insee AS code, nom_ville AS nom, code_postal AS "codePostal"
         FROM VILLE
        WHERE actif_ville  -- une commune désactivée n'est plus proposée
          AND (translate(lower(nom_ville), ${ACCENTS[0]}, ${ACCENTS[1]})
                 LIKE translate(lower($1), ${ACCENTS[0]}, ${ACCENTS[1]}) || '%'
               OR code_postal LIKE $1 || '%')
        ORDER BY nom_ville, code_postal
        LIMIT 8`,
      [motif(q)],
    );
    res.json({ villes: lignes.map((v) => ({ ...v, departement: departement(v.code) })) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Recherche de la barre d'en-tête
// ---------------------------------------------------------------------
routeur.get('/recherche', exigerRole(...SOIGNANTS, 'administrateur'), async (req, res, next) => {
  try {
    const q = texte(req.query.q).slice(0, 60);
    if (q.length < 2) return res.json({ type: null, resultats: [] });
    const m = motif(q);
    if (req.session.utilisateur.role === 'administrateur') {
      const resultats = await requete(
        `SELECT pe.matricule AS id, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
                f.libelle_fonction AS fonction
           FROM PERSONNEL pe
           JOIN FONCTION f ON f.code_fonction = pe.code_fonction
          WHERE pe.prenom_personnel || ' ' || pe.nom_personnel ILIKE '%' || $1 || '%'
             OR pe.nom_personnel || ' ' || pe.prenom_personnel ILIKE '%' || $1 || '%'
             OR pe.matricule ILIKE $1 || '%'
          ORDER BY pe.nom_personnel, pe.prenom_personnel
          LIMIT 8`,
        [m],
      );
      return res.json({ type: 'personnel', resultats });
    }
    const resultats = await requete(
      `SELECT num_dossier AS id, prenom_patient AS prenom, nom_patient AS nom,
              date_naissance AS "dateNaissance"
         FROM PATIENT
        WHERE prenom_patient || ' ' || nom_patient ILIKE '%' || $1 || '%'
           OR nom_patient || ' ' || prenom_patient ILIKE '%' || $1 || '%'
           OR num_dossier ILIKE $1 || '%'
        ORDER BY nom_patient, prenom_patient
        LIMIT 8`,
      [m],
    );
    res.json({ type: 'patient', resultats });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Dossier patient (lecture)
// ---------------------------------------------------------------------
async function identite(dossier) {
  return premiereLigne(
    `SELECT p.num_dossier AS dossier, p.nom_patient AS nom, p.prenom_patient AS prenom,
            p.date_naissance AS "dateNaissance", p.sexe, p.num_secu AS "numSecu",
            p.numero_voie AS "numeroVoie", p.libelle_voie AS "libelleVoie",
            p.telephone_patient AS telephone, p.email_patient AS email,
            p.date_creation_dossier AS "dateCreation", p.nom_contact_urgence AS "contactUrgence",
            p.telephone_contact_urgence AS "telephoneUrgence", p.compte_actif AS "compteActif",
            (p.mot_de_passe IS NOT NULL) AS "aMotDePasse",
            v.nom_ville AS ville, v.code_postal AS "codePostal", v.code_insee AS "codeInsee"
       FROM PATIENT p
       JOIN VILLE v ON v.code_insee = p.code_insee
      WHERE p.num_dossier = $1`,
    [dossier],
  );
}

const LIGNES_TRAITEMENT = `
  SELECT pr.num_prescription AS prescription, pr.date_prescription AS date,
         pe.prenom_personnel AS "prenomMedecin", pe.nom_personnel AS "nomMedecin",
         m.denomination_medicament AS denomination, m.dosage_unitaire AS dosage,
         lp.posologie, lp.duree_traitement AS duree,
         ($2::date - pr.date_prescription) AS ecoules
    FROM PRESCRIPTION pr
    JOIN PERSONNEL pe          ON pe.matricule = pr.matricule
    JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
    JOIN MEDICAMENT m          ON m.code_medicament = lp.code_medicament`;

routeur.get('/patients/:dossier', exigerRole(...SOIGNANTS), async (req, res, next) => {
  try {
    const dossier = req.params.dossier;
    const jour = aujourdhui();
    const p = await identite(dossier);
    if (!p) return res.status(404).json({ message: 'Ce dossier patient est introuvable.' });

    const sejour = await premiereLigne(
      `SELECT h.num_hospitalisation AS sejour, h.date_entree AS "dateEntree", h.motif_admission AS motif,
              h.code_unite AS "codeUnite", u.libelle_unite AS unite, h.num_lit AS lit, l.num_chambre AS chambre
         FROM HOSPITALISATION h
         LEFT JOIN UNITE u ON u.code_unite = h.code_unite
         LEFT JOIN LIT l   ON l.code_unite = h.code_unite AND l.num_lit = h.num_lit
        WHERE h.num_dossier = $1 AND h.date_sortie IS NULL
        ORDER BY h.date_entree DESC
        LIMIT 1`,
      [dossier],
    );
    let dureeMoyenne = null;
    if (sejour?.codeUnite) {
      const m = await premiereLigne(
        `SELECT ROUND(AVG(date_sortie - date_entree), 1) AS "dureeMoyenne"
           FROM HOSPITALISATION WHERE code_unite = $1 AND date_sortie IS NOT NULL`,
        [sejour.codeUnite],
      );
      dureeMoyenne = m?.dureeMoyenne == null ? null : Number(m.dureeMoyenne);
    }
    const dernierSejour = sejour
      ? null
      : await premiereLigne(
          `SELECT h.num_hospitalisation AS sejour, h.date_entree AS "dateEntree", h.date_sortie AS "dateSortie",
                  h.mode_sortie AS "modeSortie", h.motif_admission AS motif, u.libelle_unite AS unite, h.num_lit AS lit
             FROM HOSPITALISATION h
             LEFT JOIN UNITE u ON u.code_unite = h.code_unite
            WHERE h.num_dossier = $1 AND h.date_sortie IS NOT NULL
            ORDER BY h.date_sortie DESC
            LIMIT 1`,
          [dossier],
        );

    const traitement = sejour
      ? await requete(
          `${LIGNES_TRAITEMENT}
            WHERE pr.num_hospitalisation = $3
              AND EXISTS (SELECT 1 FROM HOSPITALISATION h
                           WHERE h.num_hospitalisation = pr.num_hospitalisation AND h.num_dossier = $1)
              AND pr.date_prescription <= $2::date
              AND pr.date_prescription + lp.duree_traitement > $2::date
            ORDER BY pr.date_prescription DESC, m.denomination_medicament`,
          [dossier, jour, sejour.sejour],
        )
      : await requete(
          `${LIGNES_TRAITEMENT}
             JOIN RENDEZ_VOUS r ON r.num_rdv = pr.num_rdv
            WHERE r.num_dossier = $1
              AND pr.date_prescription <= $2::date
              AND pr.date_prescription + lp.duree_traitement > $2::date
            ORDER BY pr.date_prescription DESC, m.denomination_medicament`,
          [dossier, jour],
        );

    const prochainRdv = await premiereLigne(
      `SELECT r.num_rdv AS id, r.date_rdv AS date, r.heure_rdv AS heure, r.motif_rdv AS motif,
              pe.prenom_personnel AS "prenomMedecin", pe.nom_personnel AS "nomMedecin"
         FROM RENDEZ_VOUS r
         JOIN PERSONNEL pe ON pe.matricule = r.matricule
        WHERE r.num_dossier = $1 AND r.statut_rdv = 'planifié'
          AND (r.date_rdv > $2::date OR (r.date_rdv = $2::date AND r.heure_rdv >= LOCALTIME))
        ORDER BY r.date_rdv, r.heure_rdv
        LIMIT 1`,
      [dossier, jour],
    );

    // Équipe en charge : approximation assumée (aucun lien infirmier-patient).
    const equipe = [];
    const medecin = await premiereLigne(
      `SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
              s.libelle_specialite AS specialite
         FROM PERSONNEL pe
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
        WHERE pe.matricule = COALESCE(
                (SELECT pr.matricule FROM PRESCRIPTION pr WHERE pr.num_hospitalisation = $3
                  ORDER BY pr.date_prescription DESC LIMIT 1),
                (SELECT r.matricule FROM RENDEZ_VOUS r
                  WHERE r.num_dossier = $1 AND r.statut_rdv = 'planifié' AND r.date_rdv >= $2::date
                  ORDER BY r.date_rdv, r.heure_rdv LIMIT 1),
                (SELECT r.matricule FROM RENDEZ_VOUS r
                  WHERE r.num_dossier = $1 AND r.statut_rdv = 'honoré'
                  ORDER BY r.date_rdv DESC, r.heure_rdv DESC LIMIT 1))`,
      [dossier, jour, sejour?.sejour ?? null],
    );
    if (medecin) {
      equipe.push({ ...medecin, role: `Médecin${medecin.specialite ? ` · ${medecin.specialite.toLowerCase()}` : ''}` });
    }
    if (sejour?.codeUnite) {
      const unite = await requete(
        `SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
                f.libelle_fonction AS fonction
           FROM PERSONNEL pe
           JOIN FONCTION f ON f.code_fonction = pe.code_fonction
          WHERE pe.compte_actif
            AND ((pe.code_unite = $1 AND f.libelle_fonction = 'infirmier')
                 OR pe.matricule = (SELECT matricule_responsable FROM UNITE WHERE code_unite = $1))
          ORDER BY f.libelle_fonction = 'infirmier' DESC, pe.nom_personnel`,
        [sejour.codeUnite],
      );
      for (const x of unite) {
        if (x.matricule === medecin?.matricule) continue;
        equipe.push({ ...x, role: x.fonction === 'infirmier' ? 'Infirmier' : "Responsable d'unité" });
      }
    }

    const parcours = await requete(
      `SELECT 'rdv' AS type, r.num_rdv AS cle, r.date_rdv AS "date", r.heure_rdv AS heure,
              r.statut_rdv AS statut, r.motif_rdv AS libelle,
              pe.prenom_personnel || ' ' || pe.nom_personnel AS medecin,
              NULL::date AS "dateFin", NULL AS "modeSortie", NULL AS unite, NULL AS lit, NULL AS medicaments
         FROM RENDEZ_VOUS r
         JOIN PERSONNEL pe ON pe.matricule = r.matricule
        WHERE r.num_dossier = $1 AND r.date_rdv <= $2::date
       UNION ALL
       SELECT 'sejour', h.num_hospitalisation, h.date_entree, NULL, NULL, h.motif_admission,
              NULL, h.date_sortie, h.mode_sortie, u.libelle_unite, h.num_lit, NULL
         FROM HOSPITALISATION h
         LEFT JOIN UNITE u ON u.code_unite = h.code_unite
        WHERE h.num_dossier = $1 AND h.date_entree <= $2::date
       UNION ALL
       SELECT 'ordonnance', pr.num_prescription, pr.date_prescription, NULL, NULL, NULL,
              pe.prenom_personnel || ' ' || pe.nom_personnel, NULL, NULL, NULL, NULL,
              (SELECT string_agg(m.denomination_medicament || ' ' || m.dosage_unitaire, ' · '
                                 ORDER BY m.denomination_medicament)
                 FROM LIGNE_PRESCRIPTION lp
                 JOIN MEDICAMENT m ON m.code_medicament = lp.code_medicament
                WHERE lp.num_prescription = pr.num_prescription)
         FROM PRESCRIPTION pr
         JOIN PERSONNEL pe           ON pe.matricule = pr.matricule
         LEFT JOIN RENDEZ_VOUS r     ON r.num_rdv = pr.num_rdv
         LEFT JOIN HOSPITALISATION h ON h.num_hospitalisation = pr.num_hospitalisation
        WHERE COALESCE(r.num_dossier, h.num_dossier) = $1 AND pr.date_prescription <= $2::date
        ORDER BY "date" DESC, heure DESC NULLS LAST, cle DESC`,
      [dossier, jour],
    );

    const { numSecu, ...reste } = p;
    res.json({
      jour,
      patient: { ...reste, numSecu: secuLisible(numSecu), departement: departement(p.codeInsee) },
      sejour: sejour ? { ...sejour, dureeMoyenne } : null,
      dernierSejour,
      traitement,
      prochainRdv,
      equipe,
      parcours,
      peutModifier: req.session.utilisateur.role === SECRETAIRE,
    });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Ordonnance imprimable : soignants, ou le patient pour les siennes
// ---------------------------------------------------------------------
routeur.get('/ordonnances/:numero', exigerRole(...SOIGNANTS, 'patient'), async (req, res, next) => {
  try {
    const o = await premiereLigne(
      `SELECT pr.num_prescription AS numero, pr.date_prescription AS date,
              pr.observations_prescription AS observations,
              pe.prenom_personnel AS "prenomMedecin", pe.nom_personnel AS "nomMedecin",
              pe.telephone_pro AS "telephoneMedecin", s.libelle_specialite AS specialite,
              u.libelle_unite AS unite, u.batiment, u.etage, u.telephone_unite AS "telephoneUnite",
              pa.num_dossier AS dossier, pa.prenom_patient AS prenom, pa.nom_patient AS nom,
              pa.date_naissance AS "dateNaissance", pa.sexe
         FROM PRESCRIPTION pr
         JOIN PERSONNEL pe           ON pe.matricule = pr.matricule
         LEFT JOIN SPECIALITE s      ON s.code_specialite = pe.code_specialite
         LEFT JOIN UNITE u           ON u.code_unite = pe.code_unite
         LEFT JOIN RENDEZ_VOUS r     ON r.num_rdv = pr.num_rdv
         LEFT JOIN HOSPITALISATION h ON h.num_hospitalisation = pr.num_hospitalisation
         JOIN PATIENT pa             ON pa.num_dossier = COALESCE(r.num_dossier, h.num_dossier)
        WHERE pr.num_prescription = $1`,
      [req.params.numero],
    );
    const u = req.session.utilisateur;
    // Un patient ne voit que ses propres ordonnances ; même réponse qu'un
    // numéro inexistant, pour ne rien révéler.
    if (!o || (u.role === 'patient' && o.dossier !== u.identifiant)) {
      return res.status(404).json({ message: 'Cette ordonnance est introuvable.' });
    }
    const lignes = await requete(
      `SELECT m.denomination_medicament AS denomination, m.dosage_unitaire AS dosage,
              m.forme_galenique AS forme, lp.posologie, lp.duree_traitement AS duree,
              lp.quantite_prescrite AS quantite
         FROM LIGNE_PRESCRIPTION lp
         JOIN MEDICAMENT m ON m.code_medicament = lp.code_medicament
        WHERE lp.num_prescription = $1
        ORDER BY m.denomination_medicament`,
      [req.params.numero],
    );
    res.json({ ordonnance: { ...o, lignes } });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Fiche patient : lecture pour modification (secrétaire)
// ---------------------------------------------------------------------
routeur.get('/patients/:dossier/fiche', exigerRole(SECRETAIRE), async (req, res, next) => {
  try {
    const p = await identite(req.params.dossier);
    if (!p) return res.status(404).json({ message: 'Ce dossier patient est introuvable.' });
    res.json({ fiche: { ...p, departement: departement(p.codeInsee) } });
  } catch (err) {
    next(err);
  }
});

/** Mot de passe provisoire lisible (sans 0/O ni 1/l), à remettre au patient. */
function motDePasseProvisoire() {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const octets = crypto.randomBytes(14);
  return Array.from(octets, (o) => alphabet[o % alphabet.length]).join('');
}

/** Insère un patient ; le numéro de dossier est attribué ici, sous verrou. */
async function creerPatient(v, { motDePasse = null, compteActif = false }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE PATIENT IN SHARE ROW EXCLUSIVE MODE');
    const { rows } = await client.query(
      `SELECT 'PAT' || LPAD((COALESCE(MAX(SUBSTRING(num_dossier FROM 4)::int), 0) + 1)::text, 4, '0') AS dossier
         FROM PATIENT WHERE num_dossier ~ '^PAT[0-9]+$'`,
    );
    const dossier = rows[0].dossier;
    await client.query(
      `INSERT INTO PATIENT (num_dossier, num_secu, nom_patient, prenom_patient, date_naissance, sexe,
                            numero_voie, libelle_voie, telephone_patient, email_patient,
                            date_creation_dossier, nom_contact_urgence, telephone_contact_urgence,
                            mot_de_passe, compte_actif, code_insee)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        dossier, v.numSecu, v.nom, v.prenom, v.dateNaissance, v.sexe,
        v.numeroVoie, v.libelleVoie, v.telephone, v.email || null,
        aujourdhui(), v.contactUrgence || null, v.telephoneUrgence || null,
        motDePasse, compteActif, v.codeInsee,
      ],
    );
    await client.query('COMMIT');
    return dossier;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function secuExistante(numSecu, dossierExclu = null) {
  return premiereLigne('SELECT num_dossier AS dossier FROM PATIENT WHERE num_secu = $1 AND num_dossier IS DISTINCT FROM $2', [
    numSecu,
    dossierExclu,
  ]);
}

// Création par la secrétaire
routeur.post('/patients', exigerRole(SECRETAIRE), async (req, res, next) => {
  try {
    const { valeurs: v, erreurs } = await validerFiche(req.body, { aujourdhui: aujourdhui() });
    const espace = req.body?.espaceEnLigne === true;
    if (espace && !v.email) erreurs.email = "L'adresse e-mail est nécessaire pour ouvrir l'espace en ligne.";
    if (Object.keys(erreurs).length) return res.status(400).json({ message: 'Certains champs sont à corriger.', erreurs });

    const doublon = await secuExistante(v.numSecu);
    if (doublon) {
      return res.status(409).json({
        message: `Un dossier existe déjà pour ce numéro de sécurité sociale (dossier ${doublon.dossier}).`,
        erreurs: { numSecu: `Déjà enregistré : dossier ${doublon.dossier}.` },
        dossier: doublon.dossier,
      });
    }

    const provisoire = espace ? motDePasseProvisoire() : null;
    const dossier = await creerPatient(v, {
      motDePasse: provisoire ? await bcrypt.hash(provisoire, 10) : null,
      compteActif: espace,
    });
    res.status(201).json({ message: `La fiche est enregistrée : dossier ${dossier}.`, dossier, motDePasseProvisoire: provisoire });
  } catch (err) {
    next(err);
  }
});

// Modification par la secrétaire
routeur.patch('/patients/:dossier', exigerRole(SECRETAIRE), async (req, res, next) => {
  try {
    const dossier = req.params.dossier;
    const actuel = await identite(dossier);
    if (!actuel) return res.status(404).json({ message: 'Ce dossier patient est introuvable.' });

    const { valeurs: v, erreurs } = await validerFiche(req.body, { aujourdhui: aujourdhui(), dossier });
    const espace = req.body?.espaceEnLigne === true;
    if (espace && !v.email) erreurs.email = "L'adresse e-mail est nécessaire pour l'espace en ligne.";
    if (Object.keys(erreurs).length) return res.status(400).json({ message: 'Certains champs sont à corriger.', erreurs });

    const doublon = await secuExistante(v.numSecu, dossier);
    if (doublon) {
      return res.status(409).json({
        message: `Ce numéro de sécurité sociale appartient déjà au dossier ${doublon.dossier}.`,
        erreurs: { numSecu: `Déjà enregistré : dossier ${doublon.dossier}.` },
      });
    }

    // Compte actif = adresse + mot de passe (contrainte ck_patient_compte).
    // À chaque ouverture de l'espace, un mot de passe provisoire est créé
    // pour être remis au patient (le schéma n'a ni jeton d'invitation ni
    // obligation de changer le mot de passe).
    const provisoire = espace && !actuel.compteActif ? motDePasseProvisoire() : null;
    await pool.query(
      `UPDATE PATIENT
          SET num_secu = $2, nom_patient = $3, prenom_patient = $4, date_naissance = $5, sexe = $6,
              numero_voie = $7, libelle_voie = $8, telephone_patient = $9, email_patient = $10,
              nom_contact_urgence = $11, telephone_contact_urgence = $12, code_insee = $13,
              compte_actif = $14,
              mot_de_passe = COALESCE($15, mot_de_passe)
        WHERE num_dossier = $1`,
      [
        dossier, v.numSecu, v.nom, v.prenom, v.dateNaissance, v.sexe,
        v.numeroVoie, v.libelleVoie, v.telephone, v.email || null,
        v.contactUrgence || null, v.telephoneUrgence || null, v.codeInsee,
        espace, provisoire ? await bcrypt.hash(provisoire, 10) : null,
      ],
    );
    res.json({ message: 'La fiche est mise à jour.', dossier, motDePasseProvisoire: provisoire });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Inscription en ligne (publique). Limite simple par adresse IP.
// ---------------------------------------------------------------------
const tentatives = new Map();
function limiter(req, res, next) {
  const maintenant = Date.now();
  const cle = req.ip;
  const t = (tentatives.get(cle) ?? []).filter((x) => maintenant - x < 15 * 60 * 1000);
  if (t.length >= 10) {
    return res.status(429).json({ message: 'Trop de tentatives. Réessayez dans quelques minutes.' });
  }
  t.push(maintenant);
  tentatives.set(cle, t);
  next();
}

routeur.post('/inscription', limiter, async (req, res, next) => {
  try {
    if (req.session.utilisateur) return res.status(409).json({ message: 'Vous êtes déjà connecté.' });
    const { valeurs: v, erreurs } = await validerFiche(req.body, { aujourdhui: aujourdhui(), emailObligatoire: true });
    const mdp = typeof req.body?.motDePasse === 'string' ? req.body.motDePasse : '';
    const confirmation = typeof req.body?.confirmation === 'string' ? req.body.confirmation : '';
    if (mdp.length < MDP_MIN) erreurs.motDePasse = `${MDP_MIN} caractères au minimum.`;
    else if (mdp.length > 72) erreurs.motDePasse = '72 caractères au maximum.';
    if (confirmation !== mdp) erreurs.confirmation = 'Les deux mots de passe ne sont pas identiques.';
    if (Object.keys(erreurs).length) return res.status(400).json({ message: 'Certains champs sont à corriger.', erreurs });

    // Un dossier existe déjà (patient déjà suivi) : on ne dit pas lequel.
    if (await secuExistante(v.numSecu)) {
      return res.status(409).json({
        message:
          "Un dossier existe déjà avec ces informations. Si vous êtes déjà suivi à l'hôpital, adressez-vous à l'accueil pour ouvrir votre espace.",
      });
    }

    const dossier = await creerPatient(v, { motDePasse: await bcrypt.hash(mdp, 10), compteActif: true });
    const utilisateur = {
      typeCompte: 'patient',
      identifiant: dossier,
      nom: `${v.prenom} ${v.nom}`,
      role: 'patient',
      codeUnite: null,
    };
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.utilisateur = utilisateur;
      req.session.save((err2) => {
        if (err2) return next(err2);
        res.status(201).json({ message: 'Votre espace est créé. Bienvenue !', utilisateur });
      });
    });
  } catch (err) {
    next(err);
  }
});

export default routeur;
