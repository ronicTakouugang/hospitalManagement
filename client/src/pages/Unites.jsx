// Unités et lits (administrateur). Trois colonnes : la liste des unités et
// leur occupation, l'unité ouverte (dans l'URL), et le panneau latéral du
// référentiel pour ajouter un lit, modifier ou créer une unité, ou changer
// de responsable. Aucune suppression : un lit se met hors service, une
// unité qu'on n'utilise plus se vide de ses lits.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMessages } from '../contexte/Messages.jsx';
import { api, ErreurApi } from '../api.js';
import PanneauLateral from '../composants/PanneauLateral.jsx';
import {
  BarreProgression,
  Bouton,
  BoutonIcone,
  Champ,
  Icone,
  Interrupteur,
  Monogramme,
  Panneau,
  Pastille,
  Squelette,
  Vide,
} from '../composants/Ui.jsx';
import { majusculeInitiale } from '../outils/format.js';
import { TYPES_LIT, prochainNumero, tauxOccupation, validerLit, validerUnite } from '../../../commun/unites.js';

const ETATS = {
  occupe: { libelle: 'Occupé', ton: 'accent' },
  libre: { libelle: 'Libre', ton: 'succes' },
  hs: { libelle: 'Hors service', ton: 'neutre' },
};
const etatDe = (l) => (l.horsService ? 'hs' : l.sejour ? 'occupe' : 'libre');
const lieu = (u) => `${u.batiment} · ${u.etage === 0 ? 'rez-de-chaussée' : `étage ${u.etage}`} · code ${u.code}`;
const NOUVELLE = '__nouvelle__';

