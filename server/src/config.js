import path from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const RACINE_PROJET = racine;
export const DOSSIER_DONNEES = path.join(racine, '.pgdata');
export const DOSSIER_SQL = path.join(racine, 'database');

// Base PostgreSQL embarquée. Le port 5433 évite tout conflit avec un
// PostgreSQL déjà installé sur la machine (qui écoute en général sur 5432).
export const BASE = {
  host: process.env.PGHOST ?? 'localhost',
  port: Number(process.env.PGPORT ?? 5433),
  user: process.env.PGUSER ?? 'postgres',
  password: process.env.PGPASSWORD ?? 'postgres',
  database: process.env.PGDATABASE ?? 'gestion_hospitaliere',
};

export const PORT_API = Number(process.env.PORT ?? 3001);

export const SECRET_SESSION =
  process.env.SESSION_SECRET ?? 'secret-de-developpement-a-changer-en-production';

export const FUSEAU = 'Europe/Paris';
