# Hospital Management System

Hospital management web app built on a database designed with the MERISE method.

Course: *De la modélisation à la base de données*, Master Informatique, Université Paris 8.

## Stack

- **Database**: PostgreSQL 18, embedded through npm (`embedded-postgres`). Nothing to install on the machine.
- **API**: Node.js + Express, parameterized SQL queries only, session cookie.
- **Front**: React 19 + Vite + Tailwind CSS.

## Run it

Requirement: Node.js 20 or later.

```
npm install
npm run dev
```

Then open http://localhost:5173/

The first run creates the database in `.pgdata/`, the tables and the test data (about 10 seconds).

| Command | What it does |
|---|---|
| `npm run dev` | Starts the database, the API and the front together |
| `npm run base:reinit` | Resets the database to the test data (while `npm run dev` is running) |
| `npm run empreinte -- "password"` | Prints the bcrypt hash of a password |
| `npm run modele` | Converts `modeles-sources/stethoscope.fbx` into the colored `client/public/modeles/stethoscope.glb` |
| `npm run build` | Builds the front into `dist/`, served by the API |

## Test accounts

Password for every account: `Hopital2026!`

| Role | Email |
|---|---|
| Médecin | claire.martin@hopital.fr |
| Infirmier | karim.benali@hopital.fr |
| Secrétaire médicale | sophie.lefevre@hopital.fr |
| Responsable d'unité | jean.dupont@hopital.fr |
| Administrateur | nadia.haddad@hopital.fr |
| Patient | amina.diallo@mail.fr |
| Disabled account (must be refused) | julie.moreau@hopital.fr |

## Structure

```
gestion_hospitaliere.sql      graded deliverable (MySQL), kept untouched
database/
  schema_postgres.sql         PostgreSQL translation of the same schema
  jeu_essai.sql               test data
server/
  src/                        Express API (config, db, auth, routes)
  scripts/                    embedded PostgreSQL start, reset, hash generator
client/
  src/                        React app (pages, components, contexts)
```
