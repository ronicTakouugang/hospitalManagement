import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bouton,
  BoutonIcone,
  EnTeteFiche,
  Icone,
  Identite,
  Interrupteur,
  LigneInfo,
  ListeAlphabetique,
  Monogramme,
  Panneau,
  Pastille,
  PucesFiltre,
  Recherche,
  SousTitre,
  Tableau,
  TitrePanneau,
  Vide,
} from '../../composants/Ui.jsx';
import { dateFr, ecartJours, emplacement, jours, majusculeInitiale } from '../../outils/format.js';

function fonctionCourte(p) {
  return p.fonction === "responsable d'unité" ? 'Responsable' : majusculeInitiale(p.fonction);
}

const ETATS = {
  actif: ['succes', 'Actif'],
  desactive: ['danger', 'Désactivé'],
  jamais: ['neutre', 'Jamais activé'],
};

const COLONNES_COMPTES = [
  { titre: 'Identifiant', rendu: (c) => <span className="text-ink">{c.identifiant}</span> },
  { titre: 'Titulaire', rendu: (c) => c.titulaire },
  { titre: 'Type', rendu: (c) => <span className="text-ink-soft">{c.genre === 'patient' ? 'Patient' : `Personnel · ${c.fonction}`}</span> },
  {
    titre: 'État',
    rendu: (c) => {
      const [ton, libelle] = ETATS[c.etat];
      return <Pastille ton={ton}>{libelle}</Pastille>;
    },
  },
];

