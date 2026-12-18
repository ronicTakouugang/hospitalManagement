import { Outlet, useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import LogoMediCare from './LogoMediCare.jsx';
import { Icone } from './Ui.jsx';

// Rail de navigation par rôle. L'entrée « actif » est le tableau de bord
// affiché ; les autres écrans viendront aux étapes suivantes du projet.
const RAIL = {
  médecin: [['accueil', 'Accueil'], ['activite', 'Activité'], ['patients', 'Mes patients', true], ['document', 'Prescriptions'], ['cible', 'Objectifs']],
  infirmier: [['accueil', 'Accueil'], ['lit', 'Mon unité', true], ['patients', 'Patients'], ['document', 'Traitements']],
  'secrétaire médicale': [['accueil', 'Accueil'], ['calendrier', 'Agenda', true], ['patients', 'Patients'], ['lit', 'Admissions']],
  "responsable d'unité": [['accueil', 'Accueil'], ['lit', 'Lits de mon unité', true], ['patients', 'Patients'], ['equipe', 'Équipe']],
  administrateur: [['accueil', 'Accueil'], ['equipe', 'Personnel', true], ['lit', 'Unités et lits'], ['reglages', 'Référentiels']],
  patient: [['accueil', 'Accueil', true], ['calendrier', 'Mes rendez-vous'], ['personne', 'Mon profil']],
};

export default function Layout() {
  const { utilisateur, deconnecter } = useSession();
  const { succes, erreur, info } = useMessages();
  const naviguer = useNavigate();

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
        <aside className="flex w-rail shrink-0 flex-col items-center pb-8 pt-6">
          <div className="flex size-controle-lg items-center justify-center rounded-carte bg-accent-tint-strong" title="MediCare">
            <LogoMediCare className="size-8" />
          </div>

          <nav className="mt-16 flex flex-col items-center gap-3" aria-label="Navigation principale">
            {entrees.map(([icone, libelle, actif]) => (
              <button
                key={icone}
                type="button"
                title={libelle}
                aria-label={libelle}
                aria-current={actif ? 'page' : undefined}
                onClick={actif ? undefined : () => info(`L'écran « ${libelle} » arrive à une prochaine étape du projet.`)}
                className="ui-interactif btn btn-icone btn-rond-lg btn-icone-nu rail-entree"
              >
                <Icone nom={icone} taille="lg" />
              </button>
            ))}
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

        <main className="min-w-0 flex-1 py-4 pr-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
