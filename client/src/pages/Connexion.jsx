import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages, ZoneMessages } from '../contexte/Messages.jsx';

export default function Connexion() {
  const { utilisateur, chargement, connecter } = useSession();
  const { succes } = useMessages();
  const naviguer = useNavigate();

  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  if (chargement) return null;
  if (utilisateur) return <Navigate to="/tableau-de-bord" replace />;

  async function soumettre(evt) {
    evt.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      const u = await connecter(email, motDePasse);
      succes(`Connexion réussie. Bienvenue, ${u.nom}.`);
      naviguer('/tableau-de-bord', { replace: true });
    } catch (e) {
      setErreur(e.message);
      setMotDePasse('');
    } finally {
      setEnvoi(false);
    }
  }

  const champ =
    'w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600';

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <ZoneMessages />
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <p className="text-2xl font-semibold text-teal-700">Gestion hospitalière</p>
          <p className="mt-2 text-sm text-slate-500">Espace personnel et patients</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-8">
          <h1 className="mb-6 text-lg font-semibold">Connexion</h1>

          {erreur && (
            <div role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {erreur}
            </div>
          )}

          <form onSubmit={soumettre} className="space-y-5">
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium">
                Adresse e-mail
              </label>
              <input
                id="email"
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={champ}
              />
            </div>

            <div>
              <label htmlFor="mot-de-passe" className="mb-1 block text-sm font-medium">
                Mot de passe
              </label>
              <input
                id="mot-de-passe"
                type="password"
                required
                autoComplete="current-password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                className={champ}
              />
            </div>

            <button
              type="submit"
              disabled={envoi}
              className="w-full rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {envoi ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
