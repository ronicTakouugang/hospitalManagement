// Primitives des tableaux de bord. Toutes les valeurs viennent des jetons
// (tokens.css) ; les états interactifs sont définis dans etats.css.
import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { apparitionListe, jetons, transitionDisposition } from '../outils/mouvement.js';

// ---------------------------------------------------------------------
// Icônes : trait 1,5, tailles 16 / 18 / 20
// ---------------------------------------------------------------------
const TRACES = {
  accueil: 'M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5',
  activite: 'M3 12h4l3-7 4 14 3-7h4',
  patients: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0M17 8h5M17 12h5M19 16h3',
  document: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6ZM14 3v6h6M8 13h8M8 17h6',
  cible: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  calendrier: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4M16 3v4',
  lit: 'M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6M7 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  equipe: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3',
  reglages: 'M4 7h16M4 12h16M4 17h16M9 5v4M15 10v4M8 15v4',
  personne: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21a7 7 0 0 1 14 0',
  sortie: 'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9',
  loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  filtres: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  plus: 'M12 5v14M5 12h14',
  crayon: 'M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4',
  telephone:
    'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  gauche: 'M15 6l-6 6 6 6',
  cloche: 'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4l2-2ZM10 21h4',
  imprimante: 'M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z',
  coche: 'M5 12.5l4.5 4.5L19 7',
  droite: 'M9 6l6 6-6 6',
  croix: 'M7 7l10 10M17 7 7 17',
  bas: 'M7 10l5 5 5-5',
  haut: 'M7 14l5-5 5 5',
};

const TAILLE_ICONE = { sm: 'size-icone-sm', md: 'size-icone-md', lg: 'size-icone-lg' };

/** Icône alignée sur la hauteur des capitales : avec Inter, le centre
 *  optique des capitales coïncide avec le centre de la ligne, donc un
 *  conteneur flex centré suffit. */
