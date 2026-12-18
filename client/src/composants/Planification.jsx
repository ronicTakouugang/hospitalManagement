// Primitives de la prise de rendez-vous : étape d'accordéon, calendrier de
// disponibilité, grille de créneaux. Valeurs visuelles : jetons uniquement
// (tokens.css) ; états du calendrier et des créneaux dans etats.css.
import { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Bouton, Icone } from './Ui.jsx';
import { apparitionPanneau, jetons } from '../outils/mouvement.js';
import { heureDepuisMinutes, jourComplet, majusculeInitiale } from '../outils/format.js';
import { decouper } from '../../../commun/creneaux.js';

// ---------------------------------------------------------------------
// Étape d'accordéon
// ---------------------------------------------------------------------
function Numero({ n, plein = false }) {
  return (
    <span
      className={`flex size-avatar-xs shrink-0 items-center justify-center rounded-pastille text-12 font-semibold ${
        plein ? 'bg-accent-deep text-on-accent' : 'border border-line-strong bg-surface text-muted'
      }`}
      aria-hidden="true"
    >
      {n}
    </span>
  );
}

/**
 * Une étape d'un parcours en accordéon.
 *  - « faite » : repliée en une ligne (coche, libellé, valeur, « Modifier ») ;
 *  - « courante » : ouverte et encadrée ; `refTitre` reçoit le titre, pour y
 *    ramener le focus quand l'étape s'ouvre ;
 *  - « avenir » : grisée et fermée.
 */
export function EtapeAccordeon({ numero, titre, sousTitre, etat, resume, avant, onModifier, libelleModifier, refTitre, children }) {
  const id = useId();
  const reduit = useReducedMotion();

  if (etat === 'faite') {
    return (
      <section aria-labelledby={id} className="flex items-center gap-4 rounded-panneau border border-line bg-surface px-6 py-3">
        <span className="flex size-avatar-sm shrink-0 items-center justify-center rounded-pastille bg-succes-fond text-succes" aria-hidden="true">
          <Icone nom="coche" taille="sm" />
        </span>
        {avant}
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-13 text-muted">
            {titre}
            <span className="sr-only"> (étape {numero}, terminée)</span>
          </h2>
          <p className="truncate text-16 font-semibold text-ink">{resume}</p>
        </div>
        <Bouton variante="fantome" onClick={onModifier} aria-label={libelleModifier ?? `Modifier : ${titre}`}>
          Modifier
        </Bouton>
      </section>
    );
  }

  if (etat === 'courante') {
    return (
      <motion.section aria-labelledby={id} className="rounded-panneau border border-accent bg-surface p-6" {...apparitionPanneau(reduit)}>
        <div className="flex items-start gap-3">
          <Numero n={numero} plein />
          <div className="min-w-0">
            <h2 id={id} ref={refTitre} tabIndex={-1} className="text-16 font-semibold text-ink">
              {titre}
            </h2>
            {sousTitre && <p className="text-13 text-muted">{sousTitre}</p>}
          </div>
        </div>
        <div className="mt-5">{children}</div>
      </motion.section>
    );
  }

  return (
    <section aria-labelledby={id} className="flex items-center gap-3 rounded-panneau border border-line bg-sunken px-6 py-3">
      <Numero n={numero} />
      <div className="min-w-0">
        <h2 id={id} className="text-16 font-semibold text-muted">
          {titre}
          <span className="sr-only"> (étape {numero}, à venir)</span>
        </h2>
        {sousTitre && <p className="text-13 text-muted">{sousTitre}</p>}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------
// Calendrier de disponibilité
// ---------------------------------------------------------------------
const JOURS_SEMAINE = [
  ['L', 'lundi'],
  ['M', 'mardi'],
  ['M', 'mercredi'],
  ['J', 'jeudi'],
  ['V', 'vendredi'],
  ['S', 'samedi'],
  ['D', 'dimanche'],
];

const deux = (n) => String(n).padStart(2, '0');
const versUtc = (date) => {
  const [a, m, j] = date.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j));
};
const versTexte = (d) => `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}-${deux(d.getUTCDate())}`;

