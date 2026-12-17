// Démarre le PostgreSQL embarqué (installé par npm, rien à installer sur
// la machine). Au tout premier lancement : création du cluster dans
// .pgdata/, de la base, des tables et du jeu d'essai.

import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import EmbeddedPostgres from 'embedded-postgres';
import { BASE, DOSSIER_DONNEES } from '../src/config.js';
import { chargerSchemaEtJeuEssai } from './charger-sql.js';

const serveur = new EmbeddedPostgres({
  databaseDir: DOSSIER_DONNEES,
  port: BASE.port,
  user: BASE.user,
  password: BASE.password,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {},
  onError: (e) => {
    const texte = String(e);
    if (/ERROR|FATAL|PANIC/.test(texte)) console.error(texte.trim());
  },
});

async function baseExiste() {
  const client = new pg.Client({ ...BASE, database: 'postgres' });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [BASE.database]);
    return rowCount > 0;
  } finally {
    await client.end();
  }
}

async function arreter() {
  try {
    await serveur.stop();
  } finally {
    process.exit(0);
  }
}

try {
  if (!fs.existsSync(path.join(DOSSIER_DONNEES, 'PG_VERSION'))) {
    console.log('Premier lancement : création de la base PostgreSQL…');
    await serveur.initialise();
  }

  await serveur.start();

  if (!(await baseExiste())) {
    await serveur.createDatabase(BASE.database);
    await chargerSchemaEtJeuEssai();
    console.log('Tables créées et jeu d\'essai chargé.');
  }

  console.log(`PostgreSQL prêt sur le port ${BASE.port} (base ${BASE.database}).`);

  process.on('SIGINT', arreter);
  process.on('SIGTERM', arreter);
  setInterval(() => {}, 1 << 30); // garde le processus en vie
} catch (err) {
  console.error('Impossible de démarrer PostgreSQL :', err.message ?? err);
  await serveur.stop().catch(() => {});
  process.exit(1);
}
