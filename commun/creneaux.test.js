// Tests du calcul des créneaux libres. Lancement : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  creneauxLibres,
  decouper,
  disponibilitesDuMois,
  estJourFerie,
  estJourOuvre,
  joursDeLaSemaine,
  lundiDe,
  grilleDuJour,
  versHeure,
  versMinutes,
} from './creneaux.js';

// Repères : le vendredi 18 décembre 2026 est « aujourd'hui » ;
// le lundi 21 et le mardi 22 sont des jours ouvrés à venir.
const AUJOURDHUI = '2026-12-18';
const LUNDI = '2026-12-21';
const heures = (liste) => liste.map(versHeure);
const libres = (rendezVous, date = LUNDI, maintenant = 0) =>
  heures(creneauxLibres({ date, rendezVous, aujourdhui: AUJOURDHUI, maintenant }));

test('conversions d’heures', () => {
  assert.equal(versMinutes('09:30'), 570);
  assert.equal(versMinutes('09:30:00'), 570);
  assert.equal(versHeure(570), '09:30');
  assert.equal(versHeure(990), '16:30');
});

test('une journée vide compte 16 créneaux, de 9 h 00 à 16 h 30', () => {
  const l = libres([]);
  assert.equal(l.length, 16);
  assert.equal(l[0], '09:00');
  assert.equal(l.at(-1), '16:30');
  assert.deepEqual(grilleDuJour().map(versHeure), l);
});

test('un rendez-vous de 30 minutes retire un seul créneau', () => {
  const l = libres([{ heure: '10:00', duree: 30, statut: 'planifié' }]);
  assert.ok(!l.includes('10:00'));
  assert.ok(l.includes('09:30') && l.includes('10:30'));
  assert.equal(l.length, 15);
});

test('un rendez-vous de 45 minutes bloque deux créneaux', () => {
  const l = libres([{ heure: '10:00', duree: 45, statut: 'planifié' }]);
  assert.ok(!l.includes('10:00') && !l.includes('10:30'));
  assert.ok(l.includes('11:00'));
  assert.equal(l.length, 14);
});

test('un rendez-vous de 20 minutes ne bloque que son créneau', () => {
  const l = libres([{ heure: '16:00', duree: 20, statut: 'honoré' }]);
  assert.ok(!l.includes('16:00'));
  assert.ok(l.includes('16:30'));
});

test('un rendez-vous hors grille bloque les deux créneaux qu’il chevauche', () => {
  const l = libres([{ heure: '10:15', duree: 30, statut: 'planifié' }]);
  assert.ok(!l.includes('10:00') && !l.includes('10:30'));
  assert.ok(l.includes('09:30') && l.includes('11:00'));
});

test('un rendez-vous commencé avant l’ouverture bloque 9 h 00', () => {
  const l = libres([{ heure: '08:30', duree: 60, statut: 'planifié' }]);
  assert.equal(l[0], '09:30');
});

test('honoré et planifié occupent le créneau, annulé le libère', () => {
  const l = libres([
    { heure: '09:00', duree: 30, statut: 'honoré' },
    { heure: '14:00', duree: 60, statut: 'annulé' },
  ]);
  assert.ok(!l.includes('09:00'));
  // 14 h 30 redevient libre : l'annulation a rendu le temps.
  assert.ok(l.includes('14:30'));
});

test('l’heure de début d’un rendez-vous annulé reste indisponible (contrainte d’unicité)', () => {
  const l = libres([{ heure: '11:00', duree: 30, statut: 'annulé' }]);
  assert.ok(!l.includes('11:00'));
  assert.equal(l.length, 15);
});

test('un jour passé, un samedi ou un dimanche n’ont aucun créneau', () => {
  assert.deepEqual(libres([], '2026-12-17'), []);
  assert.deepEqual(libres([], '2026-12-19'), []);
  assert.deepEqual(libres([], '2026-12-20'), []);
  assert.equal(estJourOuvre('2026-12-18'), true);
  assert.equal(estJourOuvre('2026-12-19'), false);
});

test('aujourd’hui, seuls les créneaux pas encore commencés restent', () => {
  assert.equal(libres([], AUJOURDHUI, versMinutes('10:10'))[0], '10:30');
  // À 10 h 00 pile, le créneau de 10 h 00 commence : il n'est plus proposé.
  assert.equal(libres([], AUJOURDHUI, versMinutes('10:00'))[0], '10:30');
  assert.deepEqual(libres([], AUJOURDHUI, versMinutes('17:00')), []);
});

test('les créneaux du mois sont calculés à partir d’une seule liste', () => {
  const dispo = disponibilitesDuMois({
    mois: '2026-12',
    aujourdhui: AUJOURDHUI,
    maintenant: versMinutes('12:05'),
    rendezVous: [
      { date: LUNDI, heure: '09:00', duree: 240, statut: 'planifié' },
      { date: LUNDI, heure: '13:00', duree: 240, statut: 'planifié' },
      { date: '2026-12-22', heure: '10:00', duree: 45, statut: 'planifié' },
    ],
  });
  // Jours passés et week-ends absents ; le lundi 21, complet, aussi.
  assert.equal(dispo['2026-12-17'], undefined);
  assert.equal(dispo['2026-12-19'], undefined);
  assert.equal(dispo[LUNDI], undefined);
  // Aujourd'hui après 12 h 05 : de 12 h 30 à 16 h 30.
  assert.deepEqual(heures(dispo[AUJOURDHUI]), ['12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30']);
  // Le rendez-vous du 22 ne déborde pas sur les autres jours.
  assert.equal(dispo['2026-12-22'].length, 14);
  assert.equal(dispo['2026-12-23'].length, 16);
  // Jours gardant au moins un créneau, dans l'ordre.
  // Le 25 décembre (Noël) est férié : aucun créneau.
  assert.deepEqual(Object.keys(dispo), ['2026-12-18', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
});

test('jour férié : aucun créneau, même sans rendez-vous', () => {
  assert.equal(estJourFerie('2026-12-25'), true);
  assert.equal(estJourOuvre('2026-12-25'), false);
  assert.deepEqual(creneauxLibres({ date: '2026-12-25', rendezVous: [], aujourdhui: AUJOURDHUI, maintenant: 0 }), []);
});

test('semaine : lundi et cinq jours, à cheval sur deux mois', () => {
  assert.equal(lundiDe('2026-12-25'), '2026-12-21');
  assert.equal(lundiDe('2026-12-21'), '2026-12-21');
  assert.equal(lundiDe('2026-12-27'), '2026-12-21');
  assert.deepEqual(joursDeLaSemaine('2026-12-28'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
});

test('matin avant midi, après-midi à partir de midi', () => {
  const { matin, apresMidi } = decouper([540, 690, 720, 990]);
  assert.deepEqual(heures(matin), ['09:00', '11:30']);
  assert.deepEqual(heures(apresMidi), ['12:00', '16:30']);
});
