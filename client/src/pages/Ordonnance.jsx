import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { ActionsEnTete } from '../composants/EnTete.jsx';
import FeuilleOrdonnance from '../composants/FeuilleOrdonnance.jsx';
import { Bouton, Icone, Panneau, Squelette } from '../composants/Ui.jsx';

// Ordonnance imprimable. La feuille est la même que celle de la rédaction
// (composants/FeuilleOrdonnance.jsx), le style d'impression aussi
// (styles/impression.css). ?imprimer=1 ouvre directement la boîte d'impression.

export default function Ordonnance() {
  const { numero } = useParams();
  const [parametres] = useSearchParams();
  const naviguer = useNavigate();
  const messages = useMessages();
  const { sessionPerdue } = useSession();
  const [o, setO] = useState(null);
  const [erreur, setErreur] = useState(null);
  const dejaImprime = useRef(false);

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      setO((await api(`/ordonnances/${encodeURIComponent(numero)}`)).ordonnance);
    } catch (e) {
      if (e.statut === 401) {
        messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
        sessionPerdue();
      } else setErreur(e);
    }
  }, [numero, messages, sessionPerdue]);

  useEffect(() => {
    charger();
  }, [charger]);

  // « Imprimer » depuis le dossier : la boîte d'impression s'ouvre une fois chargée.
  useEffect(() => {
    if (o && parametres.get('imprimer') === '1' && !dejaImprime.current) {
      dejaImprime.current = true;
      requestAnimationFrame(() => window.print());
    }
  }, [o, parametres]);

  if (erreur) {
    return (
      <Panneau className="flex flex-wrap items-center gap-4 p-6" role="alert">
        <p className="flex-1 text-14 text-ink">
          {erreur.statut === 404 ? erreur.message : `L'ordonnance n'a pas pu être chargée : ${erreur.message}`}
        </p>
        <Bouton variante="contour" onClick={erreur.statut === 404 ? () => naviguer('/tableau-de-bord') : charger}>
          {erreur.statut === 404 ? 'Retour au tableau de bord' : 'Réessayer'}
        </Bouton>
      </Panneau>
    );
  }

  return (
    <>
      <ActionsEnTete>
        <Bouton onClick={() => window.print()} disabled={!o}>
          <Icone nom="imprimante" taille="sm" />
          Imprimer
        </Bouton>
      </ActionsEnTete>
      {o ? (
        <FeuilleOrdonnance o={o} />
      ) : (
        <div className="feuille-ordonnance space-y-4" aria-busy="true" aria-label="Chargement de l'ordonnance">
          <Squelette className="h-8 w-1/3" />
          <Squelette className="h-4 w-1/2" />
          <Squelette className="mt-8 h-6 w-1/4" />
          <Squelette className="h-4 w-full" />
          <Squelette className="h-4 w-3/4" />
        </div>
      )}
    </>
  );
}
