// Génère les empreintes (hash bcrypt) de mots de passe, à coller dans le
// jeu d'essai.
//
// Usage :  npm run empreinte -- "Hopital2026!" "AutreMotDePasse"

import bcrypt from 'bcryptjs';

const motsDePasse = process.argv.slice(2);

if (motsDePasse.length === 0) {
  console.error('Usage : npm run empreinte -- "mot de passe" ["autre mot de passe" …]');
  process.exit(1);
}

for (const mdp of motsDePasse) {
  console.log(`${mdp}\n  ${bcrypt.hashSync(mdp, 10)}`);
}
