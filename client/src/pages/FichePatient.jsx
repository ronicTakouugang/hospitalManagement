import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { ActionsEnTete } from '../composants/EnTete.jsx';
import {
  Autocompletion,
  BarreProgression,
  Bouton,
  Champ,
  Icone,
  Interrupteur,
  Monogramme,
  Panneau,
  PastilleEtiquetee,
  SousTitre,
  Squelette,
  TitrePanneau,
} from '../composants/Ui.jsx';
import { age, dateCourte, secuLisible } from '../outils/format.js';
import { aujourdhuiParis, dateNaissanceValide, emailValide, secuValide, telephoneValide } from '../outils/fiche.js';

// Un seul formulaire, trois usages :
//  - « creation » : la secrétaire médicale crée la fiche ;
//  - « modification » : mêmes champs, préremplis ;
//  - « inscription » : le patient crée son espace en ligne (compte obligatoire).
// « Enregistrer » reste inactif tant qu'il manque un champ obligatoire : le
// panneau de droite liste en direct ce qui manque. Le serveur revalide tout.

const VIDE = {
  nom: '',
  prenom: '',
  dateNaissance: '',
  sexe: '',
  numSecu: '',
  numeroVoie: '',
  libelleVoie: '',
  commune: null,
  telephone: '',
  email: '',
  contactUrgence: '',
  telephoneUrgence: '',
  espaceEnLigne: false,
  motDePasse: '',
  confirmation: '',
};

/** Fiche reçue du serveur -> valeurs du formulaire. */
export function versFormulaire(f) {
  return {
    ...VIDE,
    nom: f.nom,
    prenom: f.prenom,
    dateNaissance: f.dateNaissance,
    sexe: f.sexe,
    numSecu: secuLisible(f.numSecu),
    numeroVoie: f.numeroVoie ?? '',
    libelleVoie: f.libelleVoie,
    commune: { code: f.codeInsee, nom: f.ville, codePostal: f.codePostal, departement: f.departement },
    telephone: f.telephone,
    email: f.email ?? '',
    contactUrgence: f.contactUrgence ?? '',
    telephoneUrgence: f.telephoneUrgence ?? '',
    espaceEnLigne: Boolean(f.compteActif),
  };
}

/** Ce qui manque ou ne va pas, dans l'ordre du formulaire. */
function verifier(v, mode, jour) {
  const obligatoires = [
    ['nom', 'Nom', v.nom.trim()],
    ['prenom', 'Prénom', v.prenom.trim()],
    [
      'dateNaissance',
      v.dateNaissance && !dateNaissanceValide(v.dateNaissance, jour) ? 'Date de naissance (date impossible)' : 'Date de naissance',
      dateNaissanceValide(v.dateNaissance, jour),
    ],
    ['sexe', 'Sexe', v.sexe],
    [
      'numSecu',
      v.numSecu.trim() ? 'Numéro de sécurité sociale (15 caractères, clé comprise)' : 'Numéro de sécurité sociale',
      secuValide(v.numSecu),
    ],
    ['libelleVoie', 'Libellé de voie', v.libelleVoie.trim()],
    ['commune', 'Commune', v.commune],
    ['telephone', v.telephone.trim() ? 'Téléphone (10 chiffres)' : 'Téléphone', telephoneValide(v.telephone)],
  ];
  if (mode === 'inscription') {
    obligatoires.push(
      ['email', v.email.trim() ? 'Adresse e-mail (format)' : 'Adresse e-mail', emailValide(v.email)],
      ['motDePasse', 'Mot de passe (12 caractères au moins)', v.motDePasse.length >= 12 && v.motDePasse.length <= 72],
      ['confirmation', 'Confirmation du mot de passe', v.confirmation && v.confirmation === v.motDePasse],
    );
  }
  const manquants = obligatoires.filter(([, , ok]) => !ok).map(([cle, libelle]) => ({ cle, libelle }));

  // Champs facultatifs : seulement s'ils sont mal remplis.
  if (mode !== 'inscription' && v.email.trim() && !emailValide(v.email)) {
    manquants.push({ cle: 'email', libelle: 'Adresse e-mail (format)' });
  }
  if (v.contactUrgence.trim() && !v.telephoneUrgence.trim()) {
    manquants.push({ cle: 'telephoneUrgence', libelle: "Téléphone d'urgence" });
  }
  if (v.telephoneUrgence.trim() && !v.contactUrgence.trim()) {
    manquants.push({ cle: 'contactUrgence', libelle: "Contact d'urgence" });
  }
  if (v.telephoneUrgence.trim() && !telephoneValide(v.telephoneUrgence)) {
    manquants.push({ cle: 'telephoneUrgence', libelle: "Téléphone d'urgence (10 chiffres)" });
  }
  return { manquants, total: obligatoires.length, faits: obligatoires.length - obligatoires.filter(([, , ok]) => !ok).length };
}