// ---------------------------------------------------------------------
// Colonne de gauche : les unités et leur occupation
// ---------------------------------------------------------------------
function ListeUnites({ unites, courante, onAller, onCreer }) {
  return (
    <Panneau as="nav" aria-label="Unités de soins" className="sticky top-6 px-3 pb-5 pt-5">
      <div className="flex items-center justify-between gap-3 px-3">
        <p className="text-14 font-semibold text-ink">
          {unites ? `${unites.length} ${unites.length > 1 ? 'unités' : 'unité'}` : 'Unités'}
        </p>
        <BoutonIcone icone="plus" variante="primaire" libelle="Créer une unité" onClick={(e) => onCreer(e.currentTarget)} />
      </div>
      {!unites ? (
        <div className="mt-4 space-y-4 px-3" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2">
              <Squelette className="h-4 w-2/3" />
              <Squelette className="h-2 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <ul className="mt-3 space-y-1">
          {unites.map((u) => (
            <li key={u.code}>
              <Link
                to={`/unites/${u.code}`}
                aria-current={u.code === courante ? 'page' : undefined}
                onClick={(e) => onAller(e, u.code)}
                className="ui-interactif entree-liste entree-unite"
              >
                <span className="flex w-full items-baseline justify-between gap-3">
                  <span className="truncate">{u.libelle}</span>
                  <span className="text-13 font-normal text-muted tabular-nums">
                    {u.occupes}/{u.lits}
                  </span>
                </span>
                <BarreProgression
                  fine
                  className="w-full"
                  valeur={tauxOccupation(u)}
                  libelle={`Occupation de ${u.libelle}`}
                  texte={`${u.occupes} lits occupés sur ${u.lits}`}
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mx-3 mt-4 border-t border-line pt-4 text-13 text-muted">
        Une unité ne peut pas être supprimée : elle porte des séjours. On la vide de ses lits.
      </p>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Centre : l'unité, son responsable, ses compteurs
// ---------------------------------------------------------------------
function FicheUnite({ u, refTitre, onModifier, onChanger }) {
  const compteurs = [
    ['Lits', u.lits, 'text-ink'],
    ['Occupés', u.occupes, 'text-accent'],
    ['Libres', u.libres, 'text-succes'],
    ['Hors service', u.horsService, 'text-muted'],
    ['Chambres', u.chambres, 'text-ink'],
  ];
  return (
    <Panneau className="px-6 pb-6 pt-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 ref={refTitre} tabIndex={-1} className="text-20 font-semibold text-ink outline-none">
            {u.libelle}
          </h2>
          <p className="text-13 text-muted">{lieu(u)}</p>
        </div>
        <Bouton variante="contour" taille="sm" onClick={(e) => onModifier(e.currentTarget)}>
          Modifier l'unité
        </Bouton>
      </div>

      <div className="mt-5 flex items-center gap-3 border-y border-line py-4">
        <Monogramme prenom={u.prenomResponsable} nom={u.nomResponsable} />
        <div className="min-w-0 flex-1">
          <p className="text-13 text-muted">Responsable d'unité</p>
          <p className="truncate text-14 font-semibold text-ink">
            {u.prenomResponsable} {u.nomResponsable}
          </p>
        </div>
        <Bouton variante="contour" taille="sm" onClick={(e) => onChanger(e.currentTarget)}>
          Changer
        </Bouton>
      </div>

      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
        {compteurs.map(([libelle, valeur, couleur]) => (
          <div key={libelle}>
            <dt className="text-13 text-muted">{libelle}</dt>
            <dd className={`text-20 font-semibold tabular-nums ${couleur}`}>{valeur}</dd>
          </div>
        ))}
      </dl>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Centre : les lits. Mettre hors service demande une confirmation ;
// un lit occupé ne peut pas l'être, et la raison est écrite sous le tableau.
// ---------------------------------------------------------------------
function TableLits({ u, lits, onAjouter, onBasculer }) {
  const idRaison = useId();
  const [aConfirmer, setAConfirmer] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const refGarder = useRef(null);
  const refsBoutons = useRef(new Map());

  useEffect(() => {
    if (aConfirmer) refGarder.current?.focus();
  }, [aConfirmer]);

  function rendreFocus(numero) {
    requestAnimationFrame(() => refsBoutons.current.get(numero)?.focus());
  }

  async function confirmer(numero) {
    setEnvoi(true);
    await onBasculer(numero, true);
    setEnvoi(false);
    setAConfirmer(null);
    rendreFocus(numero);
  }

  return (
    <Panneau className="px-6 pb-5 pt-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-16 font-semibold text-ink">Lits de l'unité</h2>
        <Bouton onClick={(e) => onAjouter(e.currentTarget)}>
          <Icone nom="plus" taille="sm" />
          Ajouter un lit
        </Bouton>
      </div>

      {lits.length === 0 ? (
        <Vide
          className="mt-4"
          texte={`${u.libelle} n'a encore aucun lit. Ajoutez le premier pour pouvoir y placer des patients.`}
          action={(e) => onAjouter(e.currentTarget)}
          libelleAction="Ajouter un lit"
        />
      ) : (
        <table className="mt-4 w-full text-left text-14">
          <caption className="sr-only">Lits de l'unité {u.libelle}</caption>
          <thead>
            <tr className="text-13 text-muted">
              <th scope="col" className="pb-2 font-normal">
                Lit
              </th>
              <th scope="col" className="pb-2 font-normal">
                Chambre
              </th>
              <th scope="col" className="pb-2 font-normal">
                État
              </th>
              <th scope="col" className="pb-2 font-normal">
                Occupant
              </th>
              <th scope="col" className="pb-2 font-normal">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lits.map((l) => {
              const etat = etatDe(l);
              const enConfirmation = aConfirmer === l.numero;
              return [
                <tr key={l.numero} className={`ligne-tableau ${etat === 'hs' ? 'text-muted' : ''}`}>
                  <td className={`py-3 font-semibold ${etat === 'hs' ? 'text-ink-soft' : 'text-ink'}`}>
                    {l.numero}
                    <span className="sr-only">, {l.type}</span>
                  </td>
                  <td className="py-3 text-ink-soft">{l.chambre}</td>
                  <td className="py-3">
                    <Pastille ton={ETATS[etat].ton}>{ETATS[etat].libelle}</Pastille>
                  </td>
                  <td className="py-3">
                    {l.sejour ? (
                      <span className="flex items-center gap-3 text-ink">
                        <Monogramme prenom={l.prenom} nom={l.nom} taille="sm" />
                        {l.prenom} {l.nom}
                      </span>
                    ) : (
                      <span className="text-muted" aria-label="Aucun occupant">
                        —
                      </span>
                    )}
                  </td>
                  <td className="py-3 text-right">
                    {etat === 'hs' ? (
                      <Bouton
                        ref={(b) => refsBoutons.current.set(l.numero, b)}
                        variante="contour"
                        taille="sm"
                        onClick={async () => {
                          await onBasculer(l.numero, false);
                          rendreFocus(l.numero);
                        }}
                      >
                        Remettre en service
                      </Bouton>
                    ) : (
                      <Bouton
                        ref={(b) => refsBoutons.current.set(l.numero, b)}
                        variante="contour"
                        taille="sm"
                        disabled={etat === 'occupe' || enConfirmation}
                        aria-describedby={etat === 'occupe' ? idRaison : undefined}
                        aria-label={`Mettre le lit ${l.numero} hors service`}
                        onClick={() => setAConfirmer(l.numero)}
                      >
                        Mettre hors service
                      </Bouton>
                    )}
                  </td>
                </tr>,
                enConfirmation && (
                  <tr key={`${l.numero}-confirmation`}>
                    <td colSpan={5} className="pb-3">
                      <div role="alert" className="rounded-carte bg-attente-fond px-4 py-3">
                        <p className="text-14 font-semibold text-ink">Mettre le lit {l.numero} hors service ?</p>
                        <p className="mt-1 text-13 text-ink-soft">
                          Il ne sera plus proposé pour placer un patient. Le responsable de l'unité le verra dès maintenant ; le lit reste visible ici et dans l'historique des séjours.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Bouton
                            ref={refGarder}
                            variante="contour"
                            taille="sm"
                            disabled={envoi}
                            onClick={() => {
                              setAConfirmer(null);
                              rendreFocus(l.numero);
                            }}
                          >
                            Garder en service
                          </Bouton>
                          <Bouton variante="danger-doux" taille="sm" disabled={envoi} onClick={() => confirmer(l.numero)}>
                            {envoi ? 'Mise hors service…' : 'Mettre hors service'}
                          </Bouton>
                        </div>
                      </div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      )}

      <p id={idRaison} className="mt-3 border-t border-line pt-4 text-13 text-muted">
        Un lit occupé ne peut pas être mis hors service : il faut d'abord enregistrer la sortie du patient.
      </p>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Panneau : boutons du bas et suivi des modifications
// ---------------------------------------------------------------------
function BoutonsPanneau({ onAnnuler, envoi, desactive, libelle, libelleEnvoi }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      <Bouton variante="contour" onClick={onAnnuler}>
        Annuler
      </Bouton>
      <Bouton type="submit" disabled={envoi || desactive}>
        {envoi ? libelleEnvoi : libelle}
      </Bouton>
    </div>
  );
}

/** État d'un formulaire : valeurs, erreurs, « modifié » remonté au parent. */
function useFormulaire(initiales, onModifie) {
  const initial = useRef(initiales);
  const [valeurs, setValeurs] = useState(initiales);
  const [erreurs, setErreurs] = useState({});
  const modifie = Object.keys(valeurs).some((k) => valeurs[k] !== initial.current[k]);
  useEffect(() => onModifie(modifie), [modifie, onModifie]);
  const changer = (champ, v) => {
    setValeurs((x) => ({ ...x, [champ]: v }));
    setErreurs((x) => (x[champ] ? { ...x, [champ]: undefined } : x));
  };
  return { valeurs, setValeurs, erreurs, setErreurs, changer, modifie };
}

// ---------------------------------------------------------------------
// Panneau : ajouter un lit
// ---------------------------------------------------------------------
function FormulaireLit({ u, lits, onModifie, onAnnuler, onEnregistre }) {
  const { succes, erreur } = useMessages();
  const numeros = lits.map((l) => l.numero);
  const chambres = [...new Set(lits.map((l) => l.chambre))];
  const chambreDefaut = chambres.at(-1) ?? NOUVELLE;
  const f = useFormulaire(
    {
      choixChambre: chambreDefaut,
      nouvelleChambre: '',
      numero: chambreDefaut === NOUVELLE ? '' : prochainNumero(chambreDefaut, numeros),
      type: 'standard',
      disponible: true,
    },
    onModifie,
  );
  const [envoi, setEnvoi] = useState(false);
  const v = f.valeurs;
  const chambre = v.choixChambre === NOUVELLE ? v.nouvelleChambre.trim().toUpperCase() : v.choixChambre;

  function choisirChambre(c) {
    f.changer('choixChambre', c);
    f.changer('numero', c === NOUVELLE ? '' : prochainNumero(c, numeros));
  }

  async function envoyer(e) {
    e.preventDefault();
    const corps = { chambre, numero: v.numero, type: v.type, disponible: v.disponible };
    const { erreurs } = validerLit(corps, numeros);
    if (Object.keys(erreurs).length) {
      f.setErreurs(erreurs);
      erreur('Vérifiez les champs signalés.');
      return;
    }
    setEnvoi(true);
    try {
      const r = await api(`/unites/${encodeURIComponent(u.code)}/lits`, { methode: 'POST', corps });
      succes(r.message);
      onEnregistre();
    } catch (err) {
      if (err instanceof ErreurApi && err.erreurs) f.setErreurs(err.erreurs);
      erreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={envoyer} noValidate className="formulaire-compact">
      <div className="space-y-3">
        <Champ
          libelle="Chambre"
          requis
          as="select"
          value={v.choixChambre}
          onChange={(e) => choisirChambre(e.target.value)}
          erreur={v.choixChambre === NOUVELLE ? undefined : f.erreurs.chambre}
        >
          {chambres.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value={NOUVELLE}>Nouvelle chambre…</option>
        </Champ>
        {v.choixChambre === NOUVELLE && (
          <Champ
            libelle="Numéro de la nouvelle chambre"
            requis
            value={v.nouvelleChambre}
            onChange={(e) => {
              const c = e.target.value.toUpperCase();
              f.changer('nouvelleChambre', c);
              f.changer('numero', c.trim() ? prochainNumero(c.trim(), numeros) : '');
            }}
            maxLength={6}
            inputMode="numeric"
            autoComplete="off"
            erreur={f.erreurs.chambre}
          />
        )}
        <Champ
          libelle="Numéro du lit"
          requis
          value={v.numero}
          onChange={(e) => f.changer('numero', e.target.value.toUpperCase())}
          maxLength={10}
          autoComplete="off"
          aide="Le numéro doit être unique dans toute l'unité."
          erreur={f.erreurs.numero}
        />
        <Champ libelle="Type de lit" requis as="select" value={v.type} onChange={(e) => f.changer('type', e.target.value)} erreur={f.erreurs.type}>
          {TYPES_LIT.map((t) => (
            <option key={t} value={t}>
              {majusculeInitiale(t)}
            </option>
          ))}
        </Champ>
      </div>

      <div className="mt-4 flex items-center gap-4 border-y border-line py-3">
        <div className="min-w-0 flex-1">
          <p className="text-14 font-semibold text-ink">Disponible tout de suite</p>
          <p className="text-13 text-muted">Sinon il est créé hors service</p>
        </div>
        <Interrupteur actif={v.disponible} onChange={(x) => f.changer('disponible', x)} libelle="Disponible tout de suite" />
      </div>

      <BoutonsPanneau onAnnuler={onAnnuler} envoi={envoi} libelle="Créer" libelleEnvoi="Création…" />
    </form>
  );
}

// ---------------------------------------------------------------------
// Panneau : créer ou modifier une unité
// ---------------------------------------------------------------------
function useCandidats() {
  const [candidats, setCandidats] = useState(null);
  useEffect(() => {
    let vivant = true;
    api('/unites/responsables')
      .then((d) => vivant && setCandidats(d.candidats))
      .catch(() => vivant && setCandidats([]));
    return () => {
      vivant = false;
    };
  }, []);
  return candidats;
}

const AUCUN_CANDIDAT =
  "Aucun responsable d'unité n'est disponible : chacun dirige déjà une unité. Il faut d'abord enregistrer un membre du personnel avec la fonction « responsable d'unité ».";

function FormulaireUnite({ u, onModifie, onAnnuler, onEnregistre }) {
  const { succes, erreur } = useMessages();
  const creation = !u;
  const candidats = useCandidats();
  const f = useFormulaire(
    {
      code: '',
      libelle: u?.libelle ?? '',
      batiment: u?.batiment ?? '',
      etage: u ? String(u.etage) : '',
      telephone: u?.telephone ?? '',
      responsable: '',
    },
    onModifie,
  );
  const [envoi, setEnvoi] = useState(false);
  const v = f.valeurs;

  async function envoyer(e) {
    e.preventDefault();
    const { erreurs } = validerUnite(v, { creation });
    if (Object.keys(erreurs).length) {
      f.setErreurs(erreurs);
      erreur('Vérifiez les champs signalés.');
      return;
    }
    setEnvoi(true);
    try {
      const r = creation
        ? await api('/unites', { methode: 'POST', corps: v })
        : await api(`/unites/${encodeURIComponent(u.code)}`, { methode: 'PATCH', corps: v });
      succes(r.message);
      onEnregistre(r.code ?? u.code);
    } catch (err) {
      if (err instanceof ErreurApi && err.erreurs) f.setErreurs(err.erreurs);
      erreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  if (creation && candidats === null) {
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
  if (creation && candidats.length === 0) {
    return (
      <div>
        <p className="text-14 text-ink-soft">{AUCUN_CANDIDAT}</p>
        <p className="mt-3 text-13 text-muted">Une unité a toujours un responsable : elle ne peut pas être créée sans lui.</p>
        <Bouton variante="contour" plein className="mt-4" onClick={onAnnuler}>
          Fermer
        </Bouton>
      </div>
    );
  }

  return (
    <form onSubmit={envoyer} noValidate className="formulaire-compact">
      <div className="space-y-3">
        {creation ? (
          <Champ
            libelle="Code"
            requis
            value={v.code}
            onChange={(e) => f.changer('code', e.target.value.toUpperCase())}
            maxLength={10}
            autoComplete="off"
            aide="De 2 à 10 lettres ou chiffres. Il ne pourra plus changer."
            erreur={f.erreurs.code}
          />
        ) : (
          <Champ libelle="Code" readOnly value={u.code} aide="Attribué à la création, non modifiable." />
        )}
        <Champ libelle="Nom de l'unité" requis value={v.libelle} onChange={(e) => f.changer('libelle', e.target.value)} maxLength={80} erreur={f.erreurs.libelle} />
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Bâtiment" requis value={v.batiment} onChange={(e) => f.changer('batiment', e.target.value)} maxLength={30} erreur={f.erreurs.batiment} />
          <Champ
            libelle="Étage"
            requis
            value={v.etage}
            onChange={(e) => f.changer('etage', e.target.value)}
            inputMode="numeric"
            maxLength={3}
            erreur={f.erreurs.etage}
          />
        </div>
        <Champ
          libelle="Téléphone de l'unité"
          value={v.telephone}
          onChange={(e) => f.changer('telephone', e.target.value)}
          inputMode="tel"
          maxLength={20}
          erreur={f.erreurs.telephone}
        />
        {creation && (
          <Champ
            libelle="Responsable"
            requis
            as="select"
            value={v.responsable}
            onChange={(e) => f.changer('responsable', e.target.value)}
            data-vide={v.responsable ? undefined : 'true'}
            aide="Seuls les responsables d'unité qui n'en dirigent aucune sont proposés."
            erreur={f.erreurs.responsable}
          >
            <option value="" disabled>
              Choisir
            </option>
            {candidats.map((c) => (
              <option key={c.matricule} value={c.matricule}>
                {c.prenom} {c.nom}
              </option>
            ))}
          </Champ>
        )}
      </div>
      <BoutonsPanneau
        onAnnuler={onAnnuler}
        envoi={envoi}
        desactive={!creation && !f.modifie}
        libelle={creation ? 'Créer' : 'Enregistrer'}
        libelleEnvoi="Enregistrement…"
      />
    </form>
  );
}

// ---------------------------------------------------------------------
// Panneau : changer de responsable (on remplace, on ne vide jamais)
// ---------------------------------------------------------------------
function FormulaireResponsable({ u, onModifie, onAnnuler, onEnregistre }) {
  const { succes, erreur } = useMessages();
  const candidats = useCandidats();
  const f = useFormulaire({ responsable: '' }, onModifie);
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const refGarder = useRef(null);
  const choisi = candidats?.find((c) => c.matricule === f.valeurs.responsable);
  const actuel = `${u.prenomResponsable} ${u.nomResponsable}`;

  useEffect(() => {
    if (confirmer) refGarder.current?.focus();
  }, [confirmer]);

  function demander(e) {
    e.preventDefault();
    if (!choisi) {
      f.setErreurs({ responsable: 'Choisissez le nouveau responsable.' });
      erreur('Choisissez le nouveau responsable.');
      return;
    }
    setConfirmer(true);
  }

  async function remplacer() {
    setEnvoi(true);
    try {
      const r = await api(`/unites/${encodeURIComponent(u.code)}/responsable`, { methode: 'PUT', corps: { matricule: choisi.matricule } });
      succes(r.message);
      onEnregistre();
    } catch (err) {
      if (err instanceof ErreurApi && err.erreurs) f.setErreurs(err.erreurs);
      erreur(err.message);
      setConfirmer(false);
    } finally {
      setEnvoi(false);
    }
  }

  const regle = (
    <div className="mt-4 rounded-carte bg-sunken px-4 py-3">
      <p className="text-14 font-semibold text-ink">La règle</p>
      <p className="mt-1 text-13 text-ink-soft">
        Seul un membre du personnel dont la fonction est « responsable d'unité » peut être désigné. Une unité en a toujours un : on remplace, on ne retire pas.
      </p>
    </div>
  );

  if (candidats === null) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Squelette className="h-3 w-1/3" />
        <Squelette className="h-10 w-full" />
      </div>
    );
  }
  if (candidats.length === 0) {
    return (
      <div>
        <p className="text-14 text-ink-soft">{AUCUN_CANDIDAT}</p>
        <p className="mt-3 text-13 text-muted">{actuel} reste responsable de l'unité.</p>
        <Bouton variante="contour" plein className="mt-4" onClick={onAnnuler}>
          Fermer
        </Bouton>
        {regle}
      </div>
    );
  }

  return (
    <form onSubmit={demander} noValidate className="formulaire-compact">
      <div className="flex items-center gap-3 pb-4">
        <Monogramme prenom={u.prenomResponsable} nom={u.nomResponsable} taille="sm" />
        <p className="text-14 text-ink-soft">
          Aujourd'hui : <span className="font-semibold text-ink">{actuel}</span>
        </p>
      </div>
      <Champ
        libelle="Nouveau responsable"
        requis
        as="select"
        value={f.valeurs.responsable}
        onChange={(e) => {
          f.changer('responsable', e.target.value);
          setConfirmer(false);
        }}
        data-vide={f.valeurs.responsable ? undefined : 'true'}
        disabled={confirmer}
        aide={choisi?.uniteActuelle ? `Rattaché aujourd'hui à ${choisi.uniteActuelle} : il passera dans cette unité.` : "Seuls les responsables d'unité qui n'en dirigent aucune sont proposés."}
        erreur={f.erreurs.responsable}
      >
        <option value="" disabled>
          Choisir
        </option>
        {candidats.map((c) => (
          <option key={c.matricule} value={c.matricule}>
            {c.prenom} {c.nom}
          </option>
        ))}
      </Champ>

      {confirmer ? (
        <div role="alert" className="mt-4 rounded-carte bg-attente-fond px-4 py-3">
          <p className="text-14 font-semibold text-ink">
            Remplacer {actuel} par {choisi.prenom} {choisi.nom} ?
          </p>
          <p className="mt-1 text-13 text-ink-soft">
            {choisi.prenom} {choisi.nom} prend la main sur les lits et les séjours de l'unité dès maintenant. {actuel} reste dans l'équipe de l'unité, sans la diriger.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Bouton ref={refGarder} variante="contour" taille="sm" disabled={envoi} onClick={() => setConfirmer(false)}>
              Ne pas changer
            </Bouton>
            <Bouton variante="primaire" taille="sm" disabled={envoi} onClick={remplacer}>
              {envoi ? 'Remplacement…' : 'Confirmer le changement'}
            </Bouton>
          </div>
        </div>
      ) : (
        <BoutonsPanneau onAnnuler={onAnnuler} envoi={false} desactive={!choisi} libelle="Remplacer" libelleEnvoi="" />
      )}
      {regle}
    </form>
  );
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------
const TITRES = {
  lit: () => 'Ajouter un lit',
  unite: () => "Modifier l'unité",
  creer: () => 'Créer une unité',
  responsable: () => 'Changer de responsable',
};

export default function Unites() {
  const { code } = useParams();
  const naviguer = useNavigate();
  const { state } = useLocation();
  const { succes, erreur } = useMessages();
  const [unites, setUnites] = useState(null);
  const [detail, setDetail] = useState(null);
  const [version, setVersion] = useState(0);
  // Panneau : { mode: 'lit' | 'unite' | 'creer' | 'responsable', origine }
  const [panneau, setPanneau] = useState(state?.creer ? { mode: 'creer', origine: null } : null);
  const [modifie, setModifie] = useState(false);
  const [enAttente, setEnAttente] = useState(null);
  const refTitre = useRef(null);
  const signaler = useRef(erreur);
  signaler.current = erreur;

  useEffect(() => {
    api('/unites')
      .then((d) => setUnites(d.unites))
      .catch((e) => signaler.current(e.message));
  }, [version]);

  useEffect(() => {
    if (!code) return undefined;
    let vivant = true;
    api(`/unites/${encodeURIComponent(code)}`)
      .then((d) => vivant && setDetail(d))
      .catch((e) => {
        if (!vivant) return;
        setDetail({ introuvable: true });
        signaler.current(e.message);
      });
    return () => {
      vivant = false;
    };
  }, [code, version]);

  // Quitter la page avec une saisie en cours : le navigateur demande.
  useEffect(() => {
    if (!modifie) return undefined;
    const garde = (e) => e.preventDefault();
    window.addEventListener('beforeunload', garde);
    return () => window.removeEventListener('beforeunload', garde);
  }, [modifie]);

  const fermer = useCallback(() => {
    setPanneau(null);
    setModifie(false);
    setEnAttente(null);
  }, []);
  const surModifie = useCallback((m) => setModifie(m), []);

  /** Exécute une action tout de suite, ou après confirmation si saisie en cours. */
  function proteger(action) {
    if (modifie) setEnAttente(() => action);
    else action();
  }

  function ouvrir(mode, origine) {
    if (panneau?.mode === mode) return;
    proteger(() => {
      setModifie(false);
      setEnAttente(null);
      setPanneau({ mode, origine });
    });
  }

  function aller(e, cible) {
    if (cible === code) return;
    e.preventDefault();
    proteger(() => {
      fermer();
      naviguer(`/unites/${cible}`);
    });
  }

  async function basculer(numero, horsService) {
    try {
      const r = await api(`/unites/${encodeURIComponent(code)}/lits/${encodeURIComponent(numero)}`, {
        methode: 'PATCH',
        corps: { horsService },
      });
      succes(r.message);
    } catch (e) {
      erreur(e.message);
    }
    setVersion((x) => x + 1);
  }

  if (!code && unites?.length) return <Navigate to={`/unites/${unites[0].code}`} replace state={state} />;

  const u = detail && !detail.introuvable && detail.unite.code === code ? detail.unite : null;
  const charge = Boolean(u);
  return (
    <div className="grille-unites grid items-start gap-5" data-panneau={Boolean(panneau)}>
      <ListeUnites unites={unites} courante={code} onAller={aller} onCreer={(o) => ouvrir('creer', o)} />

      <div className="min-w-0 space-y-5">
        {!code && unites?.length === 0 ? (
          <Panneau className="px-6 py-6">
            <Vide
              texte="Aucune unité de soins n'est encore créée. Il faut d'abord un responsable d'unité, puis l'unité, puis ses lits."
              action={(e) => ouvrir('creer', e.currentTarget)}
              libelleAction="Créer la première unité"
            />
          </Panneau>
        ) : detail?.introuvable ? (
          <Panneau className="px-6 py-6">
            <Vide texte="Cette unité n'existe pas ou plus." action={() => naviguer('/unites')} libelleAction="Revenir à la première unité" />
          </Panneau>
        ) : !charge ? (
          <>
            <Panneau className="space-y-4 px-6 py-6" aria-busy="true">
              <Squelette className="h-6 w-1/3" />
              <Squelette className="h-4 w-1/2" />
              <Squelette className="h-12 w-full" />
            </Panneau>
            <Panneau className="space-y-3 px-6 py-6" aria-busy="true">
              {[0, 1, 2, 3].map((i) => (
                <Squelette key={i} className="h-10 w-full" />
              ))}
            </Panneau>
          </>
        ) : (
          <>
            <FicheUnite u={u} refTitre={refTitre} onModifier={(o) => ouvrir('unite', o)} onChanger={(o) => ouvrir('responsable', o)} />
            <TableLits u={u} lits={detail.lits} onAjouter={(o) => ouvrir('lit', o)} onBasculer={basculer} />
          </>
        )}
      </div>

      {panneau && (panneau.mode === 'creer' || charge) && (
        <PanneauLateral
          key={`${panneau.mode}:${panneau.mode === 'creer' ? '' : code}`}
          titre={TITRES[panneau.mode]()}
          sousTitre={panneau.mode === 'creer' ? null : `Unité ${u.libelle}`}
          onDemandeFermeture={() => proteger(fermer)}
          confirmation={enAttente ? 'Les changements de ce panneau ne sont pas enregistrés.' : null}
          onAbandonner={() => enAttente?.()}
          onReprendre={() => setEnAttente(null)}
          origine={panneau.origine}
          secours={() => refTitre.current}
          className="sticky top-6"
        >
          {panneau.mode === 'lit' && (
            <FormulaireLit
              u={u}
              lits={detail.lits}
              onModifie={surModifie}
              onAnnuler={fermer}
              onEnregistre={() => {
                setVersion((x) => x + 1);
                fermer();
              }}
            />
          )}
          {(panneau.mode === 'unite' || panneau.mode === 'creer') && (
            <FormulaireUnite
              u={panneau.mode === 'unite' ? u : null}
              onModifie={surModifie}
              onAnnuler={fermer}
              onEnregistre={(nouveau) => {
                setVersion((x) => x + 1);
                fermer();
                if (nouveau !== code) naviguer(`/unites/${nouveau}`);
              }}
            />
          )}
          {panneau.mode === 'responsable' && (
            <FormulaireResponsable
              u={u}
              onModifie={surModifie}
              onAnnuler={fermer}
              onEnregistre={() => {
                setVersion((x) => x + 1);
                fermer();
              }}
            />
          )}
        </PanneauLateral>
      )}
    </div>
  );
}
