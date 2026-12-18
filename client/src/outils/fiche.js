// Contrôles de la fiche patient côté interface. Ils servent à lister, en
// direct, ce qu'il manque : le serveur refait toute la validation.

export function chiffres(t) {
  return String(t ?? '').replace(/[\s.-]/g, '');
}

/** 10 chiffres, ou +33 suivi de 9 chiffres. */
export function telephoneValide(t) {
  return /^0\d{9}$/.test(chiffres(t).replace(/^\+33/, '0'));
}

export function emailValide(t) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(t ?? '').trim());
}

/** Numéro de sécurité sociale : 13 caractères et une clé de 2 chiffres
 *  (97 - numéro modulo 97 ; 2A et 2B valent 19 et 18). */
export function secuValide(t) {
  const s = String(t ?? '').replace(/\s/g, '').toUpperCase();
  if (!/^[1-8]\d{4}(\d{2}|2A|2B)\d{6}\d{2}$/.test(s)) return false;
  const corps = BigInt(s.slice(0, 13).replace('2A', '19').replace('2B', '18'));
  return Number(s.slice(13)) === Number(97n - (corps % 97n));
}

export function dateNaissanceValide(t, aujourdhui) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t ?? '')) return false;
  return t >= '1900-01-01' && t <= aujourdhui;
}

/** Date du jour « AAAA-MM-JJ », heure de Paris. */
export function aujourdhuiParis() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}