export function Icone({ nom, taille = 'md', className = '' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${TAILLE_ICONE[taille]} ${className}`}
      aria-hidden="true"
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}

// ---------------------------------------------------------------------
// Monogramme : une empreinte du nom donne l'une des six teintes
// ---------------------------------------------------------------------
export function initiales(prenom, nom) {
  return `${(prenom ?? '').charAt(0)}${(nom ?? '').charAt(0)}`.toUpperCase();
}

function empreinte(texte) {
  let h = 0;
  for (const c of texte) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 6;
}

const TAILLE_MONO = {
  xs: 'size-avatar-xs text-11',
  sm: 'size-avatar-sm text-12',
  md: 'size-avatar-md text-14',
  lg: 'size-avatar-lg text-20',
  xl: 'size-avatar-xl text-28',
};

export function Monogramme({ prenom, nom, taille = 'md', className = '' }) {
  return (
    <span
      className={`mono mono-${empreinte(`${prenom} ${nom}`)} inline-flex shrink-0 items-center justify-center rounded-pastille font-semibold ${TAILLE_MONO[taille]} ${className}`}
      aria-hidden="true"
    >
      {initiales(prenom, nom)}
    </span>
  );
}

// ---------------------------------------------------------------------
// Panneaux et titres
// ---------------------------------------------------------------------
export function Panneau({ as: Balise = 'section', className = '', children, ...reste }) {
  return (
    <Balise className={`rounded-panneau border border-line bg-surface ${className}`} {...reste}>
      {children}
    </Balise>
  );
}

/** Bloc intérieur d'un panneau (chambre, carte de séjour...). */
export function Bloc({ className = '', children }) {
  return <div className={`rounded-carte border border-line bg-sunken ${className}`}>{children}</div>;
}

export function TitrePanneau({ children, niveau = 2, className = '' }) {
  const Balise = `h${niveau}`;
  return <Balise className={`text-20 font-semibold text-ink ${className}`}>{children}</Balise>;
}

export function SousTitre({ children, className = '' }) {
  return <p className={`text-14 text-muted ${className}`}>{children}</p>;
}

export function Rubrique({ children, className = '' }) {
  return <p className={`text-13 font-semibold text-muted ${className}`}>{children}</p>;
}

// ---------------------------------------------------------------------
// Boutons
// ---------------------------------------------------------------------
const TAILLE_BOUTON = { sm: 'btn-sm', md: '', lg: 'btn-lg' };

export function Bouton({
  variante = 'primaire',
  taille = 'md',
  plein = false,
  rond = false,
  type = 'button',
  className = '',
  children,
  ...reste
}) {
  return (
    <button
      type={type}
      className={`ui-interactif btn btn-${variante} ${TAILLE_BOUTON[taille]} ${plein ? 'btn-plein' : ''} ${rond ? 'btn-rond' : ''} ${className}`}
      {...reste}
    >
      {children}
    </button>
  );
}

/** Bouton icône : « nu » (discret), ou plein (primaire / secondaire). */
export function BoutonIcone({ icone, libelle, variante = 'nu', grand = false, href, onClick, taille, disabled, title, className = '' }) {
  const classe = `ui-interactif btn btn-icone ${grand ? 'btn-rond-lg' : ''} ${
    variante === 'nu' ? 'btn-icone-nu' : `btn-${variante}`
  } ${className}`;
  const contenu = <Icone nom={icone} taille={taille ?? (grand ? 'md' : 'sm')} />;
  if (href) {
    return (
      <a href={href} aria-label={libelle} title={libelle} className={classe}>
        {contenu}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-label={libelle} title={title ?? libelle} disabled={disabled} className={classe}>
      {contenu}
    </button>
  );
}

// ---------------------------------------------------------------------
// Pastille de statut
// ---------------------------------------------------------------------
const TONS = {
  info: 'bg-info-fond text-info',
  succes: 'bg-succes-fond text-succes',
  attente: 'bg-attente-fond text-attente',
  danger: 'bg-danger-fond text-danger',
  neutre: 'bg-neutre-fond text-neutre',
  accent: 'bg-accent-tint text-accent',
};

export function Pastille({ ton = 'neutre', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-pastille px-3 py-1 text-13 font-medium ${TONS[ton]} ${className}`}
    >
      <span className="size-point-sm rounded-pastille bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------
// Puces de filtre (onglets)
// ---------------------------------------------------------------------
export function PucesFiltre({ valeurs, valeur, onChange, libelle, className = '' }) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`} role="tablist" aria-label={libelle}>
      {valeurs.map((v) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={v === valeur}
          onClick={() => onChange(v)}
          className="ui-interactif puce"
        >
          {v}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// Champs de formulaire
// ---------------------------------------------------------------------
/** Champ de formulaire. `erreur` s'affiche sous le champ et le marque
 *  invalide ; `aide` est une indication permanente. */
export function Champ({ libelle, requis = false, erreur, aide, as: Balise = 'input', className = '', children, ...reste }) {
  const id = useId();
  const decrit = [erreur && `${id}-erreur`, aide && `${id}-aide`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="text-14 font-medium text-ink">
        {libelle}
        {requis && (
          <span className="text-accent" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      <Balise id={id} required={requis} aria-invalid={erreur ? 'true' : undefined} aria-describedby={decrit} className="champ" {...reste}>
        {children}
      </Balise>
      {aide && !erreur && (
        <p id={`${id}-aide`} className="text-13 text-muted">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="text-13 font-medium text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}

export function Recherche({ valeur, onChange, libelle = 'Rechercher', className = '' }) {
  return (
    <label className={`champ champ-recherche flex items-center gap-2 text-muted ${className}`}>
      <Icone nom="loupe" taille="sm" />
      <span className="sr-only">{libelle}</span>
      <input
        type="search"
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        placeholder={libelle}
        className="w-full bg-transparent text-14 text-ink placeholder:text-muted"
      />
    </label>
  );
}

export function Interrupteur({ actif, onChange, libelle, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      disabled={disabled}
      onClick={() => onChange(!actif)}
      className="ui-interactif interrupteur"
    >
      <span className="interrupteur-pouce" />
    </button>
  );
}

// ---------------------------------------------------------------------
// Tableau : lignes qui apparaissent en cascade et se réorganisent
// au filtrage (FLIP, transform seulement)
// ---------------------------------------------------------------------
export function Tableau({ colonnes, lignes, cle, vide }) {
  const reduit = useReducedMotion();
  if (lignes.length === 0) return vide;
  return (
    <table className="mt-4 w-full text-left text-14">
      <thead>
        <tr className="text-13 text-muted">
          {colonnes.map((c) => (
            <th key={c.titre} scope="col" className={`whitespace-nowrap pb-2 font-normal ${c.classe ?? ''}`}>
              {c.cache ? <span className="sr-only">{c.titre}</span> : c.titre}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <AnimatePresence initial={!reduit}>
          {lignes.map((l, i) => (
            <motion.tr
              key={cle(l)}
              layout={!reduit}
              {...apparitionListe(i, reduit)}
              transition={{ ...apparitionListe(i, reduit).transition, layout: transitionDisposition(reduit) }}
              className="ligne-tableau"
            >
              {colonnes.map((c) => (
                <td key={c.titre} className={`py-3 ${c.classe ?? ''}`}>
                  {c.rendu(l)}
                </td>
              ))}
            </motion.tr>
          ))}
        </AnimatePresence>
      </tbody>
    </table>
  );
}

/** Liste qui apparaît en cascade (24 ms par élément, plafonné à huit). */
export function Cascade({ as = 'ul', elements, cle, rendu, className = '', classeElement = '' }) {
  const reduit = useReducedMotion();
  const Liste = as;
  const Element = as === 'ul' || as === 'ol' ? motion.li : motion.div;
  return (
    <Liste className={className}>
      <AnimatePresence initial={!reduit}>
        {elements.map((e, i) => (
          <Element key={cle(e)} layout={!reduit ? 'position' : false} {...apparitionListe(i, reduit)} className={classeElement}>
            {rendu(e, i)}
          </Element>
        ))}
      </AnimatePresence>
    </Liste>
  );
}

// ---------------------------------------------------------------------
// Listes de personnes
// ---------------------------------------------------------------------
export function LigneSelectionnable({ active, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined} className="ui-interactif ligne-liste">
      {children}
    </button>
  );
}

/** Nom et sous-titre d'une ligne de liste. */
export function Identite({ titre, sousTitre, attenue = false }) {
  return (
    <span className="min-w-0">
      <span className={`block truncate text-14 font-medium ${attenue ? 'text-muted' : 'text-ink'}`}>{titre}</span>
      {sousTitre && <span className="block truncate text-13 text-muted">{sousTitre}</span>}
    </span>
  );
}

/** Personnes groupées par initiale du nom. */
export function ListeAlphabetique({ elements, cle, nomDe, selection, onSelection, rendu }) {
  const groupes = [];
  for (const e of elements) {
    const lettre = nomDe(e).charAt(0).toUpperCase();
    const g = groupes.at(-1);
    if (g && g.lettre === lettre) g.items.push(e);
    else groupes.push({ lettre, items: [e] });
  }
  return (
    <Cascade
      as="div"
      elements={groupes}
      cle={(g) => g.lettre}
      className="px-2"
      rendu={(g) => (
        <>
          <p className="px-4 pb-1 pt-3 text-12 font-semibold text-muted">{g.lettre}</p>
          {g.items.map((e) => (
            <LigneSelectionnable key={cle(e)} active={selection === cle(e)} onClick={() => onSelection(cle(e))}>
              {rendu(e)}
            </LigneSelectionnable>
          ))}
        </>
      )}
    />
  );
}

// ---------------------------------------------------------------------
// Fiches
// ---------------------------------------------------------------------
/** Ligne « libellé ... valeur ». */
export function LigneInfo({ libelle, children, separee = true }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-3 text-14 ${separee ? 'border-t border-line' : ''}`}>
      <span className="text-muted">{libelle}</span>
      <span className="text-right font-medium text-ink">{children}</span>
    </div>
  );
}