// ---------------------------------------------------------------------
// Panneaux de droite : aperçu et champs manquants
// ---------------------------------------------------------------------
function Apercu({ v, mode, dossier, jour }) {
  const nomComplet = `${v.prenom.trim()} ${v.nom.trim()}`.trim();
  const ageValide = dateNaissanceValide(v.dateNaissance, jour);
  return (
    <Panneau className="p-6">
      <p className="text-14 font-medium text-muted">Aperçu de la fiche</p>
      <div className="mt-4 flex items-center gap-4">
        {nomComplet ? (
          <Monogramme prenom={v.prenom.trim()} nom={v.nom.trim()} taille="lg" />
        ) : (
          <span className="flex size-avatar-lg items-center justify-center rounded-pastille bg-sunken text-muted">
            <Icone nom="personne" taille="lg" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-20 font-semibold text-ink">{nomComplet || 'Nom et prénom'}</p>
          <p className="text-14 text-muted">{ageValide ? `${age(v.dateNaissance)} ans` : 'Âge calculé à partir de la naissance'}</p>
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap gap-2" aria-label="Informations de la fiche">
        <li>
          {ageValide ? (
            <PastilleEtiquetee libelle={v.sexe === 'F' ? 'Née le' : 'Né le'} valeur={dateCourte(v.dateNaissance)} />
          ) : (
            <PastilleEtiquetee ton="vide" libelle="Date de naissance à saisir" />
          )}
        </li>
        <li>
          {v.sexe ? (
            <PastilleEtiquetee libelle="Sexe" valeur={v.sexe === 'F' ? 'Féminin' : 'Masculin'} />
          ) : (
            <PastilleEtiquetee ton="vide" libelle="Sexe à choisir" />
          )}
        </li>
        <li>
          {telephoneValide(v.telephone) ? (
            <PastilleEtiquetee libelle="Téléphone" valeur={v.telephone} />
          ) : (
            <PastilleEtiquetee ton="vide" libelle="Téléphone à saisir" />
          )}
        </li>
        <li>
          {v.commune ? (
            <PastilleEtiquetee libelle="Commune" valeur={`${v.commune.nom} · ${v.commune.codePostal}`} />
          ) : (
            <PastilleEtiquetee ton="vide" libelle="Commune à choisir" />
          )}
        </li>
        {secuValide(v.numSecu) && (
          <li>
            <PastilleEtiquetee libelle="Sécurité sociale" valeur={secuLisible(v.numSecu)} />
          </li>
        )}
        {v.contactUrgence.trim() && telephoneValide(v.telephoneUrgence) && (
          <li>
            <PastilleEtiquetee ton="urgence" libelle="Urgence" valeur={`${v.contactUrgence.trim()} · ${v.telephoneUrgence}`} />
          </li>
        )}
      </ul>
      <p className="mt-5 border-t border-line pt-4 text-14 text-muted">
        {mode === 'modification'
          ? `Dossier ${dossier}`
          : mode === 'inscription'
            ? 'Votre numéro de dossier vous est attribué à la création de votre espace.'
            : "Le numéro de dossier est attribué à l'enregistrement."}
      </p>
    </Panneau>
  );
}

function Manquants({ manquants, total, faits, inscription, sansModification }) {
  const n = manquants.length;
  const titre = n === 0 ? 'Fiche complète' : n === 1 ? 'Encore un champ' : `Encore ${n} champs`;
  return (
    <section className="rounded-panneau bg-sunken p-6" aria-live="polite">
      <h2 className="text-16 font-semibold text-ink">{titre}</h2>
      <div className="mt-4 flex items-center gap-3">
        <BarreProgression
          className="flex-1"
          valeur={faits / total}
          libelle="Champs obligatoires remplis"
          texte={`${faits} sur ${total}`}
        />
        <span className="text-13 text-muted">
          {faits} / {total}
        </span>
      </div>
      {n > 0 ? (
        <>
          <ul className="mt-4 space-y-2">
            {manquants.map((m) => (
              <li key={`${m.cle}-${m.libelle}`} className="flex items-center gap-3 text-14 text-ink">
                <span className="size-point shrink-0 rounded-pastille bg-accent" aria-hidden="true" />
                {m.libelle}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-14 text-muted">
            Le bouton « {inscription ? 'Créer mon espace' : 'Enregistrer'} » s'active dès que tous les champs obligatoires sont
            remplis.
          </p>
        </>
      ) : (
        <p className="mt-4 text-14 text-muted">
          {sansModification
            ? 'Aucune modification pour le moment : « Enregistrer » s\'active dès que vous changez un champ.'
            : `Tout est prêt : ${inscription ? 'vous pouvez créer votre espace.' : 'vous pouvez enregistrer la fiche.'}`}
        </p>
      )}
    </section>
  );
}

function MotDePasseProvisoire({ resultat, naviguer }) {
  return (
    <Panneau className="p-6" role="status">
      <TitrePanneau>Espace en ligne ouvert</TitrePanneau>
      <SousTitre>Remettez ce mot de passe provisoire au patient : il ne sera plus affiché.</SousTitre>
      <p className="mt-4 rounded-carte bg-accent-tint px-4 py-3 text-20 font-semibold text-accent-deep select-all">
        {resultat.motDePasse}
      </p>
      <p className="mt-3 text-14 text-muted">Il se connecte avec son adresse e-mail et ce mot de passe, puis le change dans « Mon profil ».</p>
      <Bouton taille="lg" plein className="mt-5" onClick={() => naviguer(`/patients/${encodeURIComponent(resultat.dossier)}`, { replace: true })}>
        Ouvrir le dossier
      </Bouton>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Formulaire
// ---------------------------------------------------------------------
export function FormulaireFiche({ mode, initial = VIDE, dossier = null }) {
  const idFormulaire = useId();
  const naviguer = useNavigate();
  const messages = useMessages();
  const { sessionPerdue, etablir } = useSession();
  const jour = useMemo(() => aujourdhuiParis(), []);
  const [v, setV] = useState(initial);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState(null);
  const inscription = mode === 'inscription';

  const { manquants, total, faits } = verifier(v, mode, jour);
  const serveur = Object.entries(erreurs)
    .filter(([, m]) => m)
    .map(([cle, libelle]) => ({ cle, libelle }));
  const aCorriger = [...manquants, ...serveur.filter((s) => !manquants.some((m) => m.cle === s.cle))];
  const modifie = JSON.stringify(v) !== JSON.stringify(initial);
  const pret = aCorriger.length === 0 && !envoi && !resultat && (mode !== 'modification' || modifie);
  const emailOk = emailValide(v.email);

  // Prévenir avant de quitter la page avec une saisie en cours.
  useEffect(() => {
    if (!modifie || resultat) return undefined;
    const avertir = (e) => e.preventDefault();
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [modifie, resultat]);

  function changer(nom, valeur) {
    setV((x) => {
      const suite = { ...x, [nom]: valeur };
      // Pas d'espace en ligne sans adresse e-mail valide (contrainte du schéma).
      if (nom === 'email' && !emailValide(valeur)) suite.espaceEnLigne = false;
      return suite;
    });
    setErreurs((e) => ({ ...e, [nom === 'commune' ? 'codeInsee' : nom]: undefined }));
  }

  const champ = (nom) => ({
    value: v[nom],
    erreur: erreurs[nom],
    onChange: (e) => changer(nom, e.target.value),
  });

  async function enregistrer(e) {
    e.preventDefault();
    if (!pret) return;
    setEnvoi(true);
    const corps = {
      nom: v.nom,
      prenom: v.prenom,
      dateNaissance: v.dateNaissance,
      sexe: v.sexe,
      numSecu: v.numSecu,
      numeroVoie: v.numeroVoie,
      libelleVoie: v.libelleVoie,
      codeInsee: v.commune?.code ?? '',
      telephone: v.telephone,
      email: v.email,
      contactUrgence: v.contactUrgence,
      telephoneUrgence: v.telephoneUrgence,
      ...(inscription ? { motDePasse: v.motDePasse, confirmation: v.confirmation } : { espaceEnLigne: v.espaceEnLigne }),
    };
    try {
      if (inscription) {
        const r = await api('/inscription', { methode: 'POST', corps });
        messages.succes(r.message);
        etablir(r.utilisateur);
        naviguer('/tableau-de-bord', { replace: true });
        return;
      }
      const r =
        mode === 'creation'
          ? await api('/patients', { methode: 'POST', corps })
          : await api(`/patients/${encodeURIComponent(dossier)}`, { methode: 'PATCH', corps });
      messages.succes(r.message);
      if (r.motDePasseProvisoire) {
        setResultat({ dossier: r.dossier, motDePasse: r.motDePasseProvisoire });
      } else {
        naviguer(`/patients/${encodeURIComponent(r.dossier)}`, { replace: true });
      }
    } catch (err) {
      if (err.statut === 401) {
        messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
        sessionPerdue();
        return;
      }
      if (err.erreurs) setErreurs(err.erreurs);
      messages.erreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  function annuler() {
    if ((window.history.state?.idx ?? 0) > 0) naviguer(-1);
    else naviguer(inscription ? '/' : dossier ? `/patients/${encodeURIComponent(dossier)}` : '/tableau-de-bord', { replace: true });
  }

  const libelleEnvoi = inscription ? 'Créer mon espace' : 'Enregistrer';

  return (
    <>
      <ActionsEnTete>
        {resultat ? null : (
          <>
            <Bouton variante="contour" onClick={annuler} disabled={envoi}>
              Annuler
            </Bouton>
            <Bouton type="submit" form={idFormulaire} disabled={!pret}>
              {envoi ? 'Enregistrement…' : libelleEnvoi}
            </Bouton>
          </>
        )}
      </ActionsEnTete>

      <div className="grille-fiche grid items-start gap-5">
        <form id={idFormulaire} onSubmit={enregistrer} noValidate className="min-w-0 space-y-5">
          <fieldset disabled={Boolean(resultat)} className="space-y-5">
            <Panneau className="p-6">
              <TitrePanneau>Identité</TitrePanneau>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <Champ libelle="Nom" requis maxLength={50} autoComplete={inscription ? 'family-name' : 'off'} {...champ('nom')} />
                <Champ libelle="Prénom" requis maxLength={50} autoComplete={inscription ? 'given-name' : 'off'} {...champ('prenom')} />
              </div>
              <div className="mt-4 grid grid-cols-7 gap-4">
                <Champ
                  libelle="Date de naissance"
                  requis
                  type="date"
                  min="1900-01-01"
                  max={jour}
                  className="col-span-2"
                  aide={dateNaissanceValide(v.dateNaissance, jour) ? `${age(v.dateNaissance)} ans aujourd'hui` : undefined}
                  autoComplete={inscription ? 'bday' : 'off'}
                  {...champ('dateNaissance')}
                />
                <Champ libelle="Sexe" requis as="select" className="col-span-2" data-vide={v.sexe ? undefined : 'true'} {...champ('sexe')}>
                  <option value="">Choisir</option>
                  <option value="M">Masculin</option>
                  <option value="F">Féminin</option>
                </Champ>
                <Champ
                  libelle="Numéro de sécurité sociale"
                  requis
                  maxLength={21}
                  className="col-span-3"
                  autoComplete="off"
                  spellCheck={false}
                  aide={secuValide(v.numSecu) ? 'Numéro valide.' : '15 caractères, clé comprise.'}
                  {...champ('numSecu')}
                />
              </div>
            </Panneau>

            <Panneau className="p-6">
              <TitrePanneau>Adresse</TitrePanneau>
              <div className="mt-4 grid grid-cols-6 gap-4">
                <Champ libelle="Numéro" maxLength={10} autoComplete="off" {...champ('numeroVoie')} />
                <Champ libelle="Libellé de voie" requis maxLength={100} className="col-span-5" autoComplete={inscription ? 'address-line1' : 'off'} {...champ('libelleVoie')} />
                <Autocompletion
                  libelle="Commune"
                  requis
                  className="col-span-3"
                  placeholder="Saisissez les premières lettres"
                  chercher={async (q) => (await api(`/villes?q=${encodeURIComponent(q)}`)).villes}
                  cle={(c) => c.code}
                  texteDe={(c) => c.nom}
                  rendu={(c) => (
                    <>
                      <span className="flex-1 text-14 font-medium text-ink">{c.nom}</span>
                      <span className="text-13 text-muted">
                        {c.codePostal}
                        {c.departement ? ` · ${c.departement}` : ''}
                      </span>
                    </>
                  )}
                  selection={v.commune}
                  onChoix={(c) => changer('commune', c)}
                  messageVide="Aucune commune ne correspond."
                  aide={v.commune ? undefined : "Choisissez la commune dans la liste."}
                  erreur={erreurs.codeInsee}
                />
              </div>
            </Panneau>

            <Panneau className="p-6">
              <TitrePanneau>Contact</TitrePanneau>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <Champ libelle="Téléphone" requis type="tel" autoComplete={inscription ? 'tel' : 'off'} {...champ('telephone')} />
                <Champ
                  libelle="Adresse e-mail"
                  requis={inscription}
                  type="email"
                  autoComplete={inscription ? 'email' : 'off'}
                  placeholder={inscription ? undefined : 'facultatif'}
                  aide={inscription ? 'Elle vous servira à vous connecter.' : 'Nécessaire seulement si le patient veut un espace en ligne.'}
                  {...champ('email')}
                />
                <Champ libelle="Contact d'urgence" maxLength={100} autoComplete="off" {...champ('contactUrgence')} />
                <Champ libelle="Téléphone d'urgence" type="tel" autoComplete="off" {...champ('telephoneUrgence')} />
              </div>
            </Panneau>

            {inscription ? (
              <Panneau className="p-6">
                <TitrePanneau>Votre espace en ligne</TitrePanneau>
                <SousTitre>Pour consulter vos rendez-vous, vos ordonnances et tenir vos coordonnées à jour.</SousTitre>
                {/* Identifiant pour les gestionnaires de mots de passe. */}
                <input type="email" autoComplete="username" value={v.email} hidden readOnly />
                <div className="mt-4 grid grid-cols-2 gap-4">
                  <Champ
                    libelle="Mot de passe"
                    requis
                    type="password"
                    autoComplete="new-password"
                    maxLength={72}
                    aide="12 caractères au minimum."
                    {...champ('motDePasse')}
                  />
                  <Champ libelle="Confirmation" requis type="password" autoComplete="new-password" maxLength={72} {...champ('confirmation')} />
                </div>
              </Panneau>
            ) : (
              <Panneau className="p-6">
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <TitrePanneau>Espace patient en ligne</TitrePanneau>
                    <SousTitre>Le patient pourra consulter ses rendez-vous et ses ordonnances.</SousTitre>
                  </div>
                  <Interrupteur
                    actif={v.espaceEnLigne}
                    onChange={(a) => changer('espaceEnLigne', a)}
                    libelle="Ouvrir l'espace patient en ligne"
                    disabled={!emailOk}
                  />
                </div>
                <p className="mt-4 border-t border-line pt-4 text-14 text-muted">
                  {!emailOk
                    ? "Activable une fois l'adresse e-mail renseignée : un compte en ligne exige une adresse et un mot de passe."
                    : v.espaceEnLigne && !initial.espaceEnLigne
                      ? "Un mot de passe provisoire sera créé à l'enregistrement, à remettre au patient."
                      : v.espaceEnLigne
                        ? 'Le patient se connecte avec son adresse e-mail et son mot de passe.'
                        : "L'espace en ligne est fermé : le patient ne peut pas se connecter."}
                </p>
              </Panneau>
            )}
          </fieldset>
        </form>

        <div className="sticky top-6 space-y-5">
          {resultat ? (
            <MotDePasseProvisoire resultat={resultat} naviguer={naviguer} />
          ) : (
            <>
              <Apercu v={v} mode={mode} dossier={dossier} jour={jour} />
              <Manquants
                manquants={aCorriger}
                total={total}
                faits={faits}
                inscription={inscription}
                sansModification={mode === 'modification' && !modifie}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
// Pages : nouvelle fiche, modification
// ---------------------------------------------------------------------
function Chargement() {
  return (
    <div className="grille-fiche grid items-start gap-5" aria-busy="true" aria-label="Chargement de la fiche">
      <div className="space-y-5">
        {[0, 1, 2].map((i) => (
          <Panneau key={i} className="space-y-4 p-6">
            <Squelette className="h-6 w-1/4" />
            <div className="grid grid-cols-2 gap-4">
              <Squelette className="h-controle-lg w-full rounded-champ" />
              <Squelette className="h-controle-lg w-full rounded-champ" />
            </div>
          </Panneau>
        ))}
      </div>
      <Panneau className="space-y-4 p-6">
        <Squelette className="size-avatar-lg rounded-pastille" />
        <Squelette className="h-5 w-1/2" />
      </Panneau>
    </div>
  );
}

export function NouvelleFiche() {
  return <FormulaireFiche mode="creation" />;
}

export function ModifierFiche() {
  const { dossier } = useParams();
  const naviguer = useNavigate();
  const messages = useMessages();
  const { sessionPerdue } = useSession();
  const [initial, setInitial] = useState(null);
  const [erreur, setErreur] = useState(null);

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const r = await api(`/patients/${encodeURIComponent(dossier)}/fiche`);
      setInitial(versFormulaire(r.fiche));
    } catch (e) {
      if (e.statut === 401) {
        messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
        sessionPerdue();
      } else setErreur(e);
    }
  }, [dossier, messages, sessionPerdue]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreur) {
    return (
      <Panneau className="flex flex-wrap items-center gap-4 p-6" role="alert">
        <p className="flex-1 text-14 text-ink">
          {erreur.statut === 404 ? erreur.message : `La fiche n'a pas pu être chargée : ${erreur.message}`}
        </p>
        <Bouton variante="contour" onClick={erreur.statut === 404 ? () => naviguer('/tableau-de-bord') : charger}>
          {erreur.statut === 404 ? 'Retour au tableau de bord' : 'Réessayer'}
        </Bouton>
      </Panneau>
    );
  }
  if (!initial) return <Chargement />;
  return <FormulaireFiche key={dossier} mode="modification" initial={initial} dossier={dossier} />;
}
