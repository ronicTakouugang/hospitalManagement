// Liste paginée côté serveur, décrite par une configuration
// (commun/referentiels.js) : un seul tableau pour toutes les listes.
// Recherche (250 ms), tri, filtre d'état et page vivent dans l'URL : un
// retour arrière ou un rafraîchissement retombe sur le même écran.
// La table entière n'est jamais chargée : une page à la fois.
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { ETATS, majuscule } from '../../../commun/referentiels.js';
import { Bouton, Icone, Pastille, PucesFiltre, Recherche, Squelette, Vide } from './Ui.jsx';

const DELAI_RECHERCHE = 250;

/** État de la liste lu dans l'URL, et ses mises à jour. */
export function useEtatListe(cfg) {
  const [params, setParams] = useSearchParams();
  const tri = cfg.colonnes.some((c) => c.triable && c.champ === params.get('tri')) ? params.get('tri') : cfg.triDefaut.champ;
  const sensUrl = params.get('sens');
  const etat = {
    q: params.get('q') ?? '',
    tri,
    sens: sensUrl === 'asc' || sensUrl === 'desc' ? sensUrl : tri === cfg.triDefaut.champ ? cfg.triDefaut.sens : 'asc',
    etat: Object.hasOwn(ETATS, params.get('etat')) ? params.get('etat') : 'tous',
    page: Math.max(1, Number.parseInt(params.get('page'), 10) || 1),
  };

  /** Change une partie de l'état. Hors pagination, on revient page 1.
   *  `remplacer` : pas de nouvelle entrée d'historique (frappe au clavier). */
  function changer(partiel, { remplacer = false } = {}) {
    const suivant = { ...etat, ...partiel };
    if (!('page' in partiel)) suivant.page = 1;
    const p = new URLSearchParams();
    if (suivant.q) p.set('q', suivant.q);
    if (suivant.tri !== cfg.triDefaut.champ || suivant.sens !== cfg.triDefaut.sens) {
      p.set('tri', suivant.tri);
      p.set('sens', suivant.sens);
    }
    if (suivant.etat !== 'tous') p.set('etat', suivant.etat);
    if (suivant.page > 1) p.set('page', String(suivant.page));
    setParams(p, { replace: remplacer });
  }
  return [etat, changer];
}

/** Pages affichées : 1 2 3 … 15, la courante toujours entourée. */
function pagesVisibles(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const garde = new Set([1, pages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => garde.add(n));
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => garde.add(n));
  const liste = [...garde].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return liste.flatMap((n, i) => (i && n - liste[i - 1] > 1 ? ['…', n] : [n]));
}

function Pagination({ page, pages, total, parPage, onPage }) {
  const debut = total ? (page - 1) * parPage + 1 : 0;
  const fin = Math.min(page * parPage, total);
  return (
    <div className="mt-2 flex items-center gap-4 border-t border-line pt-4">
      <p className="flex-1 text-13 text-muted tabular-nums">
        {total ? `${debut} à ${fin} sur ${total}` : 'Aucun résultat'}
      </p>
      {pages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-2">
          <button type="button" className="ui-interactif page-bouton" disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Page précédente">
            <Icone nom="gauche" taille="sm" />
          </button>
          {pagesVisibles(page, pages).map((n, i) =>
            n === '…' ? (
              <span key={`e${i}`} className="px-1 text-13 text-muted" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                className="ui-interactif page-bouton"
                aria-current={n === page ? 'page' : undefined}
                aria-label={`Page ${n}`}
                onClick={() => n !== page && onPage(n)}
              >
                {n}
              </button>
            ),
          )}
          <button type="button" className="ui-interactif page-bouton" disabled={page === pages} onClick={() => onPage(page + 1)} aria-label="Page suivante">
            <Icone nom="droite" taille="sm" />
          </button>
        </nav>
      )}
    </div>
  );
}

