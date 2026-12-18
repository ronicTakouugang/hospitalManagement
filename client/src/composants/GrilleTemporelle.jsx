// Grille temporelle unique de l'agenda. Elle ne sait pas ce que sont ses
// colonnes : la vue jour lui passe les médecins, la vue semaine les jours
// d'un médecin. Chaque colonne porte sa date, ses rendez-vous et, le cas
// échéant, le nom du jour férié.
//
//  - de 9 h à 18 h, une ligne par heure, hauteur constante ;
//  - un bloc est placé en POURCENTAGE de la colonne : haut = heure de début,
//    hauteur = duree_rdv (45 minutes = trois quarts de ligne) ;
//  - des rendez-vous qui se chevauchent se partagent la largeur ;
//  - un annulé reste visible : grisé, barré, libellé « annulé » ;
//  - la ligne de l'heure courante n'apparaît que dans la colonne du jour.
// Accessibilité : rôles de tableau (en-têtes de colonnes lus par le lecteur
// d'écran), chaque bloc est un bouton dont le libellé dit le patient,
// l'heure et le statut.
import { useState } from 'react';
import { creneauxLibres } from '../../../commun/creneaux.js';
import { heureDepuisMinutes, minutes } from '../outils/format.js';
import { disposer, ramener } from '../outils/chevauchements.js';

export const DEBUT = 9 * 60;
export const FIN = 18 * 60;
const AMPLITUDE = FIN - DEBUT;
const PAS_CLIC = 30;
const HEURES = Array.from({ length: (FIN - DEBUT) / 60 + 1 }, (_, i) => 9 + i);

export const STATUTS = {
  planifié: 'Planifié',
  honoré: 'Honoré',
  encours: 'En cours',
  annulé: 'Annulé',
};

/** Statut affiché : « en cours » se déduit de l'heure, le reste vient de la base. */
export function statutAffiche(r, aujourdhui, maintenant) {
  if (r.statut === 'planifié' && r.date === aujourdhui) {
    const debut = minutes(r.heure);
    if (debut <= maintenant && maintenant < debut + r.duree) return 'encours';
  }
  return r.statut;
}

export function plageHoraire(r) {
  const debut = minutes(r.heure);
  return r.duree === 30 ? heureDepuisMinutes(debut) : `${heureDepuisMinutes(debut)} – ${heureDepuisMinutes(debut + r.duree)}`;
}

/**
 * Clic sur un espace vide : null si le créneau est libre (calcul partagé
 * avec la prise de rendez-vous), sinon la phrase qui explique pourquoi non.
 */
export function refusCreneau(colonne, minute, aujourdhui, maintenant) {
  if (colonne.date < aujourdhui || (colonne.date === aujourdhui && minute <= maintenant)) return 'Ce créneau est déjà passé.';
  const libres = creneauxLibres({ date: colonne.date, rendezVous: colonne.rendezVous, aujourdhui, maintenant });
  if (!libres.includes(minute)) return `${heureDepuisMinutes(minute)} n'est pas libre : un rendez-vous occupe déjà ce créneau.`;
  return null;
}

const part = (m) => (m - DEBUT) / AMPLITUDE;
const affiche = (r) => ramener(minutes(r.heure), r.duree, DEBUT, FIN, PAS_CLIC);

function Bloc({ r, place, statut, choisi, onChoisir }) {
  const annule = statut === 'annulé';
  const plage = plageHoraire(r);
  const [debut, fin] = affiche(r);
  return (
    <button
      type="button"
      className="ui-interactif bloc-rdv"
      data-statut={statut}
      data-choisi={choisi || undefined}
      aria-pressed={choisi}
      aria-label={`${r.prenom} ${r.nom}, ${plage}, ${STATUTS[statut].toLowerCase()}`}
      style={{
        '--debut': part(debut),
        '--duree': (fin - debut) / AMPLITUDE,
        '--voie': place.voie,
        '--voies': place.voies,
      }}
      onClick={(e) => {
        e.stopPropagation();
        onChoisir?.(r, e.currentTarget);
      }}
    >
      <span className={`block truncate text-13 ${annule ? 'text-muted line-through' : 'font-semibold text-ink'}`}>
        {r.prenom} {r.nom}
      </span>
      <span className="block truncate text-12 text-ink-soft">
        {plage}
        {annule && ' · annulé'}
        {statut === 'encours' && ' · en cours'}
        {statut === 'honoré' && ' · honoré'}
      </span>
    </button>
  );
}

