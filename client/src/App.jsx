import { Navigate, Route, Routes } from 'react-router-dom';
import { useSession } from './contexte/Session.jsx';
import Layout from './composants/Layout.jsx';
import Connexion from './pages/Connexion.jsx';
import TableauDeBord from './pages/TableauDeBord.jsx';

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
      <Route
        element={
          <RouteProtegee>
            <Layout />
          </RouteProtegee>
        }
      >
        <Route path="/tableau-de-bord" element={<TableauDeBord />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