/** Cellule selon le style déclaré dans la configuration. */
function Cellule({ colonne, ligne }) {
  const v = ligne[colonne.champ];
  const texte = colonne.majuscule ? majuscule(v) : v;
  if (colonne.style === 'code') return <span className="tabular-nums text-ink-soft">{texte}</span>;
  if (colonne.style === 'principal') return <span className={`cellule-principale ${ligne.actif ? 'text-ink' : 'text-muted'}`}>{texte}</span>;
  return <span className={ligne.actif ? 'text-ink-soft' : 'text-muted'}>{texte}</span>;
}

/**
 * Tableau générique.
 * @param cfg        configuration de la liste
 * @param id         identifiant de la liste dans l'API (/referentiels/:id)
 * @param courante   code de la ligne ouverte dans le panneau (surlignée)
 * @param onOuvrir   (code | null, élément déclencheur) : modifier / ajouter
 * @param version    change après un enregistrement : la page se recharge
 * @param refTitre   titre de la liste (focus de secours)
 */
export default function ListeServeur({ cfg, id, courante, onOuvrir, version, refTitre }) {
  const [etat, changer] = useEtatListe(cfg);
  const [saisie, setSaisie] = useState(etat.q);
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [charge, setCharge] = useState(true);
  const [essai, setEssai] = useState(0);
  const appel = useRef(0);

  // La saisie suit l'URL (retour arrière, changement de liste).
  useEffect(() => setSaisie(etat.q), [etat.q, id]);

  // Recherche différée de 250 ms ; l'URL est remplacée, pas empilée.
  useEffect(() => {
    if (saisie.trim() === etat.q) return undefined;
    const t = setTimeout(() => changer({ q: saisie.trim() }, { remplacer: true }), DELAI_RECHERCHE);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saisie]);

  // Chargement de la page demandée ; seule la dernière réponse compte.
  useEffect(() => {
    const n = ++appel.current;
    setCharge(true);
    const p = new URLSearchParams({ tri: etat.tri, sens: etat.sens, etat: etat.etat, page: String(etat.page) });
    if (etat.q) p.set('q', etat.q);
    api(`/referentiels/${id}?${p}`)
      .then((d) => {
        if (n !== appel.current) return;
        setDonnees(d);
        setErreur(null);
        // Page au-delà de la fin (entrée désactivée, recherche) : on se recale.
        if (d.page !== etat.page) changer({ page: d.page }, { remplacer: true });
      })
      .catch((e) => n === appel.current && setErreur(e.message))
      .finally(() => n === appel.current && setCharge(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, etat.q, etat.tri, etat.sens, etat.etat, etat.page, version, essai]);

  function trier(champ) {
    if (etat.tri === champ) changer({ sens: etat.sens === 'asc' ? 'desc' : 'asc' });
    else changer({ tri: champ, sens: 'asc' });
  }

  const compte = donnees?.compte;
  const lignes = donnees?.lignes ?? [];
  const premierChargement = !donnees && charge;

  return (
    <div>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 ref={refTitre} tabIndex={-1} className="text-20 font-semibold text-ink">
            {cfg.titre}
          </h2>
          <p className="text-13 text-muted tabular-nums" aria-live="polite">
            {compte
              ? `${compte.total} ${compte.total > 1 ? 'références' : 'référence'}${
                  compte.desactives ? ` · ${compte.desactives} désactivé${cfg.nom.feminin ? 'e' : ''}${compte.desactives > 1 ? 's' : ''}` : ''
                }`
              : ' '}
          </p>
        </div>
        {cfg.ajout && (
          <Bouton onClick={(e) => onOuvrir(null, e.currentTarget)}>
            <Icone nom="plus" taille="sm" />
            Ajouter
          </Bouton>
        )}
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Recherche
          valeur={saisie}
          onChange={setSaisie}
          libelle={`Rechercher ${cfg.nom.feminin ? 'une' : 'un'} ${cfg.nom.un}`}
          className="min-w-0 flex-1"
        />
        <PucesFiltre
          valeurs={Object.values(ETATS)}
          valeur={ETATS[etat.etat]}
          onChange={(v) => changer({ etat: Object.keys(ETATS).find((k) => ETATS[k] === v) })}
          libelle="Filtrer par état"
        />
      </div>

      {erreur ? (
        <Vide texte={`La liste n'a pas pu être chargée : ${erreur}`} action={() => setEssai((n) => n + 1)} libelleAction="Réessayer" className="mt-4" />
      ) : (
        <table className="mt-4 w-full text-left text-14" aria-busy={charge}>
          <caption className="sr-only">
            {cfg.titre}
            {etat.q ? `, recherche « ${etat.q} »` : ''}
            {etat.etat !== 'tous' ? `, ${ETATS[etat.etat].toLowerCase()}` : ''}, page {donnees?.page ?? etat.page}
          </caption>
          <thead>
            <tr className="text-13 text-muted">
              {cfg.colonnes.map((c) => {
                const actif = etat.tri === c.champ;
                return (
                  <th
                    key={c.champ}
                    scope="col"
                    aria-sort={actif ? (etat.sens === 'asc' ? 'ascending' : 'descending') : c.triable ? 'none' : undefined}
                    className="pb-2 pr-4 font-normal first:pl-3"
                  >
                    {c.triable ? (
                      <button type="button" onClick={() => trier(c.champ)} className="ui-interactif tri-colonne" data-actif={actif || undefined}>
                        {c.titre}
                        <Icone nom={actif && etat.sens === 'desc' ? 'haut' : 'bas'} taille="sm" className={actif ? '' : 'invisible'} />
                      </button>
                    ) : (
                      c.titre
                    )}
                  </th>
                );
              })}
              <th scope="col" className="pb-2 font-normal">
                Statut
              </th>
              <th scope="col" className="w-controle pb-2">
                <span className="sr-only">Modifier</span>
              </th>
            </tr>
          </thead>
          <tbody className="corps-liste" data-charge={(charge && !premierChargement) || undefined}>
            {premierChargement &&
              Array.from({ length: 6 }, (_, i) => (
                <tr key={i} className="ligne-tableau">
                  {[...cfg.colonnes, { champ: 's' }, { champ: 'm' }].map((c) => (
                    <td key={c.champ} className="h-ligne-tableau pr-4">
                      <Squelette className="h-3 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))}
            {!premierChargement &&
              // Clic sur toute la ligne à la souris ; au clavier, le bouton
              // crayon (son clic remonte jusqu'à la ligne).
              lignes.map((l) => (
                <tr
                  key={l.code}
                  className="ligne-tableau ligne-referentiel"
                  data-courante={l.code === courante || undefined}
                  onClick={(e) => onOuvrir(l.code, e.currentTarget.querySelector('[data-modifier]'))}
                >
                  {cfg.colonnes.map((c) => (
                    <td key={c.champ} className="h-ligne-tableau pr-4 first:pl-3">
                      <Cellule colonne={c} ligne={l} />
                    </td>
                  ))}
                  <td className="pr-4">
                    <Pastille ton={l.actif ? 'succes' : 'neutre'}>{l.actif ? 'Actif' : 'Désactivé'}</Pastille>
                  </td>
                  <td className="pr-1 text-right">
                    <button
                      type="button"
                      className="ui-interactif btn btn-icone btn-icone-nu"
                      aria-label={`Modifier ${l.libelle}`}
                      title="Modifier"
                      data-modifier
                    >
                      <Icone nom="crayon" taille="sm" />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      )}

      {!premierChargement && !erreur && lignes.length === 0 && (
        <Vide
          texte={
            etat.q
              ? `Aucun${cfg.nom.feminin ? 'e' : ''} ${cfg.nom.un} ne correspond à « ${etat.q} ».`
              : etat.etat === 'desactives'
                ? `Aucun${cfg.nom.feminin ? 'e' : ''} ${cfg.nom.un} n'est désactivé${cfg.nom.feminin ? 'e' : ''}.`
                : `Aucun${cfg.nom.feminin ? 'e' : ''} ${cfg.nom.un} pour l'instant.`
          }
          action={etat.q || etat.etat !== 'tous' ? () => changer({ q: '', etat: 'tous' }) : undefined}
          libelleAction="Tout afficher"
        />
      )}

      {donnees && !erreur && (
        <Pagination page={donnees.page} pages={donnees.pages} total={donnees.total} parPage={donnees.parPage} onPage={(page) => changer({ page })} />
      )}
    </div>
  );
}
