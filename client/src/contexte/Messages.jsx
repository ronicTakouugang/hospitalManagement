import { createContext, useContext, useMemo } from 'react';
import { Toaster, toast } from 'sonner';

const ContexteMessages = createContext(null);
const DUREE_AFFICHAGE = 6000;

/** Messages de succès, d'erreur et d'information, affichés par Sonner. */
export function FournisseurMessages({ children }) {
  const valeur = useMemo(
    () => ({
      succes: (texte) => toast.success(texte),
      erreur: (texte) => toast.error(texte),
      info: (texte) => toast(texte),
    }),
    [],
  );

  return (
    <ContexteMessages.Provider value={valeur}>
      {children}
      <Toaster
        position="top-right"
        duration={DUREE_AFFICHAGE}
        visibleToasts={3}
        closeButton
        className="toasts"
        toastOptions={{ closeButtonAriaLabel: 'Fermer le message' }}
      />
    </ContexteMessages.Provider>
  );
}

export function useMessages() {
  return useContext(ContexteMessages);
}

/** Conservé pour les pages qui l'importent : Sonner est monté une seule fois, plus haut. */
export function ZoneMessages() {
  return null;
}
