import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './contexte/Session.jsx';
import Layout from './composants/Layout.jsx';
import Connexion from './pages/Connexion.jsx';
import TableauDeBord from './pages/TableauDeBord.jsx';
import MonProfil from './pages/MonProfil.jsx';
import DossierPatient from './pages/DossierPatient.jsx';
import { ModifierFiche, NouvelleFiche } from './pages/FichePatient.jsx';
import Ordonnance from './pages/Ordonnance.jsx';
import Inscription from './pages/Inscription.jsx';
import PriseRendezVous from './pages/PriseRendezVous.jsx';
import RedactionOrdonnance from './pages/RedactionOrdonnance.jsx';
import Referentiels from './pages/Referentiels.jsx';
import Unites from './pages/Unites.jsx';
import Agenda from './pages/Agenda.jsx';

const SOIGNANTS = ['médecin', 'infirmier', 'secrétaire médicale', "responsable d'unité"];
const SECRETAIRE = ['secrétaire médicale'];

/**
 * Garde côté interface : elle évite d'afficher une page vide, mais la
 * vraie protection est côté serveur (chaque route de l'API vérifie la
 * session et le rôle).
 */
function RouteProtegee({ roles, children }) {
  const { utilisateur, chargement } = useSession();
  if (chargement) return null;
  if (!utilisateur) return <Navigate to="/" replace />;
  if (roles && !roles.includes(utilisateur.role)) return <Navigate to="/tableau-de-bord" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Connexion />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route
        element={
          <RouteProtegee>
            <Layout />
          </RouteProtegee>
        }
      >
        <Route path="/tableau-de-bord" element={<TableauDeBord />} />
        <Route
          path="/mon-profil"
          element={
            <RouteProtegee roles={['patient']}>
              <MonProfil />
            </RouteProtegee>
          }
        />
        <Route
          path="/patients/nouveau"
          element={
            <RouteProtegee roles={SECRETAIRE}>
              <NouvelleFiche />
            </RouteProtegee>
          }
        />
        <Route
          path="/patients/:dossier/modifier"
          element={
            <RouteProtegee roles={SECRETAIRE}>
              <ModifierFiche />
            </RouteProtegee>
          }
        />
        <Route
          path="/patients/:dossier/ordonnance"
          element={
            <RouteProtegee roles={['médecin']}>
              <RedactionOrdonnance />
            </RouteProtegee>
          }
        />
        <Route
          path="/patients/:dossier"
          element={
            <RouteProtegee roles={SOIGNANTS}>
              <DossierPatient />
            </RouteProtegee>
          }
        />
        <Route
          path="/rendez-vous/nouveau"
          element={
            <RouteProtegee roles={['patient', ...SECRETAIRE]}>
              <PriseRendezVous />
            </RouteProtegee>
          }
        />
        <Route
          path="/agenda"
          element={
            <RouteProtegee roles={SECRETAIRE}>
              <Agenda />
            </RouteProtegee>
          }
        />
        <Route
          path="/unites/:code?"
          element={
            <RouteProtegee roles={['administrateur']}>
              <Unites />
            </RouteProtegee>
          }
        />
        <Route
          path="/referentiels/:liste?"
          element={
            <RouteProtegee roles={['administrateur']}>
              <Referentiels />
            </RouteProtegee>
          }
        />
        <Route
          path="/ordonnances/:numero"
          element={
            <RouteProtegee roles={[...SOIGNANTS, 'patient']}>
              <Ordonnance />
            </RouteProtegee>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
