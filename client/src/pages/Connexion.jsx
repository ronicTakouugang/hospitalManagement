import { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import '@fontsource/alice';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import { useSession } from '../contexte/Session.jsx';
import { useMessages, ZoneMessages } from '../contexte/Messages.jsx';
import LogoMediCare from '../composants/LogoMediCare.jsx';

// La scène 3D (Three.js) est chargée à part : le formulaire s'affiche
// tout de suite, l'illustration arrive juste après.
const IllustrationConnexion = lazy(() => import('../composants/IllustrationConnexion.jsx'));

const SERIF = { fontFamily: "'Alice', Georgia, serif" };
const POPPINS = { fontFamily: "'Poppins', system-ui, sans-serif" };

function IconeOeil({ barre }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {barre && <path d="M4 20 20 4" />}
    </svg>
  );
}

export default function Connexion() {
  const { utilisateur, chargement, connecter } = useSession();
  const { succes } = useMessages();
  const naviguer = useNavigate();

  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [voirMotDePasse, setVoirMotDePasse] = useState(false);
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
    'w-full border-0 border-b border-[#d9d9d9] bg-transparent px-2 pb-1.5 pt-1 text-[17px] text-slate-800 ' +
    'placeholder:text-[#9b9b9b] focus:border-teal-700 focus:outline-none';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#aec3bf] px-4 py-10">
      <ZoneMessages />

      <div className="relative h-[625px] w-full max-w-[1030px] rounded-[36px] bg-[#b3ddd5] shadow-[7px_7px_7px_rgba(30,60,55,0.35)]">
        {/* Panneau gauche : logo, accroche, illustration */}
        <div className="absolute left-10 top-10 hidden lg:block">
          <LogoMediCare className="h-[60px] w-[60px]" />
          <p style={SERIF} className="mt-4 w-[290px] text-[21px] leading-7 tracking-[0.1em] text-white">
            Chez MediCare, nous prenons soin de vous, à chaque instant.
          </p>
        </div>

        {/* Panneau droit : formulaire */}
        <div className="absolute inset-0 rounded-[36px] bg-white shadow-[5px_5px_8px_rgba(30,60,55,0.25)] lg:left-[36%]">
          <p style={SERIF} className="absolute right-11 top-11 text-[13px] text-[#8a8a8a]">
            Français (FR)
            <span className="ml-1 text-[9px]">▼</span>
          </p>

          <div className="flex h-full items-center justify-center lg:justify-start lg:pl-[26.5%]">
            <div className="w-full max-w-[400px] px-6 lg:px-0">
              <h1 style={POPPINS} className="text-[21px] font-bold tracking-[0.1em] text-black">
                Connexion
              </h1>

              {erreur && (
                <p role="alert" style={SERIF} className="mt-6 rounded-md bg-red-50 px-3 py-2 text-[15px] text-red-700">
                  {erreur}
                </p>
              )}

              <form onSubmit={soumettre} className="mt-12">
                <label htmlFor="email" className="sr-only">
                  Adresse e-mail
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoFocus
                  autoComplete="username"
                  placeholder="Adresse e-mail :"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={SERIF}
                  className={champ}
                />

                <div className="relative mt-7">
                  <label htmlFor="mot-de-passe" className="sr-only">
                    Mot de passe
                  </label>
                  <input
                    id="mot-de-passe"
                    type={voirMotDePasse ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Mot de passe :"
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    style={SERIF}
                    className={`${champ} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setVoirMotDePasse((v) => !v)}
                    className="absolute bottom-1.5 right-3 text-[#6b6b6b] hover:text-black"
                    aria-label={voirMotDePasse ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    <IconeOeil barre={!voirMotDePasse} />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={envoi}
                  style={POPPINS}
                  className="mt-12 h-[38px] w-full rounded-lg bg-teal-700 text-[17px] font-semibold tracking-[0.08em] text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {envoi ? 'Connexion…' : 'Se connecter'}
                </button>
              </form>

              <p style={SERIF} className="mt-5 pl-3 text-[17px] text-[#9b9b9b]">
                Pas encore de compte ?{' '}
                <Link to="/inscription" className="text-teal-800 underline-offset-4 hover:underline">
                  Créer mon espace
                </Link>
              </p>
            </div>
          </div>
        </div>

        {/* L'illustration déborde sur le panneau blanc, comme sur la maquette */}
        <Suspense fallback={null}>
          <IllustrationConnexion className="pointer-events-none absolute left-[100px] top-[130px] hidden h-[430px] w-[450px] lg:block" />
        </Suspense>
      </div>
    </main>
  );
}
