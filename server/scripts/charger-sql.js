import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import { BASE, DOSSIER_SQL } from '../src/config.js';

/**
 * Crée les tables puis insère le jeu d'essai, dans une seule transaction :
 * si une ligne échoue, rien n'est enregistré.
 * (Scripts SQL fixes, écrits à l'avance, sans aucune saisie utilisateur.)
 */
export async function chargerSchemaEtJeuEssai({ vider = false } = {}) {
  const client = new pg.Client(BASE);
  await client.connect();
  try {
    const schema = await fs.readFile(path.join(DOSSIER_SQL, 'schema_postgres.sql'), 'utf8');
    const jeu = await fs.readFile(path.join(DOSSIER_SQL, 'jeu_essai.sql'), 'utf8');
    // Évolution validée à part du livrable : état actif des référentiels.
    const migration = await fs.readFile(path.join(DOSSIER_SQL, 'migration_referentiels.sql'), 'utf8');
    // Complément du jeu d'essai : un responsable d'unité encore sans unité.
    const complement = await fs.readFile(path.join(DOSSIER_SQL, 'jeu_essai_unites.sql'), 'utf8');

    await client.query('BEGIN');
    if (vider) {
      await client.query('DROP SCHEMA public CASCADE');
      await client.query('CREATE SCHEMA public');
    }
    await client.query(schema);
    await client.query(jeu);
    await client.query(migration);
    await client.query(complement);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}