/** « 2026-12 » + n mois. */
export function decalerMois(mois, n) {
  const [a, m] = mois.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${deux(d.getUTCMonth() + 1)}`;
}
function joursDansMois(mois) {
  const [a, m] = mois.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}
function ajouterJours(date, n) {
  const d = versUtc(date);
  d.setUTCDate(d.getUTCDate() + n);
  return versTexte(d);
}
/** 0 pour lundi … 6 pour dimanche. */
function rangDansSemaine(date) {
  return (versUtc(date).getUTCDay() + 6) % 7;
}
/** Même quantième dans le mois voisin, ramené au dernier jour si besoin. */
function memeJourMois(date, n) {
  const mois = decalerMois(date.slice(0, 7), n);
  return `${mois}-${deux(Math.min(Number(date.slice(8)), joursDansMois(mois)))}`;
}
export function libelleMois(mois) {
  const [a, m] = mois.split('-').map(Number);
  return majusculeInitiale(
    new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, 1))),
  );
}

function premierFocus(mois, disponibles, selection, aujourdhui) {
  if (selection?.startsWith(mois)) return selection;
  const libre = Object.keys(disponibles)
    .filter((d) => d.startsWith(mois) && disponibles[d] > 0)
    .sort()[0];
  if (libre) return libre;
  if (aujourdhui?.startsWith(mois)) return aujourdhui;
  return `${mois}-01`;
}

/**
 * Calendrier d'un mois. Un point sous chaque jour qui garde un créneau
 * libre ; les autres jours (passés, complets, fermés) sont grisés et non
 * choisissables, mais restent parcourables au clavier pour être annoncés.
 * Clavier : flèches (jour, semaine), Début / Fin (semaine),
 * Page précédente / Page suivante (mois).
 * @param {Record<string, number>} disponibles nombre de créneaux libres par jour
 */
export function CalendrierDisponibilite({ mois, onMois, moisMin, disponibles = {}, chargement = false, selection, onSelection, aujourdhui }) {
  const idTitre = useId();
  const refGrille = useRef(null);
  const doitFocaliser = useRef(false);
  const [focus, setFocus] = useState(() => premierFocus(mois, disponibles, selection, aujourdhui));

  // Le jour focalisable suit le mois affiché et les disponibilités reçues,
  // sauf si l'utilisateur est en train de parcourir la grille.
  useEffect(() => {
    if (doitFocaliser.current || refGrille.current?.contains(document.activeElement)) return;
    setFocus(premierFocus(mois, disponibles, selection, aujourdhui));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mois, disponibles]);

  useEffect(() => {
    if (!doitFocaliser.current) return;
    refGrille.current?.querySelector(`[data-date="${focus}"]`)?.focus();
    doitFocaliser.current = false;
  }, [focus, mois]);

  function deplacer(cible) {
    const m = cible.slice(0, 7);
    if (m < moisMin) return;
    if (m !== mois) onMois(m);
    doitFocaliser.current = true;
    setFocus(cible);
  }

  function touche(e, date) {
    const cibles = {
      ArrowLeft: () => ajouterJours(date, -1),
      ArrowRight: () => ajouterJours(date, 1),
      ArrowUp: () => ajouterJours(date, -7),
      ArrowDown: () => ajouterJours(date, 7),
      Home: () => ajouterJours(date, -rangDansSemaine(date)),
      End: () => ajouterJours(date, 6 - rangDansSemaine(date)),
      PageUp: () => memeJourMois(date, -1),
      PageDown: () => memeJourMois(date, 1),
    };
    if (!cibles[e.key]) return;
    e.preventDefault();
    deplacer(cibles[e.key]());
  }

  function changerMois(n) {
    onMois(decalerMois(mois, n));
  }

  const decalage = rangDansSemaine(`${mois}-01`);
  const cases = [...Array(decalage).fill(null), ...Array.from({ length: joursDansMois(mois) }, (_, i) => `${mois}-${deux(i + 1)}`)];
  while (cases.length % 7) cases.push(null);
  const semaines = [];
  for (let i = 0; i < cases.length; i += 7) semaines.push(cases.slice(i, i + 7));
  const joursLibres = Object.keys(disponibles).filter((d) => d.startsWith(mois) && disponibles[d] > 0).length;

  function etiquette(d, n) {
    const jour = jourComplet(d);
    if (chargement) return `${jour}, disponibilités en cours de chargement`;
    if (d < aujourdhui) return `${jour}, jour passé`;
    if (n === 0) return `${jour}, aucun créneau libre`;
    return `${jour}, ${n} créneau${n > 1 ? 'x' : ''} libre${n > 1 ? 's' : ''}${d === selection ? ', choisi' : ''}`;
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <button
          type="button"
          className="ui-interactif btn btn-icone btn-contour"
          aria-label="Mois précédent"
          title="Mois précédent"
          disabled={mois <= moisMin}
          onClick={() => changerMois(-1)}
        >
          <Icone nom="gauche" taille="sm" />
        </button>
        <h3 id={idTitre} className="text-16 font-semibold text-ink">
          {libelleMois(mois)}
        </h3>
        <button type="button" className="ui-interactif btn btn-icone btn-contour" aria-label="Mois suivant" title="Mois suivant" onClick={() => changerMois(1)}>
          <Icone nom="droite" taille="sm" />
        </button>
      </div>

      <table ref={refGrille} role="grid" aria-labelledby={idTitre} aria-busy={chargement || undefined} className="mt-4 w-full table-fixed">
        <thead>
          <tr>
            {JOURS_SEMAINE.map(([court, long]) => (
              <th key={long} scope="col" className="pb-2 text-12 font-medium text-muted">
                <abbr title={long} className="no-underline">
                  {court}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semaines.map((semaine) => (
            <tr key={semaine.find(Boolean)}>
              {semaine.map((d, i) => {
                if (!d) return <td key={`vide-${i}`} />;
                const n = chargement ? 0 : (disponibles[d] ?? 0);
                const libre = n > 0;
                return (
                  <td key={d} role="gridcell" aria-selected={d === selection} className="py-1">
                    <button
                      type="button"
                      data-date={d}
                      className="jour"
                      data-etat={libre ? 'libre' : 'vide'}
                      aria-pressed={d === selection}
                      aria-disabled={!libre || undefined}
                      aria-current={d === aujourdhui ? 'date' : undefined}
                      aria-label={etiquette(d, n)}
                      tabIndex={d === focus ? 0 : -1}
                      onFocus={() => setFocus(d)}
                      onKeyDown={(e) => touche(e, d)}
                      onClick={() => libre && onSelection(d)}
                    >
                      {Number(d.slice(8))}
                      {libre && <span className="jour-point" aria-hidden="true" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="sr-only" aria-live="polite">
        {chargement
          ? `${libelleMois(mois)} : chargement des disponibilités.`
          : `${libelleMois(mois)} : ${joursLibres ? `${joursLibres} jour${joursLibres > 1 ? 's' : ''} avec des créneaux libres` : 'aucun créneau libre'}.`}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-13 text-muted">
        <span className="flex items-center gap-2">
          <span className="size-point-sm rounded-pastille bg-accent" aria-hidden="true" />
          Créneaux disponibles
        </span>
        <span>Grisé : aucun créneau</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Grille de créneaux : boutons radio natifs, groupés matin / après-midi
// ---------------------------------------------------------------------
/**
 * Les créneaux pris ne sont pas passés au composant : ils n'existent pas à
 * l'écran (ni barrés, ni désactivés).
 * @param {number[]} creneaux heures de début libres, en minutes
 */
export function GrilleCreneaux({ titre, detail, creneaux = [], valeur, onChange, nom }) {
  const id = useId();
  const reduit = useReducedMotion();
  const j = jetons();
  const { matin, apresMidi } = decouper(creneaux);
  const groupes = [
    ['Matin', matin],
    ['Après-midi', apresMidi],
  ].filter(([, liste]) => liste.length);

  return (
    <div role="radiogroup" aria-labelledby={`${id}-titre`} aria-describedby={`${id}-detail`}>
      <h3 id={`${id}-titre`} className="text-16 font-semibold text-ink">
        {titre}
      </h3>
      <p id={`${id}-detail`} className="text-13 text-muted">
        {detail}
      </p>
      <motion.div
        key={titre}
        initial={reduit ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={reduit ? { duration: 0 } : { duration: j.standard, ease: j.entree }}
      >
        {groupes.map(([libelle, liste]) => (
          <fieldset key={libelle} className="mt-4">
            <legend className="text-13 font-medium text-muted">{libelle}</legend>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {liste.map((m) => (
                <label key={m} className="creneau">
                  <input type="radio" name={nom} value={m} checked={valeur === m} onChange={() => onChange(m)} className="sr-only" />
                  {heureDepuisMinutes(m)}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </motion.div>
    </div>
  );
}
