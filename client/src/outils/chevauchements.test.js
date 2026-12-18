// Partage de la largeur entre rendez-vous qui se chevauchent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { disposer, ramener } from './chevauchements.js';

const r = (id, heure, duree) => ({ id, heure, duree });

test('sans chevauchement : toute la largeur', () => {
  const p = disposer([r('a', '09:00', 30), r('b', '09:30', 30)]);
  assert.deepEqual(p.get('a'), { voie: 0, voies: 1 });
  assert.deepEqual(p.get('b'), { voie: 0, voies: 1 });
});

test('deux rendez-vous qui se chevauchent : deux moitiés', () => {
  const p = disposer([r('b', '09:30', 30), r('a', '09:00', 45)]);
  assert.deepEqual(p.get('a'), { voie: 0, voies: 2 });
  assert.deepEqual(p.get('b'), { voie: 1, voies: 2 });
});

test('chaîne : une voie libérée est réutilisée, la grappe garde deux voies', () => {
  const p = disposer([r('a', '09:00', 60), r('b', '09:30', 30), r('c', '10:00', 30), r('d', '11:00', 30)]);
  assert.deepEqual(p.get('a'), { voie: 0, voies: 2 });
  assert.deepEqual(p.get('b'), { voie: 1, voies: 2 });
  // c commence quand a se termine : nouvelle grappe, pleine largeur.
  assert.deepEqual(p.get('c'), { voie: 0, voies: 1 });
  assert.deepEqual(p.get('d'), { voie: 0, voies: 1 });
});

test('trois en même temps : trois tiers', () => {
  const p = disposer([r('a', '14:00', 60), r('b', '14:00', 30), r('c', '14:15', 30)]);
  assert.equal(new Set([...p.values()].map((x) => x.voie)).size, 3);
  assert.ok([...p.values()].every((x) => x.voies === 3));
});

test('hors plage : ramené au bord, jamais au-dessus ni en dessous', () => {
  assert.deepEqual(ramener(510, 30, 540, 1080, 30), [540, 570]); // 8 h 30 -> haut de la grille
  assert.deepEqual(ramener(1065, 45, 540, 1080, 30), [1050, 1080]); // 17 h 45 + 45 min -> bas
  assert.deepEqual(ramener(600, 45, 540, 1080, 30), [600, 645]); // dans la plage : inchangé
});

test('disposer suit l’intervalle affiché', () => {
  const p = disposer([r('a', '08:30', 30), r('b', '09:00', 30)], (x) => ramener(Number(x.heure.slice(0, 2)) * 60 + Number(x.heure.slice(3)), x.duree, 540, 1080, 30));
  assert.equal(p.get('a').voies, 2);
});
