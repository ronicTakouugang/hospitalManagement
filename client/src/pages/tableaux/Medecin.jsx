import { useMemo, useState } from 'react';
import {
  Bouton,
  BoutonIcone,
  Coordonnee,
  EnTeteFiche,
  Icone,
  Identite,
  ListeAlphabetique,
  Monogramme,
  Panneau,
  Pastille,
  PucesFiltre,
  Recherche,
  Tableau,
  TitrePanneau,
  Vide,
} from '../../composants/Ui.jsx';
import { age, decalerJour, heureDepuisMinutes, jourComplet, jourMoisCourt, majusculeInitiale, maintenantMinutes, minutes } from '../../outils/format.js';
import { CourbeSemaine, BarresOccupation } from './Graphiques.jsx';

// ---------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------

function statutPatient(p) {
  const e = p.sexe === 'F' ? 'e' : '';
  if (p.lit) return { cle: 'Hospitalisés', libelle: `Hospitalisé${e}`, ton: 'info' };
  if (p.sejour) return { cle: 'En attente de lit', libelle: 'En attente de lit', ton: 'attente' };
  if (p.rdvDuJour) return { cle: 'En consultation', libelle: 'En consultation', ton: 'succes' };
  return { cle: 'Suivi', libelle: 'Suivi', ton: 'neutre' };
}

function sousTitre(p) {
  const e = p.sexe === 'F' ? 'e' : '';
  if (p.lit) return `Hospitalisé${e} · lit ${p.lit}`;
  if (p.sejour) return 'En attente de lit';
  return p.motifRdv ?? '';
}

/** Repère, dans les rendez-vous du jour, celui en cours et le suivant. */
function reperes(rendezVous, estAujourdhui) {
  const actifs = rendezVous.filter((r) => r.statut === 'planifié');
  if (!estAujourdhui) return { enCours: null, suivant: actifs[0]?.id ?? null };
  const now = maintenantMinutes();
  const enCours = actifs.find((r) => minutes(r.heure) <= now && now < minutes(r.heure) + r.duree);
  const suivant = actifs.find((r) => minutes(r.heure) > now);
  return { enCours: enCours?.id ?? null, suivant: enCours ? null : (suivant?.id ?? null) };
}

function plage(r) {
  const debut = minutes(r.heure);
  return `${heureDepuisMinutes(debut)} – ${heureDepuisMinutes(debut + r.duree)}`;
}

const DEBUT_JOURNEE = 8 * 60;

// ---------------------------------------------------------------------
// Colonne 1 : mes patients
// ---------------------------------------------------------------------

