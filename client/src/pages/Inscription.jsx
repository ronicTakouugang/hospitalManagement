import { Navigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { CadrePublic } from '../composants/Layout.jsx';
import { FormulaireFiche } from './FichePatient.jsx';

/** Inscription en ligne du patient : même formulaire, compte obligatoire,
 *  sans rail d'icônes (la personne n'est pas encore connectée). */
export default function Inscription() {
  const { utilisateur, chargement } = useSession();
  if (chargement) return null;
  if (utilisateur) return <Navigate to="/tableau-de-bord" replace />;
  return (
    <CadrePublic>
      <FormulaireFiche mode="inscription" />
    </CadrePublic>
  );
}
