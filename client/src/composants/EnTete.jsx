import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { api } from '../api.js';
import { apparitionPanneau } from '../outils/mouvement.js';
import { age, decouperNom, majusculeInitiale } from '../outils/format.js';
import { ecran } from '../routes.js';
import { Autocompletion, Icone, Identite, Monogramme } from './Ui.jsx';

// En-tête commun à tous les écrans : flèche de retour (écrans de détail),
// titre tiré de la route, puis recherche, notifications et monogramme de
// la personne connectée. Un formulaire y place ses boutons Annuler /
// Enregistrer avec <ActionsEnTete>, à la place des outils.

export const ContexteEnTete = createContext(null);

/** Place ses enfants dans la zone d'actions de l'en-tête. */
export function ActionsEnTete({ children }) {
  const cible = useContext(ContexteEnTete);
  return cible ? createPortal(children, cible) : null;
}

// ---------------------------------------------------------------------
// Recherche : patients pour les soignants, personnel pour l'administrateur
// ---------------------------------------------------------------------
function RechercheGlobale({ role }) {
  const naviguer = useNavigate();
  const personnel = role === 'administrateur';
  const libelle = personnel ? 'Rechercher un membre du personnel' : 'Rechercher un patient';

  return (
    <Autocompletion
      variante="recherche"
      libelle={libelle}
      libelleVisible={false}
      placeholder={libelle}
      chercher={async (q) => (await api(`/recherche?q=${encodeURIComponent(q)}`)).resultats}
      cle={(r) => r.id}
      texteDe={(r) => `${r.prenom} ${r.nom}`}
      rendu={(r) => (
        <>
          <Monogramme prenom={r.prenom} nom={r.nom} taille="sm" />
          <Identite
            titre={`${r.prenom} ${r.nom}`}
            sousTitre={personnel ? majusculeInitiale(r.fonction) : `${age(r.dateNaissance)} ans · dossier ${r.id}`}
          />
        </>
      )}
      onChoix={(r) => {
        if (!r) return;
        if (personnel) naviguer('/tableau-de-bord', { state: { personnel: r.id } });
        else naviguer(`/patients/${encodeURIComponent(r.id)}`);
      }}
      extra={
        role === 'secrétaire médicale'
          ? { libelle: 'Nouvelle fiche patient', onChoix: () => naviguer('/patients/nouveau') }
          : undefined
      }
      messageVide={personnel ? 'Aucun membre du personnel ne correspond.' : 'Aucun patient ne correspond.'}
      className="w-colonne"
    />
  );
}

// ---------------------------------------------------------------------
// Notifications : le schéma ne stocke aucune alerte, le panneau le dit
// ---------------------------------------------------------------------
function Notifications() {
  const reduit = useReducedMotion();
  const [ouvert, setOuvert] = useState(false);
  const zone = useRef(null);

  useEffect(() => {
    if (!ouvert) return undefined;
    const dehors = (e) => {
      if (!zone.current?.contains(e.target)) setOuvert(false);
    };
    const echap = (e) => e.key === 'Escape' && setOuvert(false);
    document.addEventListener('mousedown', dehors);
    document.addEventListener('keydown', echap);
    return () => {
      document.removeEventListener('mousedown', dehors);
      document.removeEventListener('keydown', echap);
    };
  }, [ouvert]);

  return (
    <div ref={zone} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        title="Notifications"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
        className="ui-interactif btn btn-icone btn-rond-lg btn-contour"
      >
        <Icone nom="cloche" />
      </button>
      <AnimatePresence>
        {ouvert && (
          <motion.div
            role="dialog"
            aria-label="Notifications"
            {...apparitionPanneau(reduit)}
            className="absolute right-0 top-full z-10 mt-2 w-colonne rounded-carte border border-line bg-surface p-5 shadow-2"
          >
            <p className="text-16 font-semibold text-ink">Notifications</p>
            <p className="mt-1 text-14 text-muted">Aucune notification pour le moment.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------
// En-tête
// ---------------------------------------------------------------------
export default function EnTete({ utilisateur, refActions }) {
  const { pathname } = useLocation();
  const naviguer = useNavigate();
  const e = ecran(pathname, utilisateur?.role);

  function revenir() {
    // Revenir d'où l'on vient ; à défaut (lien ouvert directement), la page parente.
    if ((window.history.state?.idx ?? 0) > 0) naviguer(-1);
    else naviguer(e.retour, { replace: true });
  }

  const moi = utilisateur ? decouperNom(utilisateur.nom) : null;

  return (
    <header className="sans-impression flex h-controle-lg items-center gap-3">
      {e.retour && (
        <button
          type="button"
          onClick={revenir}
          aria-label="Retour"
          title="Retour"
          className="ui-interactif btn btn-icone btn-secondaire size-controle"
        >
          <Icone nom="gauche" />
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate text-20 font-semibold text-ink">{e.titre}</h1>

      <div ref={refActions} className="flex items-center gap-3" />

      {e.outils && utilisateur && (
        <div className="flex items-center gap-3">
          {utilisateur.role !== 'patient' && <RechercheGlobale role={utilisateur.role} />}
          <Notifications />
          <span title={`${utilisateur.nom} · ${majusculeInitiale(utilisateur.role)}`}>
            <Monogramme prenom={moi.prenom} nom={moi.nom} />
            <span className="sr-only">Connecté : {utilisateur.nom}</span>
          </span>
        </div>
      )}
    </header>
  );
}