function MesPatients({ patients, selection, onSelection, bientot }) {
  const [texte, setTexte] = useState('');
  const [seulementHospitalises, setSeulementHospitalises] = useState(false);
  const liste = patients.filter(
    (p) =>
      `${p.prenom} ${p.nom}`.toLowerCase().includes(texte.trim().toLowerCase()) &&
      (!seulementHospitalises || p.sejour),
  );

  return (
    <Panneau className="pb-3">
      <div className="flex items-center gap-2 px-4 pt-5">
        <BoutonIcone icone="gauche" libelle="Retour" onClick={() => bientot('Retour')} />
        <TitrePanneau className="flex-1">Mes patients</TitrePanneau>
        <BoutonIcone icone="plus" variante="primaire" grand libelle="Nouveau patient" onClick={() => bientot('Nouveau patient')} />
      </div>
      <div className="mt-4 flex gap-2 px-4">
        <Recherche valeur={texte} onChange={setTexte} className="flex-1" />
        <button
          type="button"
          onClick={() => setSeulementHospitalises((v) => !v)}
          aria-pressed={seulementHospitalises}
          aria-label="Afficher seulement les patients hospitalisés"
          title="Afficher seulement les patients hospitalisés"
          className="ui-interactif btn btn-icone btn-secondaire size-controle aria-pressed:bg-accent-tint aria-pressed:text-accent"
        >
          <Icone nom="filtres" />
        </button>
      </div>
      <div className="mt-1">
        {liste.length === 0 ? (
          <Vide
            className="px-4"
            texte={texte ? `Aucun patient ne s'appelle « ${texte.trim()} ».` : 'Aucun patient hospitalisé pour le moment.'}
            action={() => {
              setTexte('');
              setSeulementHospitalises(false);
            }}
            libelleAction="Afficher tous les patients"
          />
        ) : (
          <ListeAlphabetique
            elements={liste}
            cle={(p) => p.dossier}
            nomDe={(p) => p.nom}
            selection={selection}
            onSelection={onSelection}
            rendu={(p) => (
              <>
                <Monogramme prenom={p.prenom} nom={p.nom} />
                <Identite titre={`${p.prenom} ${p.nom}`} sousTitre={sousTitre(p)} />
              </>
            )}
          />
        )}
      </div>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Colonne 2 : fiche du patient et journée
// ---------------------------------------------------------------------

function FichePatient({ p, bientot }) {
  if (!p) return null;
  const lignes = [
    ['Téléphone', p.telephone, <BoutonIcone key="t" icone="telephone" variante="primaire" grand href={`tel:${p.telephone.replace(/\s/g, '')}`} libelle="Appeler" />],
    p.email && ['Adresse e-mail', p.email, <BoutonIcone key="m" icone="mail" variante="primaire" grand href={`mailto:${p.email}`} libelle="Écrire un e-mail" />],
    [
      'Commune',
      `${p.ville} · ${p.codePostal}`,
      <BoutonIcone key="d" icone="document" variante="contour" grand libelle="Dossier patient" onClick={() => bientot('Dossier patient')} />,
    ],
  ].filter(Boolean);

  return (
    <Panneau className="relative px-6 pb-5 pt-6">
      <BoutonIcone
        icone="crayon"
        libelle="Modifier la fiche patient"
        onClick={() => bientot('Modifier la fiche patient')}
        className="absolute right-4 top-4"
      />
      <EnTeteFiche prenom={p.prenom} nom={p.nom} detail={`${age(p.dateNaissance)} ans · dossier ${p.dossier}`} />
      <div className="mt-5 space-y-4">
        {lignes.map(([libelle, valeur, bouton]) => (
          <Coordonnee key={libelle} libelle={libelle} valeur={valeur} action={bouton} />
        ))}
      </div>
    </Panneau>
  );
}

function MaJournee({ jour, rendezVous, ids, estAujourdhui }) {
  const derniere = rendezVous.length ? Math.max(...rendezVous.map((r) => minutes(r.heure))) : 14 * 60;
  const finHeure = Math.max(14, Math.floor(derniere / 60));
  const heures = [];
  for (let h = 8; h <= finHeure; h += 1) heures.push(h);
  const rang = (m) => (m - DEBUT_JOURNEE) / 60;
  const now = maintenantMinutes();

  return (
    <Panneau className="px-6 pb-5 pt-5">
      <div className="flex items-baseline justify-between">
        <TitrePanneau>Ma journée</TitrePanneau>
        <span className="text-14 text-muted">{jourMoisCourt(jour)}</span>
      </div>
      <div className="haut-heures relative mt-4" style={{ '--n': heures.length - 1 }}>
        {heures.map((h) => (
          <span key={h} className="pos-heure absolute left-0 mt-3 -translate-y-1/2 text-13 text-muted" style={{ '--h': h - 8 }}>
            {h}:00
          </span>
        ))}
        <span className="absolute inset-y-0 left-axe-heures w-px bg-line" aria-hidden="true" />
        {estAujourdhui && now >= DEBUT_JOURNEE && now <= finHeure * 60 + 60 && (
          <span className="pos-heure absolute left-10 right-0 z-10 flex items-center" style={{ '--h': rang(now) }} aria-hidden="true">
            <span className="size-point -translate-y-1/2 rounded-pastille bg-accent" />
            <span className="h-trait flex-1 -translate-y-1/2 bg-accent" />
          </span>
        )}
        {rendezVous.map((r) => {
          const annule = r.statut === 'annulé';
          const fort = r.id === ids.enCours || r.id === ids.suivant;
          return (
            <div
              key={r.id}
              className={`pos-heure absolute left-16 right-0 min-h-evenement rounded-champ border px-3 py-1 ${
                annule
                  ? 'border-dashed border-line-strong bg-surface text-muted'
                  : fort
                    ? 'border-accent-line bg-accent-tint'
                    : 'border-transparent bg-sunken'
              }`}
              style={{ '--h': rang(minutes(r.heure)) }}
            >
              {annule ? (
                <p className="truncate text-14 line-through">
                  {r.prenom} {r.nom} · annulé
                </p>
              ) : (
                <>
                  <p className="truncate text-14 font-semibold text-ink">
                    {r.prenom} {r.nom}
                  </p>
                  <p className={`text-13 ${fort ? 'text-accent' : 'text-muted'}`}>{plage(r)}</p>
                </>
              )}
            </div>
          );
        })}
      </div>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Colonne 3 : frise du jour, graphiques, tableau des patients
// ---------------------------------------------------------------------

function Frise({ jour, estAujourdhui, rendezVous, ids, changerJour }) {
  const derniere = rendezVous.length ? Math.max(...rendezVous.map((r) => minutes(r.heure) + r.duree)) : 15 * 60;
  const finHeure = Math.max(15, Math.ceil(derniere / 60));
  const etendue = finHeure * 60 - DEBUT_JOURNEE;
  const x = (m) => `${((m - DEBUT_JOURNEE) / etendue) * 100}%`;
  const heures = [];
  for (let h = 8; h <= finHeure; h += 1) heures.push(h);
  const now = maintenantMinutes();

  return (
    <Panneau className="p-6">
      <div className="flex items-center justify-between">
        <TitrePanneau>
          {estAujourdhui ? `Aujourd'hui, ${jourComplet(jour)}` : majusculeInitiale(jourComplet(jour))}
        </TitrePanneau>
        <div className="flex gap-2">
          <BoutonIcone icone="gauche" variante="contour" grand libelle="Jour précédent" onClick={() => changerJour(decalerJour(jour, -1))} />
          <BoutonIcone icone="droite" variante="contour" grand libelle="Jour suivant" onClick={() => changerJour(decalerJour(jour, 1))} />
        </div>
      </div>

      <div className="relative mt-5 h-5 text-13 text-muted" aria-hidden="true">
        {heures.map((h, i) => (
          <span
            key={h}
            className={`pos-x absolute top-0 ${i === 0 ? '' : i === heures.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
            style={{ '--x': x(h * 60) }}
          >
            {h}:00
          </span>
        ))}
      </div>
      <div className="haut-frise relative mt-2 border-t border-line" style={{ '--n': Math.max(4, rendezVous.length) }}>
        {heures.slice(1, -1).map((h) => (
          <span key={h} className="pos-x absolute inset-y-0 w-px bg-line" style={{ '--x': x(h * 60) }} aria-hidden="true" />
        ))}
        {estAujourdhui && now > DEBUT_JOURNEE && now < finHeure * 60 && (
          <span className="pos-x absolute inset-y-0 z-10 w-trait bg-accent" style={{ '--x': x(now) }} aria-hidden="true">
            <span className="absolute -top-1 left-1/2 size-3 -translate-x-1/2 rounded-pastille bg-accent" />
          </span>
        )}
        {rendezVous.length === 0 && (
          <Vide
            className="absolute inset-x-0 top-6 justify-center"
            texte="Aucun rendez-vous ce jour-là."
            action={() => changerJour(decalerJour(jour, 1))}
            libelleAction="Voir le jour suivant"
          />
        )}
        {rendezVous.map((r, i) => {
          const annule = r.statut === 'annulé';
          const fort = r.id === ids.enCours || r.id === ids.suivant;
          if (annule) {
            return (
              <div
                key={r.id}
                className="pos-frise-court absolute flex items-center gap-2 rounded-carte border border-dashed border-line-strong bg-surface px-3 py-2 text-14 text-muted"
                style={{ '--i': i, '--x': x(minutes(r.heure)) }}
                title={`${r.prenom} ${r.nom} · rendez-vous annulé`}
              >
                <Monogramme prenom={r.prenom} nom={r.nom} taille="xs" />
                <span className="line-through">{heureDepuisMinutes(minutes(r.heure))}</span>
              </div>
            );
          }
          return (
            <div
              key={r.id}
              className={`pos-frise absolute flex max-w-evenement-max items-center gap-3 rounded-carte border py-2 pl-2 pr-4 ${
                fort ? 'border-accent-line bg-accent-tint' : 'border-transparent bg-sunken'
              }`}
              style={{ '--i': i, '--x': x(minutes(r.heure)) }}
            >
              <Monogramme prenom={r.prenom} nom={r.nom} taille="sm" />
              <span className="min-w-0">
                <span className={`block text-13 ${fort ? 'text-accent' : 'text-muted'}`}>
                  {plage(r)}
                  {r.id === ids.enCours && ' · en cours'}
                  {r.id === ids.suivant && ' · à suivre'}
                </span>
                <span className="block truncate text-14 font-semibold text-ink">
                  {r.prenom} {r.nom} · {r.motif.charAt(0).toLowerCase() + r.motif.slice(1)}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </Panneau>
  );
}

const FILTRES = ['Tous', 'Hospitalisés', 'En consultation', 'En attente de lit'];

function TableauPatients({ patients, onOuvrir, bientot }) {
  const [filtre, setFiltre] = useState('Tous');
  const liste = patients.filter((p) => filtre === 'Tous' || statutPatient(p).cle === filtre);
  const colonnes = [
    {
      titre: 'Nom',
      rendu: (p) => (
        <span className="flex items-center gap-3 font-medium text-ink">
          <Monogramme prenom={p.prenom} nom={p.nom} taille="sm" />
          {p.prenom} {p.nom}
        </span>
      ),
    },
    { titre: 'Prise en charge', rendu: (p) => <span className="text-ink-soft">{p.motifSejour ?? p.motifRdv}</span> },
    { titre: 'Numéro de dossier', rendu: (p) => <span className="text-ink-soft">{p.dossier}</span> },
    {
      titre: 'Statut',
      rendu: (p) => {
        const s = statutPatient(p);
        return <Pastille ton={s.ton}>{s.libelle}</Pastille>;
      },
    },
    {
      titre: 'Actions',
      cache: true,
      rendu: (p) => (
        <span className="flex justify-end gap-1">
          <BoutonIcone icone="crayon" libelle="Modifier" onClick={() => bientot('Modifier la fiche patient')} />
          <BoutonIcone icone="droite" libelle="Afficher la fiche" onClick={() => onOuvrir(p.dossier)} />
        </span>
      ),
    },
  ];

  return (
    <Panneau className="px-6 pb-4 pt-5">
      <div className="flex items-center gap-5">
        <TitrePanneau>Patients</TitrePanneau>
        <PucesFiltre valeurs={FILTRES} valeur={filtre} onChange={setFiltre} libelle="Filtrer les patients" className="flex-1" />
        <BoutonIcone icone="plus" variante="primaire" grand libelle="Nouveau patient" onClick={() => bientot('Nouveau patient')} />
      </div>
      <Tableau
        colonnes={colonnes}
        lignes={liste}
        cle={(p) => p.dossier}
        vide={
          <Vide
            className="py-6"
            texte={`Aucun patient « ${filtre.toLowerCase()} » aujourd'hui.`}
            action={() => setFiltre('Tous')}
            libelleAction="Voir tous les patients"
          />
        }
      />
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------

export default function Medecin({ d, bientot, changerJour }) {
  const estAujourdhui = d.jour === d.aujourdhui;
  const ids = useMemo(() => reperes(d.rendezVous, estAujourdhui), [d.rendezVous, estAujourdhui]);
  const parDefaut = d.rendezVous.find((r) => r.id === (ids.enCours ?? ids.suivant))?.dossier ?? d.patients[0]?.dossier;
  const [selection, setSelection] = useState(parDefaut);
  const patient = d.patients.find((p) => p.dossier === selection) ?? d.patients[0];

  function ouvrir(dossier) {
    setSelection(dossier);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="grille-tableau-bord grid items-start gap-5">
      <MesPatients patients={d.patients} selection={patient?.dossier} onSelection={setSelection} bientot={bientot} />

      <div className="space-y-5">
        {patient ? (
          <FichePatient p={patient} bientot={bientot} />
        ) : (
          <Panneau className="p-6">
            <Vide texte="Aucun patient suivi pour le moment." action={() => bientot('Nouveau patient')} libelleAction="Ajouter un patient" />
          </Panneau>
        )}
        <MaJournee jour={d.jour} rendezVous={d.rendezVous} ids={ids} estAujourdhui={estAujourdhui} />
      </div>

      <div className="min-w-0 space-y-5">
        <Frise jour={d.jour} estAujourdhui={estAujourdhui} rendezVous={d.rendezVous} ids={ids} changerJour={changerJour} />
        <div className="grid grid-cols-2 gap-5">
          <CourbeSemaine semaine={d.semaine} jour={d.jour} />
          {d.unite ? (
            <BarresOccupation unite={d.unite} jour={d.jour} aujourdhui={d.aujourdhui} />
          ) : (
            <Panneau className="p-6">
              <Vide texte="Vous n'êtes rattaché à aucune unité : l'occupation des lits s'affichera dès votre affectation." />
            </Panneau>
          )}
        </div>
        <TableauPatients patients={d.patients} onOuvrir={ouvrir} bientot={bientot} />
      </div>
    </div>
  );
}
