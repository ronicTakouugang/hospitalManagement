import { useState } from 'react';
import { Panneau, SousTitre, TitrePanneau } from '../../composants/Ui.jsx';

const JOURS_COURTS = ['lun', 'mar', 'mer', 'jeu', 'ven'];
const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];

/** Centre horizontal (en %) de la colonne du jour i : cinq colonnes égales. */
const centre = (i) => i * 20 + 10;

function indexDuJour(semaine, jour) {
  const i = semaine.findIndex((s) => s.jour === jour);
  return i === -1 ? semaine.length - 1 : i;
}

/** Axe des jours, une étiquette centrée sous chaque colonne. */
function AxeJours() {
  return (
    <div className="mt-2 grid grid-cols-5 border-t border-line pt-2 text-center text-13 text-muted">
      {JOURS_COURTS.map((j) => (
        <span key={j}>{j}</span>
      ))}
    </div>
  );
}

/** Chemin lissé (Catmull-Rom converti en courbes de Bézier). */
function cheminLisse(points) {
  if (points.length < 2) return '';
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Zones de survol : une par jour, sur toute la hauteur du tracé. */
function ZonesJours({ libelles, onSurvol }) {
  return (
    <div className="absolute inset-0 grid grid-cols-5">
      {libelles.map((l, i) => (
        <button
          key={l}
          type="button"
          aria-label={l}
          onMouseEnter={() => onSurvol(i)}
          onFocus={() => onSurvol(i)}
          className="rounded-champ"
        />
      ))}
    </div>
  );
}

function Bulle({ children, className = '', style }) {
  return (
    <span
      className={`pointer-events-none absolute whitespace-nowrap rounded-champ bg-inverse px-3 py-1 text-13 font-medium text-on-inverse shadow-2 ${className}`}
      style={style}
    >
      {children}
    </span>
  );
}

export function CourbeSemaine({ semaine, jour }) {
  const [survol, setSurvol] = useState(null);
  const actif = survol ?? indexDuJour(semaine, jour);
  const total = semaine.reduce((s, x) => s + x.consultations, 0);
  const max = Math.max(1, ...semaine.map((s) => s.consultations));

  // Coordonnées en pourcentage de la zone de tracé.
  const pts = semaine.map((s, i) => [centre(i), 88 - (s.consultations / max) * 66]);
  const [px, py] = pts[actif] ?? [0, 0];

  return (
    <Panneau className="px-6 pb-4 pt-5">
      <TitrePanneau>Consultations de la semaine</TitrePanneau>
      <SousTitre>{total} au total</SousTitre>
      <div className="relative mt-3 h-graphique" onMouseLeave={() => setSurvol(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          <path
            d={cheminLisse(pts)}
            fill="none"
            className="stroke-accent stroke-2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
          />
        </svg>
        <ZonesJours
          libelles={semaine.map((s, i) => `${JOURS_LONGS[i]} : ${s.consultations} consultation(s)`)}
          onSurvol={setSurvol}
        />
        <span
          className="pos-xy pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-pastille border-2 border-accent bg-surface"
          style={{ '--x': `${px}%`, '--y': `${py}%` }}
          aria-hidden="true"
        />
        <Bulle
          className="pos-xy -mt-4 -translate-x-1/2 -translate-y-full"
          style={{ '--x': `${px}%`, '--y': `${py}%` }}
        >
          {JOURS_LONGS[actif]} · {semaine[actif]?.consultations}
        </Bulle>
      </div>
      <AxeJours />
    </Panneau>
  );
}

export function BarresOccupation({ unite, jour, aujourdhui }) {
  const [survol, setSurvol] = useState(null);
  const semaine = unite.occupation;
  const actif = survol ?? indexDuJour(semaine, jour);
  const max = Math.max(1, ...semaine.map((s) => s.litsEnService));
  const s = semaine[actif];
  const hauteur = (n) => `${(n / max) * 82 + 4}%`;

  return (
    <Panneau className="px-6 pb-4 pt-5">
      <TitrePanneau>Occupation de l'unité</TitrePanneau>
      <SousTitre>
        {unite.libelle} · {unite.nbLits} lits
      </SousTitre>
      <div className="relative mt-3 grid h-graphique grid-cols-5" onMouseLeave={() => setSurvol(null)}>
        {semaine.map((j, i) => {
          const libres = Math.max(0, j.litsEnService - j.occupes);
          const avenir = j.jour > aujourdhui;
          return (
            <button
              key={j.jour}
              type="button"
              onMouseEnter={() => setSurvol(i)}
              onFocus={() => setSurvol(i)}
              aria-label={`${JOURS_LONGS[i]} : ${libres} libres, ${j.occupes} occupés${avenir ? ' (prévision)' : ''}`}
              title={avenir ? 'Prévision : séjours en cours au jour affiché' : undefined}
              className={`flex h-full items-end justify-center gap-1 rounded-champ ${avenir ? 'opacity-45' : ''}`}
            >
              <span className="barre-donnee hauteur-part bg-data-libre" style={{ '--l': hauteur(libres) }} />
              <span className="barre-donnee hauteur-part bg-data-occupe" style={{ '--l': hauteur(j.occupes) }} />
            </button>
          );
        })}
        {s && (
          <Bulle
            className={`pos-x top-0 space-y-1 py-2 font-normal ${actif >= 3 ? '-translate-x-full' : ''}`}
            style={{ '--x': `${actif >= 3 ? centre(actif) - 8 : centre(actif) + 8}%` }}
          >
            <span className="flex items-center gap-2">
              <span className="size-point rounded-pastille bg-data-libre" aria-hidden="true" />
              Libres : {Math.max(0, s.litsEnService - s.occupes)}
            </span>
            <span className="flex items-center gap-2">
              <span className="size-point rounded-pastille bg-on-inverse-accent" aria-hidden="true" />
              Occupés : {s.occupes}
            </span>
          </Bulle>
        )}
      </div>
      <AxeJours />
    </Panneau>
  );
}
