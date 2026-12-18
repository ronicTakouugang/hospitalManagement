import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import LogoMediCare from './LogoMediCare.jsx';
import EnTete, { ContexteEnTete } from './EnTete.jsx';
import { Icone } from './Ui.jsx';

// Rail de navigation par rôle : [icône, libellé, page]. Une entrée sans
// page annonce un écran prévu à une prochaine étape du projet. L'entrée
// active est celle de la page affichée ; le dossier patient et les
// ordonnances relèvent de l'entrée « patients » (l'accueil pour le patient),
// la prise de rendez-vous de l'entrée « calendrier », la rédaction d'une
// ordonnance de l'entrée « document » (prescriptions).
const ACCUEIL = '/tableau-de-bord';
const RAIL = {
  médecin: [['accueil', 'Accueil'], ['activite', 'Activité'], ['patients', 'Mes patients', ACCUEIL], ['document', 'Prescriptions'], ['cible', 'Objectifs']],
  infirmier: [['accueil', 'Accueil'], ['lit', 'Mon unité', ACCUEIL], ['patients', 'Patients'], ['document', 'Traitements']],
  'secrétaire médicale': [['accueil', 'Accueil', ACCUEIL], ['calendrier', 'Agenda', '/agenda'], ['patients', 'Patients'], ['lit', 'Admissions']],
  "responsable d'unité": [['accueil', 'Accueil'], ['lit', 'Lits de mon unité', ACCUEIL], ['patients', 'Patients'], ['equipe', 'Équipe']],
  administrateur: [['accueil', 'Accueil'], ['equipe', 'Personnel', ACCUEIL], ['lit', 'Unités et lits', '/unites'], ['reglages', 'Référentiels', '/referentiels']],
  patient: [['accueil', 'Accueil', ACCUEIL], ['calendrier', 'Mes rendez-vous'], ['personne', 'Mon profil', '/mon-profil']],
};

function estActive(icone, page, pathname, role) {
  if (page === pathname) return true;
  if (pathname.startsWith('/rendez-vous/')) return icone === 'calendrier';
  if (pathname.startsWith('/referentiels')) return icone === 'reglages';
  if (pathname.startsWith('/unites')) return icone === 'lit';
  if (/^\/patients\/[^/]+\/ordonnance$/.test(pathname)) return icone === 'document';
  if (/^\/(patients|ordonnances)\//.test(pathname)) return icone === (role === 'patient' ? 'accueil' : 'patients');
  return false;
}

function TuileLogo() {
  return (
    <div className="flex size-controle-lg items-center justify-center rounded-carte bg-accent-tint-strong" title="MediCare">
      <LogoMediCare className="size-8" />
    </div>
  );
}

/** Zone principale : en-tête commun puis l'écran. */
function Principal({ utilisateur, children }) {
  const [cible, setCible] = useState(null);
  return (
    <main className="min-w-0 flex-1 pb-4 pr-4 pt-6">
      <ContexteEnTete.Provider value={cible}>
        <EnTete utilisateur={utilisateur} refActions={setCible} />
        <div className="mt-5">{children}</div>
      </ContexteEnTete.Provider>
    </main>
  );
}

export default function Layout() {
  const { utilisateur, deconnecter } = useSession();
  const { succes, erreur, info } = useMessages();
  const naviguer = useNavigate();
  const { pathname } = useLocation();

  async function seDeconnecter() {
    try {
      await deconnecter();
      succes('Vous êtes déconnecté.');
      naviguer('/', { replace: true });
    } catch (e) {
      erreur(e.message);
    }
  }

  const entrees = RAIL[utilisateur.role] ?? [];

  return (
    <div className="app flex min-h-screen bg-surface font-ui text-ink">
      <div className="flex flex-1">
        <aside className="sans-impression flex w-rail shrink-0 flex-col items-center pb-8 pt-6">
          <TuileLogo />

          <nav className="mt-16 flex flex-col items-center gap-3" aria-label="Navigation principale">
            {entrees.map(([icone, libelle, page]) => {
              const actif = estActive(icone, page, pathname, utilisateur.role);
              const surPlace = page === pathname;
              return (
                <button
                  key={icone}
                  type="button"
                  title={libelle}
                  aria-label={libelle}
                  aria-current={actif ? 'page' : undefined}
                  onClick={
                    surPlace
                      ? undefined
                      : page
                        ? () => naviguer(page)
                        : () => info(`L'écran « ${libelle} » arrive à une prochaine étape du projet.`)
                  }
                  className="ui-interactif btn btn-icone btn-rond-lg btn-icone-nu rail-entree"
                >
                  <Icone nom={icone} taille="lg" />
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={seDeconnecter}
            title={`Se déconnecter (${utilisateur.nom})`}
            aria-label="Se déconnecter"
            className="ui-interactif btn btn-icone btn-rond-lg btn-icone-nu mt-auto"
          >
            <Icone nom="sortie" taille="lg" />
          </button>
        </aside>

        <Principal utilisateur={utilisateur}>
          <Outlet />
        </Principal>
      </div>
    </div>
  );
}

/** Cadre des pages publiques (inscription en ligne) : pas de rail d'icônes. */
export function CadrePublic({ children }) {
  return (
    <div className="app flex min-h-screen bg-surface font-ui text-ink">
      <div className="flex flex-1">
        <aside className="sans-impression flex w-rail shrink-0 flex-col items-center pt-6">
          <TuileLogo />
        </aside>
        <Principal utilisateur={null}>{children}</Principal>
      </div>
    </div>
  );
}
