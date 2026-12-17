import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ContexteMessages = createContext(null);
const DUREE_AFFICHAGE = 6000;

/** Messages de succès / d'erreur affichés après chaque action. */
export function FournisseurMessages({ children }) {
  const [messages, setMessages] = useState([]);
  const compteur = useRef(0);

  const retirer = useCallback((id) => {
    setMessages((liste) => liste.filter((m) => m.id !== id));
  }, []);

  const ajouter = useCallback(
    (type, texte) => {
      const id = ++compteur.current;
      setMessages((liste) => [...liste, { id, type, texte }]);
      setTimeout(() => retirer(id), DUREE_AFFICHAGE);
    },
    [retirer],
  );

  const valeur = useMemo(
    () => ({
      messages,
      retirer,
      succes: (texte) => ajouter('succes', texte),
      erreur: (texte) => ajouter('erreur', texte),
    }),
    [messages, retirer, ajouter],
  );

  return <ContexteMessages.Provider value={valeur}>{children}</ContexteMessages.Provider>;
}

export function useMessages() {
  return useContext(ContexteMessages);
}

/** Zone d'affichage des messages, en haut de la page. */
export function ZoneMessages() {
  const { messages, retirer } = useMessages();
  if (messages.length === 0) return null;

  return (
    <div className="fixed right-6 top-20 z-50 flex w-full max-w-sm flex-col gap-3" aria-live="polite">
      {messages.map((m) => (
        <div
          key={m.id}
          role={m.type === 'erreur' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-4 rounded-md border px-4 py-3 text-sm ${
            m.type === 'succes'
              ? 'border-teal-200 bg-teal-50 text-teal-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{m.texte}</span>
          <button
            type="button"
            onClick={() => retirer(m.id)}
            className="text-current opacity-60 hover:opacity-100"
            aria-label="Fermer le message"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
