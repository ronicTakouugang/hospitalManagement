// Règles de saisie des unités et des lits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chambreDe, prochainNumero, tauxOccupation, validerLit, validerUnite } from './unites.js';

test('chambre déduite du numéro de lit', () => {
  assert.equal(chambreDe('203-B'), '203');
  assert.equal(chambreDe('101-A'), '101');
});

test('prochain numéro libre dans une chambre', () => {
  assert.equal(prochainNumero('203', ['203-A', '203-B']), '203-C');
  assert.equal(prochainNumero('204', ['203-A']), '204-A');
  assert.equal(prochainNumero('201', ['201-A', '201-C']), '201-B');
});

test('lit : forme, chambre, unicité, type', () => {
  const ok = validerLit({ chambre: '203', numero: '203-c', type: 'standard' }, ['203-A']);
  assert.deepEqual(ok.erreurs, {});
  assert.equal(ok.valeurs.numero, '203-C');
  assert.equal(ok.valeurs.disponible, true);

  assert.ok(validerLit({ chambre: '203', numero: '203-A', type: 'standard' }, ['203-A']).erreurs.numero.includes('existe déjà'));
  assert.ok(validerLit({ chambre: '203', numero: '204-A', type: 'standard' }).erreurs.numero.includes('203-'));
  assert.ok(validerLit({ chambre: '203', numero: '203 A', type: 'standard' }).erreurs.numero);
  assert.ok(validerLit({ chambre: '203', numero: '203-A', type: 'suite' }).erreurs.type);
  assert.ok(validerLit({ chambre: '', numero: '', type: '' }).erreurs.chambre);
  assert.equal(validerLit({ chambre: '203', numero: '203-A', type: 'standard', disponible: false }).valeurs.disponible, false);
});

test('unité : champs obligatoires, étage, code à la création seulement', () => {
  const base = { libelle: ' Gériatrie ', batiment: 'Bâtiment C', etage: '2' };
  assert.deepEqual(validerUnite(base).erreurs, {});
  assert.equal(validerUnite(base).valeurs.etage, 2);
  assert.equal(validerUnite({ ...base, etage: '0' }).valeurs.etage, 0);
  assert.ok(validerUnite({ ...base, etage: 'deux' }).erreurs.etage);
  assert.ok(validerUnite({ ...base, etage: '40' }).erreurs.etage);
  assert.ok(validerUnite({ ...base, libelle: '' }).erreurs.libelle);
  assert.ok(validerUnite({ ...base, telephone: 'abc' }).erreurs.telephone);

  const creation = validerUnite({ ...base, code: 'geria' }, { creation: true });
  assert.equal(creation.valeurs.code, 'GERIA');
  assert.ok(creation.erreurs.responsable);
  assert.ok(validerUnite({ ...base, code: '1X', responsable: 'P013' }, { creation: true }).erreurs.code);
});

test("taux d'occupation", () => {
  assert.equal(tauxOccupation({ occupes: 3, lits: 6 }), 0.5);
  assert.equal(tauxOccupation({ occupes: 0, lits: 0 }), 0);
});
