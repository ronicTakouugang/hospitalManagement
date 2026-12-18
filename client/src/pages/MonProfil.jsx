import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import {
  Autocompletion,
  Bouton,
  Champ,
  EnTeteFiche,
  LigneInfo,
  Panneau,
  Rubrique,
  SousTitre,
  Squelette,
  TitrePanneau,
} from '../composants/Ui.jsx';
import { age, dateFr } from '../outils/format.js';

// Champs modifiables par le patient (colonnes de PATIENT). La commune est
// un objet choisi dans la liste ; seul son code INSEE est envoyé.
const CHAMPS = ['numeroVoie', 'libelleVoie', 'telephone', 'email', 'contactUrgence', 'telephoneUrgence'];

function versFormulaire(p) {
  return {
    ...Object.fromEntries(CHAMPS.map((c) => [c, p[c] ?? ''])),
    commune: p.codeInsee ? { code: p.codeInsee, nom: p.ville, codePostal: p.codePostal, departement: p.departement } : null,
  };
}

// ---------------------------------------------------------------------
// Coordonnées
// ---------------------------------------------------------------------
function FormulaireCoordonnees({ profil, onEnregistre, gererErreur }) {
  const [valeurs, setValeurs] = useState(() => versFormulaire(profil));
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);
  const modifie =
    CHAMPS.some((c) => valeurs[c] !== (profil[c] ?? '')) || (valeurs.commune?.code ?? '') !== (profil.codeInsee ?? '');

  // Prévenir avant de quitter la page avec des modifications non enregistrées.
  useEffect(() => {
    if (!modifie) return undefined;
    const avertir = (e) => e.preventDefault();
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [modifie]);

  const champ = (nom) => ({
    value: valeurs[nom],
    erreur: erreurs[nom],
    onChange: (e) => {
      setValeurs((v) => ({ ...v, [nom]: e.target.value }));
      setErreurs((er) => ({ ...er, [nom]: undefined }));
    },
  });

  async function enregistrer(e) {
    e.preventDefault();
    setEnvoi(true);
    try {
      const { commune, ...reste } = valeurs;
      const r = await api('/profil', { methode: 'PATCH', corps: { ...reste, codeInsee: commune?.code ?? '' } });
      setErreurs({});
      setValeurs(versFormulaire(r.profil));
      onEnregistre(r);
    } catch (err) {
      if (err.erreurs) setErreurs(err.erreurs);
      gererErreur(err);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Panneau as="form" onSubmit={enregistrer} noValidate className="p-6">
      <TitrePanneau>Mes coordonnées</TitrePanneau>
      <SousTitre>L'hôpital les utilise pour vous joindre et vous envoyer vos convocations.</SousTitre>

      <Rubrique className="mt-6">Adresse</Rubrique>
      <div className="mt-3 grid grid-cols-4 gap-4">
        <Champ libelle="Numéro" maxLength={10} {...champ('numeroVoie')} />
        <Champ libelle="Voie" requis maxLength={100} className="col-span-3" {...champ('libelleVoie')} />
        <Autocompletion
          libelle="Commune"
          requis
          className="col-span-2"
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
          selection={valeurs.commune}
          onChoix={(c) => {
            setValeurs((v) => ({ ...v, commune: c }));
            setErreurs((er) => ({ ...er, codeInsee: undefined }));
          }}
          messageVide="Aucune commune ne correspond."
          aide="Choisissez votre commune dans la liste."
          erreur={erreurs.codeInsee}
        />
      </div>

      <Rubrique className="mt-6">Pour vous joindre</Rubrique>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <Champ libelle="Téléphone" requis type="tel" autoComplete="tel" {...champ('telephone')} />
        <Champ
          libelle="Adresse e-mail"
          requis
          type="email"
          autoComplete="email"
          aide="C'est aussi votre identifiant de connexion."
          {...champ('email')}
        />
      </div>

      <Rubrique className="mt-6">Personne à prévenir en cas d'urgence</Rubrique>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <Champ libelle="Nom et prénom" maxLength={100} {...champ('contactUrgence')} />
        <Champ libelle="Téléphone" type="tel" {...champ('telephoneUrgence')} />
      </div>

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-5">
        {modifie && <p className="mr-auto text-13 text-muted">Modifications non enregistrées.</p>}
        <Bouton
          variante="contour"
          disabled={!modifie || envoi}
          onClick={() => {
            setValeurs(versFormulaire(profil));
            setErreurs({});
          }}
        >
          Annuler les modifications
        </Bouton>
        <Bouton type="submit" disabled={!modifie || envoi || !valeurs.commune}>
          {envoi ? 'Enregistrement…' : 'Enregistrer'}
        </Bouton>
      </div>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Mot de passe
// ---------------------------------------------------------------------
function FormulaireMotDePasse({ identifiant, onSucces, gererErreur }) {
  const vide = { actuel: '', nouveau: '', confirmation: '' };
  const [valeurs, setValeurs] = useState(vide);
  const [erreurs, setErreurs] = useState({});
  const [envoi, setEnvoi] = useState(false);

  const champ = (nom) => ({
    value: valeurs[nom],
    erreur: erreurs[nom],
    onChange: (e) => {
      setValeurs((v) => ({ ...v, [nom]: e.target.value }));
      setErreurs((er) => ({ ...er, [nom]: undefined }));
    },
  });

  async function changer(e) {
    e.preventDefault();
    if (valeurs.nouveau !== valeurs.confirmation) {
      setErreurs({ confirmation: 'Les deux mots de passe ne sont pas identiques.' });
      return;
    }
    setEnvoi(true);
    try {
      const r = await api('/profil/mot-de-passe', {
        methode: 'POST',
        corps: { actuel: valeurs.actuel, nouveau: valeurs.nouveau },
      });
      setValeurs(vide);
      setErreurs({});
      onSucces(r.message);
    } catch (err) {
      if (err.erreurs) setErreurs(err.erreurs);
      gererErreur(err);
    } finally {
      setEnvoi(false);
    }
  }

  const complet = valeurs.actuel && valeurs.nouveau && valeurs.confirmation;

  return (
    <Panneau as="form" onSubmit={changer} noValidate className="px-6 pb-6 pt-5">
      <TitrePanneau>Mot de passe</TitrePanneau>
      <SousTitre>12 caractères au minimum.</SousTitre>
      {/* Identifiant caché : aide les gestionnaires de mots de passe. */}
      <input type="email" autoComplete="username" value={identifiant ?? ''} hidden readOnly />
      <div className="mt-4 space-y-4">
        <Champ libelle="Mot de passe actuel" type="password" autoComplete="current-password" {...champ('actuel')} />
        <Champ libelle="Nouveau mot de passe" type="password" autoComplete="new-password" {...champ('nouveau')} />
        <Champ libelle="Confirmation" type="password" autoComplete="new-password" {...champ('confirmation')} />
      </div>
      <Bouton type="submit" variante="secondaire" taille="lg" plein className="mt-5" disabled={!complet || envoi}>
        {envoi ? 'Modification…' : 'Changer le mot de passe'}
      </Bouton>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------
function Chargement() {
  return (
    <div className="grille-patient grid items-start gap-5" aria-busy="true" aria-label="Chargement du profil">
      <div className="space-y-5">
        <Panneau className="h-graphique" />
        <Panneau className="space-y-4 p-6">
          <Squelette className="h-6 w-1/3" />
          {[0, 1, 2].map((i) => (
            <Squelette key={i} className="h-controle-lg w-full rounded-champ" />
          ))}
        </Panneau>
      </div>
      <Panneau className="flex flex-col items-center gap-3 p-6">
        <Squelette className="size-avatar-xl rounded-pastille" />
        <Squelette className="h-5 w-1/2" />
      </Panneau>
    </div>
  );
}

export default function MonProfil() {
  const { sessionPerdue } = useSession();
  const messages = useMessages();
  const naviguer = useNavigate();
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);

  const gererErreur = useCallback(
    (e) => {
      if (e.statut === 401) {
        messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
        sessionPerdue();
      } else {
        messages.erreur(e.message);
      }
    },
    [messages, sessionPerdue],
  );

  const charger = useCallback(async () => {
    try {
      setDonnees(await api('/profil'));
      setErreur(null);
    } catch (e) {
      if (e.statut === 401) gererErreur(e);
      else setErreur(e.message);
    }
  }, [gererErreur]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreur) {
    return (
      <Panneau className="m-4 flex flex-wrap items-center gap-4 p-6" role="alert">
        <p className="flex-1 text-14 text-ink">Votre profil n'a pas pu être chargé : {erreur}</p>
        <Bouton variante="contour" onClick={charger}>
          Réessayer
        </Bouton>
      </Panneau>
    );
  }
  if (!donnees) return <Chargement />;

  const p = donnees.profil;

  return (
    <div className="grille-patient grid items-start gap-5">
      <div className="min-w-0 space-y-5">
        <Panneau className="p-6">
          <TitrePanneau>Identité</TitrePanneau>
          <SousTitre>
            Une erreur ? Adressez-vous à l'accueil de l'hôpital avec une pièce d'identité : ces informations ne se
            modifient pas en ligne.
          </SousTitre>
          <div className="mt-4 grid grid-cols-2 gap-x-8">
            <LigneInfo libelle="Nom">{p.nom}</LigneInfo>
            <LigneInfo libelle="Prénom">{p.prenom}</LigneInfo>
            <LigneInfo libelle="Date de naissance">{dateFr(p.dateNaissance)}</LigneInfo>
            <LigneInfo libelle="Sexe">{p.sexe === 'F' ? 'Féminin' : 'Masculin'}</LigneInfo>
            <LigneInfo libelle="Sécurité sociale">{p.numSecuMasque}</LigneInfo>
            <LigneInfo libelle="Numéro de dossier">{p.dossier}</LigneInfo>
          </div>
        </Panneau>

        <FormulaireCoordonnees
          key={JSON.stringify(versFormulaire(p))}
          profil={p}
          gererErreur={gererErreur}
          onEnregistre={(r) => {
            setDonnees((d) => ({ ...d, profil: { ...d.profil, ...r.profil } }));
            messages.succes(r.message);
          }}
        />
      </div>

      <div className="space-y-5">
        <Panneau className="px-6 pb-6 pt-6">
          <EnTeteFiche prenom={p.prenom} nom={p.nom} detail={`${age(p.dateNaissance)} ans · dossier ${p.dossier}`} />
          <div className="mt-4">
            <LigneInfo libelle="Dossier ouvert le">{dateFr(p.dateCreation)}</LigneInfo>
            <LigneInfo libelle="Commune">{p.ville}</LigneInfo>
            <LigneInfo libelle="Compte en ligne">Actif</LigneInfo>
          </div>
          <Bouton variante="secondaire" taille="lg" plein className="mt-3" onClick={() => naviguer('/tableau-de-bord')}>
            Retour à l'accueil
          </Bouton>
        </Panneau>

        <FormulaireMotDePasse identifiant={p.email} onSucces={(m) => messages.succes(m)} gererErreur={gererErreur} />

      </div>
    </div>
  );
}
