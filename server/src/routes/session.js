import { Router } from 'express';
import { verifierIdentifiants, exigerConnexion } from '../auth.js';

const routeur = Router();

const MESSAGE_ECHEC = "Connexion impossible. Vérifiez vos identifiants ou contactez l'accueil.";

// Utilisateur actuellement connecté (ou 401)
routeur.get('/', exigerConnexion, (req, res) => {
  res.json({ utilisateur: req.session.utilisateur });
});

// Connexion
routeur.post('/', async (req, res, next) => {
  try {
    const utilisateur = await verifierIdentifiants(req.body?.email, req.body?.motDePasse);

    if (!utilisateur) {
      // Message unique : on ne dit jamais si c'est l'adresse,
      // le mot de passe ou l'état du compte qui pose problème.
      return res.status(401).json({ message: MESSAGE_ECHEC });
    }

    // Nouvel identifiant de session à chaque connexion
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.utilisateur = utilisateur;
      req.session.save((err2) => {
        if (err2) return next(err2);
        res.json({ utilisateur });
      });
    });
  } catch (err) {
    next(err);
  }
});

// Déconnexion
routeur.delete('/', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('sid');
    res.status(204).end();
  });
});

export default routeur;
