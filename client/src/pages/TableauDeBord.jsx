import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import Medecin from './tableaux/Medecin.jsx';
import Infirmier from './tableaux/Infirmier.jsx';
import Secretaire from './tableaux/Secretaire.jsx';
import ResponsableUnite from './tableaux/ResponsableUnite.jsx';
import Administrateur from './tableaux/Administrateur.jsx';
import Patient from './tableaux/Patient.jsx';
import { Bouton, Panneau, Squelette } from '../composants/Ui.jsx';

const VUES = {
  médecin: Medecin,
  infirmier: Infirmier,
  'secrétaire médicale': Secretaire,
  "responsable d'unité": ResponsableUnite,
  administrateur: Administrateur,
  patient: Patient,
};

export default function TableauDeBord() {
  const { utilisateur, sessionPerdue } = useSession();
  const messages = useMessages();
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [jour, setJour] = useState(null);

  const charger = useCallback(
    async (j = jour) => {
      try {
        const d = await api(`/tableau-de-bord${j ? `?jour=${encodeURIComponent(j)}` : ''}`);
        setDonnees(d);
        setErreur(null);
      } catch (e) {
        if (e.statut === 401) {
          messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
          sessionPerdue();
        } else {
          setErreur(e.message);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jour],
  );

  useEffect(() => {
    charger(jour);
  }, [jour, charger]);

  /** Lance une action, affiche son message, puis recharge les données. */
  const agir = useCallback(
    async (chemin, { methode = 'POST', corps = {} } = {}) => {
      try {
        const r = await api(chemin, { methode, corps });
        messages.succes(r?.message ?? 'Modification enregistrée.');
        await charger();
        return true;
      } catch (e) {
        if (e.statut === 401) {
          messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
          sessionPerdue();
        } else {
          messages.erreur(e.message);
          await charger();
        }
        return false;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [charger],
  );

  const bientot = useCallback(
    (libelle) => messages.info(`« ${libelle} » arrive à une prochaine étape du projet.`),
    [messages],
  );

  const Vue = VUES[utilisateur.role];

  if (erreur) {
    return (
      <Panneau className="m-4 flex flex-wrap items-center gap-4 p-6" role="alert">
        <p className="flex-1 text-14 text-ink">
          Le tableau de bord n'a pas pu être chargé : {erreur}
        </p>
        <Bouton variante="contour" onClick={() => charger()}>
          Réessayer
        </Bouton>
      </Panneau>
    );
  }
  if (!donnees) return <Chargement patient={utilisateur.role === 'patient'} />;

  return <Vue d={donnees} utilisateur={utilisateur} agir={agir} bientot={bientot} changerJour={setJour} />;
}

// ---------------------------------------------------------------------
// Chargement : squelette qui reprend la forme réelle de l'écran
// ---------------------------------------------------------------------
function PanneauSquelette({ lignes = 4, avecTitre = true, className = '' }) {
  return (
    <Panneau className={`space-y-4 p-6 ${className}`}>
      {avecTitre && <Squelette className="h-6 w-1/2" />}
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Squelette className="size-avatar-md rounded-pastille" />
          <div className="flex-1 space-y-2">
            <Squelette className="h-4 w-3/4" />
            <Squelette className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </Panneau>
  );
}

function Chargement({ patient }) {
  if (patient) {
    return (
      <div className="grille-patient grid items-start gap-5" aria-busy="true" aria-label="Chargement du tableau de bord">
        <div className="space-y-5">
          <Squelette className="h-10 w-1/3" />
          <Panneau className="h-graphique" />
          <PanneauSquelette lignes={3} />
        </div>
        <PanneauSquelette lignes={4} />
      </div>
    );
  }
  return (
    <div className="grille-tableau-bord grid items-start gap-5" aria-busy="true" aria-label="Chargement du tableau de bord">
      <PanneauSquelette lignes={7} />
      <div className="space-y-5">
        <PanneauSquelette lignes={2} />
        <PanneauSquelette lignes={4} />
      </div>
      <div className="space-y-5">
        <PanneauSquelette lignes={3} />
        <div className="grid grid-cols-2 gap-5">
          <PanneauSquelette lignes={1} />
          <PanneauSquelette lignes={1} />
        </div>
      </div>
    </div>
  );
}
