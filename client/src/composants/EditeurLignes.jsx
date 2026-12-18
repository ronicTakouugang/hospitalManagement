// Éditeur de lignes d'ordonnance : une ligne = un futur enregistrement de
// LIGNE_PRESCRIPTION (médicament du référentiel, posologie libre, durée en
// jours, quantité). Composant contrôlé et réutilisable : la recherche de
// médicaments est passée en paramètre.
//
// RG13 (au moins une ligne) :
//  - la croix de la dernière ligne complète est désactivée ;
//  - une ligne incomplète n'est pas une erreur : elle sera ignorée.
import { useEffect, useId, useRef } from 'react';
import { Autocompletion, BoutonIcone, Icone } from './Ui.jsx';

const SMALLINT_MAX = 32767;
let compteur = 0;

export function ligneVide() {
  compteur += 1;
  return { id: `ligne-${compteur}`, medicament: null, posologie: '', duree: '', quantite: '' };
}

/** « 30 » -> 30 ; vide, 0, négatif ou trop grand -> null. */
export function entierPositif(t) {
  if (!/^\d+$/.test(String(t).trim())) return null;
  const n = Number(t);
  return n > 0 && n <= SMALLINT_MAX ? n : null;
}

export function ligneComplete(l) {
  return Boolean(l.medicament && l.posologie.trim() && entierPositif(l.duree) && entierPositif(l.quantite));
}

/** Commencée mais pas complète : elle sera ignorée à l'enregistrement. */
export function ligneEntamee(l) {
  return !ligneComplete(l) && Boolean(l.medicament || l.posologie.trim() || l.duree || l.quantite);
}

const libelleMedicament = (m) => `${m.denomination} ${m.dosage}`;

/** Champ numérique entier, avec son unité affichée dans le champ. */
function ChampEntier({ valeur, onChange, libelle, unite, placeholder }) {
  const invalide = valeur !== '' && !entierPositif(valeur);
  return (
    <span className="relative block">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        value={valeur}
        placeholder={placeholder}
        aria-label={libelle}
        aria-invalid={invalide || undefined}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        className={`champ champ-compact ${unite && valeur ? 'pr-12' : ''}`}
      />
      {unite && valeur && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-14 text-muted" aria-hidden="true">
          {unite}
        </span>
      )}
    </span>
  );
}

/**
 * @param {object[]} props.lignes   lignes (ligneVide() pour en créer)
 * @param {(lignes) => void} props.onChange
 * @param {(q: string) => Promise<object[]>} props.chercher  médicaments { code, denomination, dosage, forme }
 */
export default function EditeurLignes({ lignes, onChange, chercher }) {
  const idEntetes = useId();
  const refListe = useRef(null);
  const aFocaliser = useRef(null);
  const completes = lignes.filter(ligneComplete).length;

  useEffect(() => {
    if (!aFocaliser.current) return;
    refListe.current?.querySelector(`[data-ligne="${aFocaliser.current}"] input`)?.focus();
    aFocaliser.current = null;
  }, [lignes.length]);

  function modifier(id, changement) {
    onChange(lignes.map((l) => (l.id === id ? { ...l, ...changement } : l)));
  }

  function ajouter() {
    const l = ligneVide();
    aFocaliser.current = l.id;
    onChange([...lignes, l]);
  }

  function retirer(id) {
    const i = lignes.findIndex((l) => l.id === id);
    const suite = lignes.filter((l) => l.id !== id);
    onChange(suite);
    // Le focus va à la ligne qui prend la place, sinon au bouton d'ajout.
    requestAnimationFrame(() => {
      const voisine = suite[Math.min(i, suite.length - 1)];
      const cible = voisine
        ? refListe.current?.querySelector(`[data-ligne="${voisine.id}"] input`)
        : refListe.current?.parentElement?.querySelector('[data-ajout-ligne]');
      cible?.focus();
    });
  }

  return (
    <div>
      <div id={idEntetes} className="grille-lignes text-13 font-medium text-ink" aria-hidden="true">
        <span>Médicament</span>
        <span>Posologie</span>
        <span>Durée</span>
        <span>Quantité</span>
        <span />
      </div>

      {lignes.length === 0 ? (
        <p className="mt-3 text-14 text-muted">Aucun médicament pour l'instant.</p>
      ) : (
        <ul ref={refListe} className="mt-2 space-y-2" aria-label="Médicaments de l'ordonnance">
          {lignes.map((l, i) => {
            const n = i + 1;
            const derniereComplete = completes === 1 && ligneComplete(l);
            // Un médicament déjà choisi ailleurs n'est plus proposé : la base
            // refuse deux fois le même médicament sur une ordonnance.
            const autres = new Set(lignes.filter((x) => x.id !== l.id && x.medicament).map((x) => x.medicament.code));
            return (
              <li key={l.id} data-ligne={l.id} className="grille-lignes">
                <Autocompletion
                  libelle={`Médicament, ligne ${n}`}
                  libelleVisible={false}
                  compact
                  placeholder="Nom du médicament"
                  chercher={async (q) => (await chercher(q)).filter((m) => !autres.has(m.code))}
                  cle={(m) => m.code}
                  texteDe={libelleMedicament}
                  rendu={(m) => (
                    <>
                      <span className="flex-1 text-14 font-medium text-ink">{libelleMedicament(m)}</span>
                      <span className="text-13 text-muted">{m.forme}</span>
                    </>
                  )}
                  selection={l.medicament}
                  onChoix={(m) => modifier(l.id, { medicament: m })}
                  messageVide="Aucun médicament du référentiel ne correspond."
                />
                <input
                  type="text"
                  autoComplete="off"
                  maxLength={100}
                  value={l.posologie}
                  placeholder="Ex. : 1 comprimé le matin"
                  aria-label={`Posologie, ligne ${n}`}
                  onChange={(e) => modifier(l.id, { posologie: e.target.value })}
                  className="champ champ-compact"
                />
                <ChampEntier
                  valeur={l.duree}
                  onChange={(v) => modifier(l.id, { duree: v })}
                  libelle={`Durée en jours, ligne ${n}`}
                  unite="jours"
                  placeholder="jours"
                />
                <ChampEntier valeur={l.quantite} onChange={(v) => modifier(l.id, { quantite: v })} libelle={`Quantité, ligne ${n}`} placeholder="Qté" />
                <BoutonIcone
                  icone="croix"
                  libelle={`Retirer la ligne ${n}`}
                  title={derniereComplete ? 'Une ordonnance garde au moins un médicament' : `Retirer la ligne ${n}`}
                  disabled={derniereComplete}
                  onClick={() => retirer(l.id)}
                />
              </li>
            );
          })}
        </ul>
      )}

      <button type="button" data-ajout-ligne className="ui-interactif btn btn-pointille mt-5" onClick={ajouter}>
        <Icone nom="plus" taille="sm" />
        Ajouter un médicament
      </button>
      <p className="mt-4 text-13 text-muted">
        Le médicament est choisi dans le référentiel : la durée en jours et la quantité sont saisies à la main.
      </p>
    </div>
  );
}
