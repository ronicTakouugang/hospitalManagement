import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages, ZoneMessages } from '../contexte/Messages.jsx';
import { majusculeInitiale } from '../outils/format.js';

// Entrées de navigation par rôle. Les écrans propres à chaque rôle
// s'ajouteront ici au fil du projet.
const ENTREES_COMMUNES = [{ chemin: '/tableau-de-bord', libelle: 'Tableau de bord' }];
const ENTREES_PAR_ROLE = {
  médecin: [],
  infirmier: [],
  'secrétaire médicale': [],
  "responsable d'unité": [],
  administrateur: [],
  patient: [],
};

export default function Layout() {
  const { utilisateur, deconnecter } = useSession();
  const { succes, erreur } = useMessages();
  const naviguer = useNavigate();

  const entrees = [...ENTREES_COMMUNES, ...(ENTREES_PAR_ROLE[utilisateur.role] ?? [])];

  async function seDeconnecter() {
    try {
      await deconnecter();
      succes('Vous êtes déconnecté.');
      naviguer('/', { replace: true });
    } catch (e) {
      erreur(e.message);
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-white">
        <p className="px-6 py-6 text-lg font-semibold text-teal-700">Gestion hospitalière</p>
        <nav className="px-3">
          <ul className="space-y-1">
            {entrees.map((e) => (
              <li key={e.chemin}>
                <NavLink
                  to={e.chemin}
                  className={({ isActive }) =>
                    `block rounded-md px-3 py-2 text-sm ${
                      isActive
                        ? 'bg-teal-50 font-medium text-teal-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  {e.libelle}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-6 border-b border-slate-200 bg-white px-8 py-4">
          <div className="text-right">
            <p className="text-sm font-medium">{utilisateur.nom}</p>
            <p className="text-xs text-slate-500">{majusculeInitiale(utilisateur.role)}</p>
          </div>
          <button
            type="button"
            onClick={seDeconnecter}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            Se déconnecter
          </button>
        </header>

        <main className="flex-1 px-8 py-8">
          <Outlet />
        </main>
      </div>

      <ZoneMessages />
    </div>
  );
}