/** Coordonnée avec son action (appel, e-mail...). */
export function Coordonnee({ libelle, valeur, action }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-13 text-muted">{libelle}</p>
        <p className="truncate text-16 font-medium text-ink">{valeur}</p>
      </div>
      {action}
    </div>
  );
}

/** En-tête de fiche : monogramme, nom, ligne d'identité. */
export function EnTeteFiche({ prenom, nom, titre, detail, children }) {
  return (
    <div className="flex flex-col items-center text-center">
      <Monogramme prenom={prenom} nom={nom} taille="xl" />
      <p className="mt-3 text-20 font-semibold text-ink">{titre ?? `${prenom} ${nom}`}</p>
      <p className="text-14 text-muted">{detail}</p>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------
// Lits
// ---------------------------------------------------------------------
export function compterLits(lits) {
  let occupes = 0;
  let libres = 0;
  let horsService = 0;
  for (const l of lits) {
    if (l.horsService) horsService += 1;
    else if (l.sejour) occupes += 1;
    else libres += 1;
  }
  return { occupes, libres, horsService };
}

/** État d'un lit : « occupe », « libre » ou « hs » (hors service). */
export function etatLit(l) {
  return l.horsService ? 'hs' : l.sejour ? 'occupe' : 'libre';
}

const FOND_LIT = { occupe: 'bg-data-occupe', libre: 'bg-data-libre', hs: 'bg-data-hs' };
const TEXTE_LIT = { occupe: 'text-accent', libre: 'text-succes', hs: 'text-muted' };
export const LIBELLE_LIT = { occupe: 'Occupé', libre: 'Libre', hs: 'Hors service' };

/** Point de couleur de l'état du lit (remplace la barre latérale colorée). */
export function PointLit({ etat }) {
  return <span className={`size-point shrink-0 rounded-pastille ${FOND_LIT[etat]}`} aria-hidden="true" />;
}

export function TexteEtatLit({ etat, className = '' }) {
  return <span className={`${TEXTE_LIT[etat]} ${className}`}>{LIBELLE_LIT[etat]}</span>;
}

/** Tuile de lit : bordure complète teintée selon l'état, jamais de barre latérale. */
export function TuileLit({ etat, cible = false, as: Balise = 'div', className = '', children, ...reste }) {
  return (
    <Balise
      data-etat={etat}
      data-cible={cible ? 'true' : undefined}
      className={`tuile-lit ${Balise === 'button' ? 'ui-interactif' : ''} ${className}`}
      {...(Balise === 'button' ? { type: 'button' } : {})}
      {...reste}
    >
      {children}
    </Balise>
  );
}

/** Regroupe les lits par chambre, dans l'ordre. */
export function parChambre(lits) {
  const chambres = [];
  for (const l of lits) {
    const c = chambres.at(-1);
    if (c && c.numero === l.chambre) c.lits.push(l);
    else chambres.push({ numero: l.chambre, lits: [l] });
  }
  return chambres;
}

const PARTS_LITS = [
  ['Occupés', 'occupes', 'bg-data-occupe'],
  ['Libres', 'libres', 'bg-data-libre'],
  ['Hors service', 'horsService', 'bg-data-hs'],
];

/** Barre de répartition et légende chiffrée. */
export function RepartitionLits(compte) {
  const total = compte.occupes + compte.libres + compte.horsService || 1;
  return (
    <>
      <div className="mt-4 flex gap-1" aria-hidden="true">
        {PARTS_LITS.map(
          ([libelle, k, fond]) =>
            compte[k] > 0 && (
              <span
                key={libelle}
                className={`largeur-part h-barre rounded-pastille ${fond}`}
                style={{ '--l': `${(compte[k] / total) * 100}%` }}
              />
            ),
        )}
      </div>
      <ul className="mt-4 space-y-2 text-14">
        {PARTS_LITS.map(([libelle, k, fond]) => (
          <li key={libelle} className="flex items-center gap-3">
            <span className={`size-point rounded-pastille ${fond}`} aria-hidden="true" />
            <span className="flex-1 text-ink-soft">{libelle}</span>
            <span className="font-medium text-ink">{compte[k]}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function LegendeLits() {
  return (
    <div className="flex gap-4 text-13 text-muted">
      {[
        ['Libre', 'bg-data-libre'],
        ['Occupé', 'bg-data-occupe'],
        ['Hors service', 'bg-data-hs'],
      ].map(([l, fond]) => (
        <span key={l} className="flex items-center gap-2">
          <span className={`size-point rounded-pastille ${fond}`} aria-hidden="true" />
          {l}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// États vides et chargement
// ---------------------------------------------------------------------
/** État vide : une phrase qui explique, et l'action qui suit. */
export function Vide({ texte, action, libelleAction, className = '' }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-4 ${className}`}>
      <p className="text-14 text-muted">{texte}</p>
      {action && (
        <Bouton variante="fantome" taille="sm" onClick={action}>
          {libelleAction}
        </Bouton>
      )}
    </div>
  );
}

export function Squelette({ className = '' }) {
  return <span className={`squelette block ${className}`} aria-hidden="true" />;
}

// ---------------------------------------------------------------------
// Pastille étiquetée : libellé gris, valeur foncée (dossier, aperçu)
// ---------------------------------------------------------------------
/** ton : « neutre », « urgence » (teinte distincte du contact d'urgence)
 *  ou « vide » (valeur encore à saisir, bordure pointillée). */
export function PastilleEtiquetee({ libelle, valeur, ton = 'neutre', className = '' }) {
  if (ton === 'vide') {
    return (
      <span className={`inline-flex items-center rounded-pastille border border-dashed border-line-strong px-4 py-2 text-14 text-muted ${className}`}>
        {libelle}
      </span>
    );
  }
  const urgence = ton === 'urgence';
  return (
    <span
      className={`inline-flex items-baseline gap-2 rounded-pastille px-4 py-2 text-14 ${urgence ? 'bg-danger-fond' : 'bg-sunken'} ${className}`}
    >
      <span className={urgence ? 'text-danger' : 'text-muted'}>{libelle}</span>
      <span className="font-medium text-ink">{valeur}</span>
    </span>
  );
}

// ---------------------------------------------------------------------
// Barre de progression : le remplissage glisse (transform seulement)
// ---------------------------------------------------------------------
export function BarreProgression({ valeur, libelle, texte, fine = false, className = '' }) {
  const reduit = useReducedMotion();
  const v = Math.max(0, Math.min(1, Number.isFinite(valeur) ? valeur : 0));
  const j = jetons();
  return (
    <div
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      aria-valuetext={texte}
      className={`overflow-hidden rounded-pastille bg-line ${fine ? 'h-point-sm' : 'h-barre'} ${className}`}
    >
      <motion.span
        className="block h-full w-full rounded-pastille bg-accent"
        initial={reduit ? false : { x: '-100%' }}
        animate={{ x: `${(v - 1) * 100}%` }}
        transition={reduit ? { duration: 0 } : { duration: j.panneau, ease: j.entree }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------
// Autocomplétion (combobox ARIA) : commune, recherche de l'en-tête
// ---------------------------------------------------------------------
const DELAI_SAISIE = 250;
const SAISIE_MIN = 2;

/**
 * Champ à suggestions. La requête part après 250 ms sans frappe, dès deux
 * caractères. Clavier : flèches, Entrée, Échap. Tant qu'aucun élément n'a
 * été choisi dans la liste, `selection` vaut null (le champ compte comme vide).
 *  - variante « champ » : champ de formulaire, le texte choisi reste affiché ;
 *  - variante « recherche » : champ de recherche, il se vide après le choix.
 *  - `extra` : { libelle, onChoix } ajoute une action en fin de liste ;
 *  - `compact` : hauteur réduite (lignes d'un tableau de saisie).
 */
export function Autocompletion({
  libelle,
  libelleVisible = true,
  requis = false,
  aide,
  erreur,
  placeholder,
  chercher,
  cle,
  rendu,
  texteDe,
  selection = null,
  onChoix,
  extra,
  messageVide = 'Aucun résultat.',
  variante = 'champ',
  compact = false,
  className = '',
}) {
  const id = useId();
  const reduit = useReducedMotion();
  const [texte, setTexte] = useState(() => (selection ? texteDe(selection) : ''));
  const [elements, setElements] = useState([]);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const [annonce, setAnnonce] = useState('');
  const minuteur = useRef(null);
  const numero = useRef(0);
  const cleSelection = selection ? cle(selection) : null;

  // Sélection changée de l'extérieur (formulaire rechargé ou réinitialisé).
  useEffect(() => {
    if (variante === 'champ') setTexte(selection ? texteDe(selection) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleSelection]);

  useEffect(() => () => clearTimeout(minuteur.current), []);

  const options = extra ? [...elements, extra] : elements;
  const idOption = (i) => `${id}-option-${i}`;

  function fermer() {
    setOuvert(false);
    setActif(-1);
  }

  function saisir(valeur) {
    setTexte(valeur);
    if (selection) onChoix(null);
    clearTimeout(minuteur.current);
    numero.current += 1;
    const q = valeur.trim();
    if (q.length < SAISIE_MIN) {
      setElements([]);
      fermer();
      setAnnonce('');
      return;
    }
    const n = numero.current;
    minuteur.current = setTimeout(async () => {
      let resultats = [];
      try {
        resultats = await chercher(q);
      } catch {
        resultats = [];
      }
      if (n !== numero.current) return; // réponse périmée
      setElements(resultats);
      setOuvert(true);
      setActif(resultats.length ? 0 : -1);
      setAnnonce(resultats.length ? `${resultats.length} suggestion${resultats.length > 1 ? 's' : ''}.` : messageVide);
    }, DELAI_SAISIE);
  }

  function choisir(i) {
    if (extra && i === elements.length) {
      fermer();
      extra.onChoix(texte.trim());
      return;
    }
    const e = elements[i];
    if (!e) return;
    numero.current += 1;
    setTexte(variante === 'champ' ? texteDe(e) : '');
    fermer();
    setAnnonce(`${texteDe(e)} choisi.`);
    onChoix(e);
  }

  function touche(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!options.length) return;
      e.preventDefault();
      setOuvert(true);
      const pas = e.key === 'ArrowDown' ? 1 : -1;
      setActif((a) => (a + pas + options.length) % options.length);
    } else if (e.key === 'Enter') {
      if (ouvert && actif >= 0) {
        e.preventDefault();
        choisir(actif);
      }
    } else if (e.key === 'Escape') {
      if (ouvert) {
        e.preventDefault();
        fermer();
      } else if (variante === 'recherche' && texte) {
        e.preventDefault();
        saisir('');
      }
    }
  }

  const champ = (
    <input
      id={id}
      type="text"
      role="combobox"
      aria-expanded={ouvert}
      aria-controls={`${id}-liste`}
      aria-autocomplete="list"
      aria-activedescendant={ouvert && actif >= 0 ? idOption(actif) : undefined}
      aria-required={requis || undefined}
      aria-invalid={erreur ? 'true' : undefined}
      aria-describedby={erreur ? `${id}-erreur` : aide ? `${id}-aide` : undefined}
      aria-label={libelleVisible ? undefined : libelle}
      autoComplete="off"
      spellCheck={false}
      value={texte}
      placeholder={placeholder}
      onChange={(e) => saisir(e.target.value)}
      onKeyDown={touche}
      onBlur={fermer}
      onFocus={() => elements.length && texte.trim().length >= SAISIE_MIN && !selection && setOuvert(true)}
      className={variante === 'champ' ? `champ pr-12 ${compact ? 'champ-compact' : ''}` : 'w-full bg-transparent text-14 text-ink placeholder:text-muted'}
    />
  );

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {libelleVisible && (
        <label htmlFor={id} className="text-14 font-medium text-ink">
          {libelle}
          {requis && (
            <span className="text-accent" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        {variante === 'champ' ? (
          <>
            {champ}
            <Icone nom="loupe" taille="sm" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
          </>
        ) : (
          <div className="champ champ-recherche flex items-center gap-2 text-muted">
            <Icone nom="loupe" taille="sm" />
            {champ}
          </div>
        )}
        <AnimatePresence>
          {ouvert && (
            <motion.ul
              id={`${id}-liste`}
              role="listbox"
              aria-label={libelle}
              {...apparitionListe(0, reduit)}
              className="liste-suggestions absolute inset-x-0 top-full z-10 mt-2 overflow-y-auto rounded-carte border border-line bg-surface p-1 shadow-2"
            >
              {elements.length === 0 && (
                <li role="presentation" className="px-3 py-2 text-14 text-muted">
                  {messageVide}
                </li>
              )}
              {options.map((o, i) => {
                const estExtra = extra && i === elements.length;
                return (
                  <li
                    key={estExtra ? 'extra' : cle(o)}
                    id={idOption(i)}
                    role="option"
                    aria-selected={i === actif}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => i !== actif && setActif(i)}
                    onClick={() => choisir(i)}
                    className={`option-suggestion ${estExtra ? 'border-t border-line text-accent' : ''}`}
                  >
                    {estExtra ? (
                      <>
                        <Icone nom="plus" taille="sm" />
                        <span className="text-14 font-medium">{extra.libelle}</span>
                      </>
                    ) : (
                      rendu(o)
                    )}
                  </li>
                );
              })}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
      <p className="sr-only" aria-live="polite">
        {annonce}
      </p>
      {aide && !erreur && (
        <p id={`${id}-aide`} className="text-13 text-muted">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${id}-erreur`} className="text-13 font-medium text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Carte document (dernière ordonnance)
// ---------------------------------------------------------------------
function IllustrationDocument() {
  return (
    <svg viewBox="0 0 88 104" className="w-avatar-xl" aria-hidden="true">
      <path d="M10 2h48l28 28v64a8 8 0 0 1-8 8H10a8 8 0 0 1-8-8V10a8 8 0 0 1 8-8Z" className="fill-sunken stroke-line-strong" strokeWidth="1.5" />
      <path d="M58 2v20a8 8 0 0 0 8 8h20" className="fill-surface stroke-line-strong" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M20 56h48M20 68h48M20 80h28" className="stroke-line-strong" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function CarteDocument({ titre, detail, children, className = '' }) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <IllustrationDocument />
      <p className="mt-5 text-16 font-semibold text-ink">{titre}</p>
      <p className="text-14 text-muted">{detail}</p>
      {children && <div className="mt-5 grid w-full grid-cols-2 gap-3">{children}</div>}
    </div>
  );
}
