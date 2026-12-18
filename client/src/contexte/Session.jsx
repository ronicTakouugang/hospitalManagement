import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

const ContexteSession = createContext(null);

export function FournisseurSession({ children }) {
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);

  // Au chargement de l'application : y a-t-il déjà une session ouverte ?
  useEffect(() => {
    api('/session')
      .then((d) => setUtilisateur(d.utilisateur))
      .catch(() => setUtilisateur(null))
      .finally(() => setChargement(false));
  }, []);

  const connecter = useCallback(async (email, motDePasse) => {
    const d = await api('/session', { methode: 'POST', corps: { email, motDePasse } });
    setUtilisateur(d.utilisateur);
    return d.utilisateur;
  }, []);

  const deconnecter = useCallback(async () => {
    await api('/session', { methode: 'DELETE' });
    setUtilisateur(null);
  }, []);

  /** Session ouverte par le serveur ailleurs (inscription en ligne). */
  const etablir = useCallback((u) => setUtilisateur(u), []);

  /** À appeler quand l'API répond 401 (session expirée). */
  const sessionPerdue = useCallback(() => setUtilisateur(null), []);

  const valeur = useMemo(
    () => ({ utilisateur, chargement, connecter, deconnecter, sessionPerdue, etablir }),
    [utilisateur, chargement, connecter, deconnecter, sessionPerdue, etablir],
  );

  return <ContexteSession.Provider value={valeur}>{children}</ContexteSession.Provider>;
}

export function useSession() {
  return useContext(ContexteSession);
}