export default function Administrateur({ d, agir, bientot }) {
  const naviguer = useNavigate();
  const [texte, setTexte] = useState('');
  // Par défaut : le responsable de la première unité de la liste.
  const [selection, setSelection] = useState(
    () =>
      d.personnel.find((x) => x.fonction === "responsable d'unité" && x.unite === d.unites[0]?.libelle)?.matricule ??
      d.personnel[0]?.matricule,
  );
  // Membre choisi dans la recherche de l'en-tête.
  const choisi = useLocation().state?.personnel;
  useEffect(() => {
    if (choisi) setSelection(choisi);
  }, [choisi]);
  const [filtre, setFiltre] = useState('Tous');
  const [tout, setTout] = useState(false);

  const actifs = d.personnel.filter((p) => p.actif).length;
  const liste = d.personnel.filter((p) => `${p.prenom} ${p.nom}`.toLowerCase().includes(texte.trim().toLowerCase()));
  const p = d.personnel.find((x) => x.matricule === selection) ?? d.personnel[0];
  const i = d.indicateurs;
  const taux = i.lits ? Math.round((i.litsOccupes / i.lits) * 100) : 0;

  const comptes = d.comptes.filter(
    (c) =>
      filtre === 'Tous' ||
      (filtre === 'Personnel' && c.genre === 'personnel') ||
      (filtre === 'Patients' && c.genre === 'patient') ||
      (filtre === 'Désactivés' && c.etat !== 'actif'),
  );
  const visibles = tout ? comptes : comptes.slice(0, 5);

  const tuiles = [
    ['Patients suivis', <>{i.patients}</>, `+${i.nouveauxPatients} cette semaine`, 'text-ink'],
    [
      'Lits occupés',
      <>
        {i.litsOccupes}
        <span className="text-20 font-medium text-muted"> / {i.lits}</span>
      </>,
      `${taux} % d'occupation`,
      'text-accent',
    ],
    ['Rendez-vous du jour', <>{i.rdvDuJour}</>, `${i.rdvAnnules} annulé${i.rdvAnnules > 1 ? 's' : ''}`, 'text-ink'],
    [
      'En attente de lit',
      <>{i.enAttente}</>,
      i.attentePlusAncienne ? `le plus ancien : ${jours(ecartJours(i.attentePlusAncienne, d.jour))}` : 'personne en attente',
      'text-attente',
    ],
  ];

  const colonnesUnites = [
    { titre: 'Unité', rendu: (u) => <span className="font-medium text-ink">{u.libelle}</span> },
    {
      titre: 'Responsable',
      rendu: (u) => (
        <span className="flex items-center gap-3">
          <Monogramme prenom={u.prenomResponsable} nom={u.nomResponsable} taille="sm" />
          {u.prenomResponsable} {u.nomResponsable}
        </span>
      ),
    },
    { titre: 'Emplacement', rendu: (u) => <span className="text-ink-soft">{emplacement(u.batiment, u.etage, { abrege: true })}</span> },
    {
      titre: 'Occupation',
      rendu: (u) => (
        <span className="flex items-center gap-4">
          <span className="h-barre w-jauge overflow-hidden rounded-pastille bg-sunken" aria-hidden="true">
            <span
              className="largeur-part block h-full rounded-pastille bg-data-occupe"
              style={{ '--l': `${u.lits ? (u.occupes / u.lits) * 100 : 0}%` }}
            />
          </span>
          {u.occupes} / {u.lits}
        </span>
      ),
    },
    {
      titre: 'Détail',
      cache: true,
      classe: 'text-right',
      rendu: (u) => (
        <BoutonIcone icone="droite" libelle={`Détail de l'unité ${u.libelle}`} onClick={() => naviguer(`/unites/${u.code}`)} />
      ),
    },
  ];

  return (
    <div className="grille-tableau-bord grid items-start gap-5">
      {/* Colonne 1 : personnel */}
      <Panneau className="pb-3">
        <div className="px-4 pt-5">
          <div className="flex items-center">
            <TitrePanneau className="flex-1">Personnel</TitrePanneau>
            <BoutonIcone icone="plus" variante="primaire" grand libelle="Nouveau membre du personnel" onClick={() => bientot('Nouveau membre du personnel')} />
          </div>
          <SousTitre>
            {d.personnel.length} membres · {actifs} comptes actifs
          </SousTitre>
          <Recherche valeur={texte} onChange={setTexte} className="mt-4" />
        </div>
        <div className="mt-1">
          {liste.length === 0 ? (
            <Vide
              className="px-4"
              texte={`Personne ne s'appelle « ${texte.trim()} » dans le personnel.`}
              action={() => setTexte('')}
              libelleAction="Effacer la recherche"
            />
          ) : (
            <ListeAlphabetique
              elements={liste}
              cle={(x) => x.matricule}
              nomDe={(x) => x.nom}
              selection={p?.matricule}
              onSelection={setSelection}
              rendu={(x) => (
                <>
                  <Monogramme prenom={x.prenom} nom={x.nom} />
                  <Identite
                    titre={`${x.prenom} ${x.nom}`}
                    attenue={!x.actif}
                    sousTitre={`${fonctionCourte(x)}${x.unite && x.fonction !== 'secrétaire médicale' ? ` · ${x.unite}` : ''}${x.actif ? '' : ' · désactivé'}`}
                  />
                </>
              )}
            />
          )}
        </div>
      </Panneau>

      {/* Colonne 2 : fiche et référentiels */}
      <div className="space-y-5">
        {p && (
          <Panneau className="relative px-6 pb-6 pt-6">
            <BoutonIcone
              icone="crayon"
              libelle="Modifier la fiche"
              onClick={() => bientot('Modifier la fiche du personnel')}
              className="absolute right-4 top-4"
            />
            <EnTeteFiche prenom={p.prenom} nom={p.nom} detail={`Matricule ${p.matricule} · embauche en ${p.dateEmbauche.slice(0, 4)}`} />
            <div className="mt-4">
              <LigneInfo libelle="Fonction">{majusculeInitiale(p.fonction)}</LigneInfo>
              <LigneInfo libelle="Unité">{p.unite ?? '—'}</LigneInfo>
              <LigneInfo libelle="Spécialité">{p.specialite ?? '—'}</LigneInfo>
              <LigneInfo libelle="Identifiant">
                <span className="text-13">
                  {p.email.split('@')[0]}
                  <wbr />@{p.email.split('@')[1]}
                </span>
              </LigneInfo>
            </div>
            <div className="mt-1 flex items-center gap-3 border-t border-line pt-4 text-14">
              <span className="flex-1 text-muted">Compte</span>
              <Pastille ton={p.actif ? 'succes' : 'danger'}>{p.actif ? 'Actif' : 'Désactivé'}</Pastille>
              <Interrupteur
                actif={p.actif}
                libelle={p.actif ? 'Désactiver le compte' : 'Activer le compte'}
                onChange={(v) =>
                  agir(`/personnel/${encodeURIComponent(p.matricule)}/compte`, { methode: 'PATCH', corps: { actif: v } })
                }
              />
            </div>
            <p className="mt-3 text-13 text-muted">Désactiver un compte conserve l'historique : rien n'est supprimé.</p>
          </Panneau>
        )}

        <Panneau className="px-6 pb-3 pt-5">
          <TitrePanneau className="mb-2">Référentiels</TitrePanneau>
          {[
            ['Fonctions', d.referentiels.fonctions, 'fonctions'],
            ['Spécialités', d.referentiels.specialites, 'specialites'],
            ['Médicaments', d.referentiels.medicaments, 'medicaments'],
            ['Villes', d.referentiels.villes, 'villes'],
          ].map(([libelle, n, id]) => (
            <button
              key={libelle}
              type="button"
              onClick={() => naviguer(`/referentiels/${id}`)}
              className="ui-interactif ligne-tableau -mx-2 flex w-full items-center gap-3 rounded-champ px-2 py-3 text-left text-14"
            >
              <span className="flex-1 text-ink">{libelle}</span>
              <span className="text-muted">{n}</span>
              <Icone nom="droite" taille="sm" className="text-muted" />
            </button>
          ))}
        </Panneau>
      </div>

      {/* Colonne 3 : indicateurs, unités, comptes */}
      <div className="min-w-0 space-y-5">
        <Panneau className="p-6">
          <TitrePanneau>L'établissement aujourd'hui</TitrePanneau>
          <SousTitre>{majusculeInitiale(dateFr(d.jour, { avecJour: true }))}</SousTitre>
          <dl className="mt-4 grid grid-cols-4 divide-x divide-line rounded-carte border border-line">
            {tuiles.map(([libelle, valeur, detail, couleur]) => (
              <div key={libelle} className="px-5 py-4">
                <dt className="text-13 text-muted">{libelle}</dt>
                <dd className={`mt-1 text-28 font-bold ${couleur}`}>{valeur}</dd>
                <dd className="mt-1 text-13 text-muted">{detail}</dd>
              </div>
            ))}
          </dl>
        </Panneau>

        <Panneau className="px-6 pb-3 pt-5">
          <div className="flex items-center justify-between">
            <TitrePanneau>Unités de soins</TitrePanneau>
            <Bouton rond onClick={() => naviguer('/unites', { state: { creer: true } })}>
              Créer une unité
            </Bouton>
          </div>
          <Tableau
            colonnes={colonnesUnites}
            lignes={d.unites}
            cle={(u) => u.code}
            vide={<Vide texte="Aucune unité de soins n'est encore créée." action={() => naviguer('/unites', { state: { creer: true } })} libelleAction="Créer la première unité" />}
          />
        </Panneau>

        <Panneau className="px-6 pb-3 pt-5">
          <div className="flex items-center gap-5">
            <TitrePanneau>Comptes</TitrePanneau>
            <PucesFiltre
              valeurs={['Tous', 'Personnel', 'Patients', 'Désactivés']}
              valeur={filtre}
              libelle="Filtrer les comptes"
              onChange={(v) => {
                setFiltre(v);
                setTout(false);
              }}
            />
          </div>
          <Tableau
            colonnes={COLONNES_COMPTES}
            lignes={visibles}
            cle={(c) => c.identifiant}
            vide={
              <Vide
                className="py-4"
                texte={`Aucun compte « ${filtre.toLowerCase()} » pour le moment.`}
                action={() => setFiltre('Tous')}
                libelleAction="Voir tous les comptes"
              />
            }
          />
          {comptes.length > 5 && (
            <div className="border-t border-line pt-2">
              <Bouton variante="fantome" taille="sm" onClick={() => setTout((v) => !v)}>
                {tout ? 'Afficher moins' : `Afficher les ${comptes.length - 5} autres comptes`}
              </Bouton>
            </div>
          )}
        </Panneau>
      </div>
    </div>
  );
}
