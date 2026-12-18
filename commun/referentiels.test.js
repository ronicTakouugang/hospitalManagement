// Validation partagée des référentiels (navigateur et serveur).
import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERENTIELS, validerEntree } from './referentiels.js';

const { villes, medicaments, specialites, fonctions } = REFERENTIELS;

test('ville : code INSEE saisi à la création, Corse acceptée', () => {
  assert.deepEqual(validerEntree(villes, { code: '2a004', libelle: 'Ajaccio', codePostal: '20000' }, { creation: true }).erreurs, {});
  const { erreurs } = validerEntree(villes, { code: '9300', libelle: 'X', codePostal: '936' }, { creation: true });
  assert.ok(erreurs.code && erreurs.codePostal);
});

test('ville : en modification, le code ne se valide ni ne se transmet', () => {
  const { valeurs, erreurs } = validerEntree(villes, { code: 'ZZZ', libelle: 'Montreuil', codePostal: '93100' }, { creation: false });
  assert.deepEqual(erreurs, {});
  assert.equal(valeurs.code, undefined);
});

test('médicament : forme limitée aux valeurs du schéma', () => {
  const ok = validerEntree(medicaments, { denomination: 'Ibuprofène', dosage: '400 mg', forme: 'comprimé' }, { creation: true });
  assert.deepEqual(ok.erreurs, {});
  const ko = validerEntree(medicaments, { denomination: 'Ibuprofène', dosage: '400 mg', forme: 'comprimé effervescent' }, { creation: true });
  assert.ok(ko.erreurs.forme);
});

test('codes générés sur le modèle du jeu d’essai', () => {
  assert.equal(medicaments.code.base({ denomination: 'Paracétamol', dosage: '500 mg' }), 'PARA500');
  assert.equal(specialites.code.base({ libelle: 'Médecine générale' }), 'MEDE');
});

test('longueurs et espaces', () => {
  const { valeurs, erreurs } = validerEntree(specialites, { libelle: '  Neuro   logie ' }, { creation: true });
  assert.equal(valeurs.libelle, 'Neuro logie');
  assert.deepEqual(erreurs, {});
  assert.ok(validerEntree(specialites, { libelle: 'x'.repeat(81) }, { creation: true }).erreurs.libelle);
  assert.ok(validerEntree(specialites, { libelle: '123' }, { creation: true }).erreurs.libelle);
});

test('fonction : libellé non modifiable, rien à valider', () => {
  assert.deepEqual(validerEntree(fonctions, { libelle: 'chirurgien' }, { creation: false }), { valeurs: {}, erreurs: {} });
  assert.equal(fonctions.ajout, false);
});
