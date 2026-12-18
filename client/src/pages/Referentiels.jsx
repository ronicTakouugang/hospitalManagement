// Référentiels (administrateur) : quatre listes, un seul écran.
// Tout est générique : la liste (ListeServeur), le panneau (PanneauLateral)
// et le formulaire ci-dessous sont pilotés par commun/referentiels.js.
// Aucune suppression : une entrée se désactive.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMessages } from '../contexte/Messages.jsx';
import { api, ErreurApi } from '../api.js';
import ListeServeur from '../composants/ListeServeur.jsx';
import PanneauLateral from '../composants/PanneauLateral.jsx';
import { Bouton, Champ, Interrupteur, Panneau, Squelette } from '../composants/Ui.jsx';
import { REFERENTIELS, majuscule, validerEntree } from '../../../commun/referentiels.js';

const IDS = Object.keys(REFERENTIELS);

// ---------------------------------------------------------------------
// Navigation entre les listes
// ---------------------------------------------------------------------
function Listes({ courante, comptes, onAller }) {
  return (
    <Panneau as="nav" aria-label="Listes de référence" className="sticky top-6 px-3 pb-5 pt-5">
      <p className="px-3 text-13 font-semibold text-ink-soft">Listes de référence</p>
      <ul className="mt-2 space-y-1">
        {IDS.map((id) => (
          <li key={id}>
            <Link
              to={`/referentiels/${id}`}
              aria-current={id === courante ? 'page' : undefined}
              onClick={(e) => onAller(e, id)}
              className="ui-interactif entree-liste"
            >
              <span className="flex-1">{REFERENTIELS[id].titre}</span>
              <span className="text-13 text-muted tabular-nums">{comptes?.[id]?.total ?? ''}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mx-3 mt-4 border-t border-line pt-4 text-13 text-muted">
        Rien ne se supprime ici : une entrée désactivée n'est plus proposée à la saisie, mais reste lisible partout où elle sert déjà.
      </p>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Formulaire d'une entrée (ajout ou modification), décrit par la config
// ---------------------------------------------------------------------
function valeursInitiales(cfg, entree) {
  const v = Object.fromEntries(cfg.champs.map((c) => [c.champ, entree?.[c.champ] ?? '']));
  if (cfg.code.saisi) v.code = entree?.code ?? '';
  return v;
}

function Formulaire({ cfg, id, code, onModifie, onCharge, onEnregistre, onAnnuler }) {
  const { succes, erreur } = useMessages();
  const signaler = useRef(erreur);
  signaler.current = erreur;
  const creation = code === null;
  const [lu, setLu] = useState(creation ? { entree: null, usage: 0 } : null);
  const [valeurs, setValeurs] = useState(() => valeursInitiales(cfg, null));
  const [actif, setActif] = useState(true);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const initial = useRef({ valeurs: valeursInitiales(cfg, null), actif: true });

  useEffect(() => {
    if (creation) return undefined;
    let vivant = true;
    api(`/referentiels/${id}/${encodeURIComponent(code)}`)
      .then((d) => {
        if (!vivant) return;
        const v = valeursInitiales(cfg, d.entree);
        initial.current = { valeurs: v, actif: d.entree.actif };
        setValeurs(v);
        setActif(d.entree.actif);
        setLu(d);
        onCharge(d.entree);
      })
      .catch((e) => vivant && signaler.current(e.message));
    return () => {
      vivant = false;
    };
  }, [cfg, id, code, creation, onCharge]);

  const modifie =
    actif !== initial.current.actif || Object.keys(valeurs).some((k) => valeurs[k] !== initial.current.valeurs[k]);
  useEffect(() => onModifie(modifie), [modifie, onModifie]);

  function changer(champ, v) {
    setValeurs((x) => ({ ...x, [champ]: v }));
    if (erreurs[champ]) setErreurs((x) => ({ ...x, [champ]: undefined }));
  }

  async function enregistrer(e) {
    e.preventDefault();
    const { erreurs: locales } = validerEntree(cfg, valeurs, { creation });
    if (Object.keys(locales).length) {
      setErreurs(locales);
      erreur('Vérifiez les champs signalés.');
      return;
    }
    setEnvoi(true);
    try {
      const r = creation
        ? await api(`/referentiels/${id}`, { methode: 'POST', corps: { valeurs, actif } })
        : await api(`/referentiels/${id}/${encodeURIComponent(code)}`, { methode: 'PATCH', corps: { valeurs, actif } });
      succes(r.message);
      onEnregistre(r.entree);
    } catch (err) {
      if (err instanceof ErreurApi && err.erreurs) setErreurs(err.erreurs);
      erreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  if (!lu) {
    return (
      <div className="space-y-5" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <Squelette className="h-3 w-1/3" />
            <Squelette className="h-10 w-full" />
          </div>
        ))}
      </div>
    );
  }

  const nom = cfg.nom;
  const pronom = nom.feminin ? 'La' : 'Le';
  return (
    <form onSubmit={enregistrer} noValidate className="formulaire-compact">
      <div className="space-y-3">
        {cfg.code.saisi && creation ? (
          <Champ
            libelle={cfg.code.libelle}
            requis
            value={valeurs.code}
            onChange={(e) => changer('code', e.target.value.toUpperCase())}
            maxLength={5}
            autoComplete="off"
            aide={cfg.code.aide}
            erreur={erreurs.code}
          />
        ) : (
          <Champ
            libelle={cfg.code.libelle ?? 'Code'}
            readOnly
            value={creation ? '' : code}
            placeholder={creation ? "Attribué à l'enregistrement" : undefined}
            aide={creation ? 'Formé à partir du libellé, non modifiable ensuite.' : 'Attribué à la création, non modifiable.'}
          />
        )}

        {cfg.champs.map((c) =>
          c.type === 'choix' ? (
            <Champ
              key={c.champ}
              libelle={c.libelle}
              requis
              as="select"
              value={valeurs[c.champ]}
              onChange={(e) => changer(c.champ, e.target.value)}
              data-vide={valeurs[c.champ] ? undefined : 'true'}
              erreur={erreurs[c.champ]}
            >
              <option value="" disabled>
                Choisir
              </option>
              {c.options.map((o) => (
                <option key={o} value={o}>
                  {majuscule(o)}
                </option>
              ))}
            </Champ>
          ) : (
            <Champ
              key={c.champ}
              libelle={c.libelle}
              requis={c.modifiable !== false}
              readOnly={c.modifiable === false}
              value={c.majuscule ? majuscule(valeurs[c.champ]) : valeurs[c.champ]}
              onChange={(e) => changer(c.champ, e.target.value)}
              maxLength={c.max}
              placeholder={c.placeholder}
              inputMode={c.inputMode}
              autoComplete="off"
              erreur={erreurs[c.champ]}
            />
          ),
        )}
        {cfg.verrou && <p className="text-13 text-muted">{cfg.verrou}</p>}
      </div>

      <div className="mt-4 flex items-center gap-4 border-y border-line py-3">
        <div className="min-w-0 flex-1">
          <p id={`actif-${id}`} className="text-14 font-semibold text-ink">
            {actif ? (nom.feminin ? 'Active' : 'Actif') : nom.feminin ? 'Désactivée' : 'Désactivé'}
          </p>
          <p className="text-13 text-muted">{actif ? cfg.saisie : `N'est plus ${cfg.saisie.charAt(0).toLowerCase()}${cfg.saisie.slice(1)}`}</p>
        </div>
        <Interrupteur actif={actif} onChange={setActif} libelle={`${majuscule(nom.un)} ${nom.feminin ? 'active' : 'actif'}`} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Bouton variante="contour" onClick={onAnnuler}>
          Annuler
        </Bouton>
        <Bouton type="submit" disabled={envoi || (!creation && !modifie)}>
          {envoi ? 'Enregistrement…' : creation ? 'Ajouter' : 'Enregistrer'}
        </Bouton>
      </div>

      {!creation && (
        <div className="mt-4 rounded-carte bg-sunken px-4 py-3">
          <p className="text-14 font-semibold text-ink">Pourquoi pas de suppression</p>
          <p className="mt-1 text-13 text-ink-soft">
            {cfg.phraseUsage(lu.usage)}{' '}
            {lu.usage
              ? `${pronom} supprimer effacerait une partie de l'historique, et la base le refuserait de toute façon.`
              : "Rien à protéger pour l'instant, mais la règle est la même pour toutes les entrées."}{' '}
            {`${pronom} désactiver ${pronom.toLowerCase()} retire des listes de saisie sans toucher au passé.`}
          </p>
        </div>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------
export default function Referentiels() {
  const { liste } = useParams();
  const naviguer = useNavigate();
  const [comptes, setComptes] = useState(null);
  const [version, setVersion] = useState(0);
  // Panneau : { code (null = ajout), origine (bouton d'où l'on vient) }
  const [ouverture, setOuverture] = useState(null);
  const [modifie, setModifie] = useState(false);
  // Action suspendue en attendant la confirmation (fermer, ouvrir, changer de liste)
  const [enAttente, setEnAttente] = useState(null);
  const [libelleOuvert, setLibelleOuvert] = useState('');
  const refTitre = useRef(null);
  const cfg = REFERENTIELS[liste];

  useEffect(() => {
    api('/referentiels')
      .then((d) => setComptes(d.listes))
      .catch(() => {});
  }, [version]);

  // Changer de liste ferme le panneau (déjà confirmé à ce stade).
  useEffect(() => {
    setOuverture(null);
    setModifie(false);
    setEnAttente(null);
  }, [liste]);

  // Quitter la page avec une saisie en cours : le navigateur demande.
  useEffect(() => {
    if (!modifie) return undefined;
    const garde = (e) => e.preventDefault();
    window.addEventListener('beforeunload', garde);
    return () => window.removeEventListener('beforeunload', garde);
  }, [modifie]);

  const fermer = useCallback(() => {
    setOuverture(null);
    setModifie(false);
    setEnAttente(null);
  }, []);

  /** Exécute une action tout de suite, ou après confirmation si saisie en cours. */
  function proteger(action) {
    if (modifie) setEnAttente(() => action);
    else action();
  }

  function ouvrir(code, origine) {
    if (ouverture && ouverture.code === code && code !== null) return;
    proteger(() => {
      setModifie(false);
      setEnAttente(null);
      setLibelleOuvert('');
      setOuverture({ code, origine });
    });
  }

  function aller(e, id) {
    if (!modifie) return;
    e.preventDefault();
    setEnAttente(() => () => naviguer(`/referentiels/${id}`));
  }

  const surModifie = useCallback((m) => setModifie(m), []);
  const surCharge = useCallback(
    (entree) => {
      const col = cfg?.colonnes.find((c) => c.champ === 'libelle');
      setLibelleOuvert(col?.majuscule ? majuscule(entree.libelle) : entree.libelle);
    },
    [cfg],
  );

  if (!cfg) return <Navigate to={`/referentiels/${IDS[0]}`} replace />;

  const ajout = ouverture?.code === null;
  return (
    <div className="grille-referentiels grid items-start gap-5" data-panneau={Boolean(ouverture)}>
      <Listes courante={liste} comptes={comptes} onAller={aller} />

      <Panneau className="min-w-0 px-6 pb-5 pt-6">
        <ListeServeur
          key={liste}
          cfg={cfg}
          id={liste}
          courante={ouverture?.code ?? undefined}
          onOuvrir={ouvrir}
          version={version}
          refTitre={refTitre}
        />
      </Panneau>

      {ouverture && (
        <PanneauLateral
          key={`${liste}:${ouverture.code ?? '+'}`}
          titre={ajout ? `Ajouter ${cfg.nom.feminin ? 'une' : 'un'} ${cfg.nom.un}` : 'Modifier'}
          sousTitre={ajout ? null : libelleOuvert || ' '}
          onDemandeFermeture={() => proteger(fermer)}
          confirmation={enAttente ? 'Les changements de ce panneau ne sont pas enregistrés.' : null}
          onAbandonner={() => enAttente?.()}
          onReprendre={() => setEnAttente(null)}
          origine={ouverture.origine}
          secours={() => refTitre.current}
          className="sticky top-6"
        >
          <Formulaire
            cfg={cfg}
            id={liste}
            code={ouverture.code}
            onModifie={surModifie}
            onCharge={surCharge}
            onAnnuler={fermer}
            onEnregistre={() => {
              setVersion((v) => v + 1);
              fermer();
            }}
          />
        </PanneauLateral>
      )}
    </div>
  );
}
