// Transaction d'enregistrement d'une ordonnance, testée contre la base de
// développement (lancer d'abord « npm run dev » ou « npm run base »).
// Lancement : npm run test:base
// Chaque cas d'échec vérifie que RIEN n'a été écrit : ni la PRESCRIPTION,
// ni une partie de ses lignes. Le cas réussi supprime ce qu'il a créé.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { enregistrerOrdonnance, RefusOrdonnance, validerLignes } from '../src/ordonnance.js';

const MEDECIN = 'P001'; // Dr Claire Martin
const INFIRMIER = 'P002'; // Karim Benali
const SEJOUR = { type: 'sejour', id: 'HOS0001' }; // Robert Garnier, séjour en cours
const DOSSIER = 'PAT0002';

async function compter() {
  const { rows } = await pool.query(
    `SELECT (SELECT COUNT(*) FROM PRESCRIPTION) AS prescriptions,
            (SELECT COUNT(*) FROM LIGNE_PRESCRIPTION) AS lignes`,
  );
  return rows[0];
}

/** Lance l'enregistrement, attend un échec, vérifie que la base n'a pas bougé. */
async function echoueSansRienEcrire(donnees, verifier) {
  const avant = await compter();
  await assert.rejects(() => enregistrerOrdonnance(donnees), verifier);
  assert.deepEqual(await compter(), avant, 'la base ne doit pas avoir changé');
}

after(() => pool.end());

test('échec en 2e ligne (même médicament deux fois) : rien n’est enregistré', async () => {
  await echoueSansRienEcrire(
    {
      matricule: MEDECIN,
      dossier: DOSSIER,
      contexte: SEJOUR,
      lignes: [
        { medicament: 'CLOP75', posologie: '1 comprimé le matin', duree: 30, quantite: 30 },
        { medicament: 'CLOP75', posologie: '1 comprimé le soir', duree: 30, quantite: 30 },
      ],
    },
    (err) => err.code === '23505' && err.constraint === 'pk_ligne_prescription',
  );
});

test('échec en 3e ligne (médicament absent du référentiel) : rien n’est enregistré', async () => {
  await echoueSansRienEcrire(
    {
      matricule: MEDECIN,
      dossier: DOSSIER,
      contexte: SEJOUR,
      lignes: [
        { medicament: 'CLOP75', posologie: '1 comprimé le matin', duree: 30, quantite: 30 },
        { medicament: 'BISO25', posologie: '1 comprimé le soir', duree: 14, quantite: 14 },
        { medicament: 'INCONNU', posologie: '1 sachet', duree: 5, quantite: 5 },
      ],
    },
    (err) => err.code === '23503' && err.constraint === 'fk_ligne_medicament',
  );
});

test('échec : un infirmier ne prescrit pas, même en appelant la fonction', async () => {
  await echoueSansRienEcrire(
    { matricule: INFIRMIER, dossier: DOSSIER, contexte: SEJOUR, lignes: [{ medicament: 'PARA1000', posologie: '1 comprimé', duree: 3, quantite: 6 }] },
    (err) => err instanceof RefusOrdonnance && err.statut === 403,
  );
});

test('échec : un rendez-vous annulé ou le séjour d’un autre patient ne servent pas de contexte', async () => {
  const ligne = [{ medicament: 'PARA1000', posologie: '1 comprimé', duree: 3, quantite: 6 }];
  await echoueSansRienEcrire(
    { matricule: MEDECIN, dossier: 'PAT0006', contexte: { type: 'rdv', id: 'RDV0004' }, lignes: ligne },
    (err) => err instanceof RefusOrdonnance && err.statut === 409,
  );
  await echoueSansRienEcrire(
    { matricule: MEDECIN, dossier: 'PAT0001', contexte: SEJOUR, lignes: ligne },
    (err) => err instanceof RefusOrdonnance && err.statut === 409,
  );
});

test('les lignes sont validées avant la base : au moins une, entiers strictement positifs', () => {
  assert.throws(() => validerLignes([]), RefusOrdonnance);
  assert.throws(() => validerLignes([{ medicament: 'PARA500', posologie: 'x', duree: 0, quantite: 1 }]), RefusOrdonnance);
  assert.throws(() => validerLignes([{ medicament: 'PARA500', posologie: 'x', duree: 2.5, quantite: 1 }]), RefusOrdonnance);
  assert.throws(() => validerLignes([{ medicament: 'PARA500', posologie: 'x', duree: 3, quantite: 40000 }]), RefusOrdonnance);
  assert.throws(() => validerLignes([{ medicament: 'PARA500', posologie: '  ', duree: 3, quantite: 1 }]), RefusOrdonnance);
  assert.deepEqual(validerLignes([{ medicament: ' PARA500 ', posologie: ' 1 cp ', duree: '3', quantite: 6 }]), [
    { medicament: 'PARA500', posologie: '1 cp', duree: 3, quantite: 6 },
  ]);
});

test('succès : la prescription et ses deux lignes, datées par le serveur', async () => {
  const avant = await compter();
  const numero = await enregistrerOrdonnance({
    matricule: MEDECIN,
    dossier: DOSSIER,
    contexte: SEJOUR,
    lignes: [
      { medicament: 'CLOP75', posologie: '1 comprimé le matin', duree: 30, quantite: 30 },
      { medicament: 'BISO25', posologie: '1 comprimé le soir', duree: 14, quantite: 14 },
    ],
  });
  try {
    const apres = await compter();
    assert.equal(apres.prescriptions, avant.prescriptions + 1);
    assert.equal(apres.lignes, avant.lignes + 2);
    const { rows } = await pool.query(
      `SELECT matricule, num_hospitalisation, num_rdv, date_prescription = CURRENT_DATE AS "duJour"
         FROM PRESCRIPTION WHERE num_prescription = $1`,
      [numero],
    );
    assert.deepEqual(rows[0], { matricule: MEDECIN, num_hospitalisation: 'HOS0001', num_rdv: null, duJour: true });
  } finally {
    await pool.query('DELETE FROM PRESCRIPTION WHERE num_prescription = $1', [numero]);
  }
});