function Colonne({ c, aujourdhui, maintenant, selection, onChoisir, onVide }) {
  const [survol, setSurvol] = useState(null);
  const place = disposer(c.rendezVous, affiche);
  const interactive = onVide && !c.ferie;

  function minuteSous(e) {
    const boite = e.currentTarget.getBoundingClientRect();
    const m = DEBUT + ((e.clientY - boite.top) / boite.height) * AMPLITUDE;
    return Math.min(FIN - PAS_CLIC, Math.max(DEBUT, Math.floor((m - DEBUT) / PAS_CLIC) * PAS_CLIC + DEBUT));
  }

  return (
    <div
      role="cell"
      className="colonne-agenda"
      data-ferie={c.ferie ? true : undefined}
      data-interactive={interactive || undefined}
      onClick={interactive ? (e) => e.target === e.currentTarget && onVide(c, minuteSous(e)) : undefined}
      onMouseMove={interactive ? (e) => setSurvol(e.target === e.currentTarget ? minuteSous(e) : null) : undefined}
      onMouseLeave={interactive ? () => setSurvol(null) : undefined}
    >
      {HEURES.slice(1, -1).map((h) => (
        <span key={h} className="trait-heure" style={{ '--debut': part(h * 60) }} aria-hidden="true" />
      ))}
      {c.ferie && (
        <span className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-13 text-muted">
          Jour férié
          <span className="block text-12">{c.ferie}</span>
        </span>
      )}
      {survol !== null && (
        <span className="survol-creneau" style={{ '--debut': part(survol), '--duree': PAS_CLIC / AMPLITUDE }} aria-hidden="true">
          + {heureDepuisMinutes(survol)}
        </span>
      )}
      {c.date === aujourdhui && maintenant >= DEBUT && maintenant <= FIN && (
        <span className="ligne-maintenant" style={{ '--debut': part(maintenant) }} aria-hidden="true" />
      )}
      {c.rendezVous.map((r) => (
        <Bloc
          key={r.id}
          r={r}
          place={place.get(r.id)}
          statut={statutAffiche(r, aujourdhui, maintenant)}
          choisi={r.id === selection}
          onChoisir={onChoisir}
        />
      ))}
    </div>
  );
}

/**
 * @param colonnes  [{ cle, date, entete (nœud), libelleEntete (texte lu), ferie, rendezVous }]
 * @param libelle   nom de la grille pour le lecteur d'écran
 * @param onChoisir (rendez-vous, bouton) : clic sur un bloc
 * @param onVide    (colonne, minute) : clic sur un espace vide
 */
export default function GrilleTemporelle({ colonnes, libelle, aujourdhui, maintenant, selection, onChoisir, onVide }) {
  return (
    <div role="table" aria-label={libelle} className="grille-temporelle" style={{ '--n': colonnes.length, '--heures': AMPLITUDE / 60 }}>
      <div role="rowgroup" className="contents">
        <div role="row" className="contents">
          <span aria-hidden="true" />
          {colonnes.map((c) => (
            <div
              key={c.cle}
              role="columnheader"
              aria-label={c.libelleEntete}
              className={`flex min-w-0 flex-col items-center pb-2 text-center ${c.ferie ? 'text-muted' : ''}`}
            >
              {c.entete}
            </div>
          ))}
        </div>
      </div>
      <div role="rowgroup" className="contents">
        <div role="row" className="contents">
          <div className="corps-agenda relative" aria-hidden="true">
            {HEURES.slice(0, -1).map((h) => (
              <span key={h} className="heure-agenda" style={{ '--debut': part(h * 60) }}>
                {h}:00
              </span>
            ))}
          </div>
          {colonnes.map((c) => (
            <Colonne
              key={c.cle}
              c={c}
              aujourdhui={aujourdhui}
              maintenant={maintenant}
              selection={selection}
              onChoisir={onChoisir}
              onVide={onVide}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Légende : couleur ET libellé (jamais la couleur seule). */
export function LegendeAgenda({ aide }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-13 text-ink-soft">
      {['planifié', 'honoré', 'encours', 'annulé'].map((k) => (
        <span key={k} className="flex items-center gap-2">
          <span className="point-statut" data-statut={k} aria-hidden="true" />
          {STATUTS[k]}
        </span>
      ))}
      {aide && <span className="text-muted">{aide}</span>}
    </div>
  );
}
