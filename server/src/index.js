import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { PORT_API, SECRET_SESSION, RACINE_PROJET } from './config.js';
import routesSession from './routes/session.js';
import routesTableauDeBord from './routes/tableauDeBord.js';
import routesActions from './routes/actions.js';
import routesProfil from './routes/profil.js';
import routesPatients from './routes/patients.js';
import routesRendezVous from './routes/rendezVous.js';
import routesOrdonnances from './routes/ordonnances.js';
import routesReferentiels from './routes/referentiels.js';
import routesAgenda from './routes/agenda.js';
import routesUnites from './routes/unites.js';

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.use(
  session({
    name: 'sid',
    secret: SECRET_SESSION,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 8 * 60 * 60 * 1000, // une journée de travail
    },
  }),
);

// Les requêtes qui modifient quelque chose doivent être en JSON : un
// formulaire piégé sur un autre site ne peut pas envoyer ce type de requête
// sans être bloqué par le navigateur (protection CSRF).
app.use('/api', (req, res, next) => {
  // (DELETE n'a pas besoin de ce contrôle : un formulaire HTML ne peut pas
  // en envoyer, et un fetch d'un autre site est bloqué par le navigateur.)
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({ message: 'Requête invalide.' });
  }
  next();
});

app.use('/api/session', routesSession);
app.use('/api/tableau-de-bord', routesTableauDeBord);
app.use('/api/profil', routesProfil);
app.use('/api', routesPatients);
app.use('/api', routesRendezVous);
app.use('/api', routesOrdonnances);
app.use('/api', routesReferentiels);
app.use('/api', routesAgenda);
app.use('/api', routesUnites);
app.use('/api', routesActions);

app.use('/api', (req, res) => {
  res.status(404).json({ message: 'Ressource introuvable.' });
});

// En production (npm run build), Express sert aussi le front compilé.
const dossierFront = path.join(RACINE_PROJET, 'dist');
if (fs.existsSync(dossierFront)) {
  app.use(express.static(dossierFront));
  app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(dossierFront, 'index.html')));
}

// Erreurs : le détail reste dans la console du serveur, jamais à l'écran.
app.use((err, req, res, _next) => {
  console.error(err);
  const indisponible = err?.code === 'ECONNREFUSED' || err?.code === '57P03';
  res.status(indisponible ? 503 : 500).json({
    message: indisponible
      ? 'La base de données démarre encore. Réessayez dans quelques secondes.'
      : 'Une erreur est survenue. Merci de réessayer.',
  });
});

app.listen(PORT_API, () => {
  console.log(`API prête sur http://localhost:${PORT_API}`);
});
