import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { ActionsEnTete } from '../composants/EnTete.jsx';
import {
  BarreProgression,
  Bouton,
  Cascade,
  CarteDocument,
  Icone,
  Identite,
  Monogramme,
  Panneau,
  PastilleEtiquetee,
  PucesFiltre,
  SousTitre,
  Squelette,
  TitrePanneau,
  Vide,
} from '../composants/Ui.jsx';
import {
  age,
  dateCourte,
  dateFr,
  ecartJours,
  heureFr,
  jourMois,
  jourMoisCourt,
  jours,
  minuscule,
  periode,
  SORTIES,
} from '../outils/format.js';

// Dossier patient : lecture seule pour les soignants ; seule la secrétaire
// médicale voit « Modifier ». Les âges et les durées sont calculés ici.
// Requêtes de chaque bloc : database/requetes_dossier_patient.sql.

const FILTRES = ['Tout', 'Rendez-vous', 'Séjours', 'Ordonnances'];
const TYPE_FILTRE = { 'Rendez-vous': 'rdv', Séjours: 'sejour', Ordonnances: 'ordonnance' };
const STATUT_RDV = { honoré: 'rendez-vous honoré', planifié: 'rendez-vous prévu', annulé: 'rendez-vous annulé' };
// Une couleur par type d'événement, sans second accent : l'ordonnance prend
// l'accent, le séjour et la consultation deux teintes de statut.
const POINT = { ordonnance: 'bg-accent', sejour: 'bg-info', rdv: 'bg-succes' };

function nombreMedicaments(liste) {
  const n = liste ? liste.split(' · ').length : 0;
  return `${n} médicament${n > 1 ? 's' : ''}`;
}

// ---------------------------------------------------------------------
// Identité
// ---------------------------------------------------------------------
function Identification({ p, peutModifier, naviguer }) {
  const pastilles = [
    [p.sexe === 'F' ? 'Née le' : 'Né le', dateCourte(p.dateNaissance)],
    ['Sexe', p.sexe === 'F' ? 'Féminin' : 'Masculin'],
    ['Dossier', p.dossier],
    ['Sécurité sociale', p.numSecu],
    ['Téléphone', p.telephone],
    p.email && ['E-mail', p.email],
    ['Commune', `${p.ville} · ${p.codePostal}`],
  ].filter(Boolean);

  return (
    <Panneau className="relative p-6">
      {peutModifier && (
        <Bouton
          variante="contour"
          taille="sm"
          className="absolute right-6 top-6"
          onClick={() => naviguer(`/patients/${encodeURIComponent(p.dossier)}/modifier`)}
        >
          <Icone nom="crayon" taille="sm" />
          Modifier
        </Bouton>
      )}
      <div className="flex items-center gap-5">
        <Monogramme prenom={p.prenom} nom={p.nom} taille="xl" />
        <div className="min-w-0">
          <h2 className="text-28 font-semibold text-ink">
            {p.prenom} {p.nom}
          </h2>
          <p className="mt-1 text-16 text-muted">
            {age(p.dateNaissance)} ans · patient{p.sexe === 'F' ? 'e' : ''} depuis {p.dateCreation.slice(0, 4)}
          </p>
        </div>
      </div>
      <ul className="mt-6 flex flex-wrap gap-2" aria-label="Informations administratives">
        {pastilles.map(([libelle, valeur]) => (
          <li key={libelle}>
            <PastilleEtiquetee libelle={libelle} valeur={valeur} />
          </li>
        ))}
        {p.contactUrgence && (
          <li>
            <PastilleEtiquetee ton="urgence" libelle="Urgence" valeur={`${p.contactUrgence} · ${p.telephoneUrgence}`} />
          </li>
        )}
      </ul>
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Séjour en cours, ou dernier séjour terminé
// ---------------------------------------------------------------------
function Donnee({ libelle, children }) {
  return (
    <div>
      <p className="text-13 text-muted">{libelle}</p>
      <p className="text-16 font-medium text-ink">{children}</p>
    </div>
  );
}

function Sejour({ sejour, dernier, jour, feminin }) {
  if (sejour) {
    const duree = ecartJours(sejour.dateEntree, jour);
    const moyenne = sejour.dureeMoyenne;
    return (
      <Panneau className="p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-controle-sm shrink-0 items-center justify-center rounded-pastille bg-accent-tint text-accent">
            <Icone nom="coche" taille="sm" />
          </span>
          <div className="min-w-0">
            <TitrePanneau>Séjour en cours</TitrePanneau>
            <SousTitre>
              Admis{feminin ? 'e' : ''} le {dateFr(sejour.dateEntree)}
            </SousTitre>
          </div>
        </div>
        <div className="mt-6 flex items-end gap-8">
          <Donnee libelle="Unité">{sejour.unite ?? 'À attribuer'}</Donnee>
          <Donnee libelle="Lit">{sejour.lit ?? 'En attente'}</Donnee>
          <Donnee libelle="Motif">{sejour.motif}</Donnee>
          <p className="ml-auto flex items-baseline gap-2 text-ink">
            <span className="text-40 font-semibold">{duree}</span>
            <span className="text-16 text-muted">{duree > 1 ? 'jours' : 'jour'}</span>
          </p>
        </div>
        {moyenne ? (
          <>
            <BarreProgression
              className="mt-5"
              valeur={duree / moyenne}
              libelle="Durée du séjour comparée à la durée moyenne de l'unité"
              texte={`${jours(duree)} sur ${String(moyenne).replace('.', ',')} jours en moyenne`}
            />
            <div className="mt-3 flex justify-between gap-4 text-13 text-muted">
              <span>Entrée le {jourMoisCourt(sejour.dateEntree)}</span>
              <span>Séjour moyen dans l'unité : {String(moyenne).replace('.', ',')} jours</span>
            </div>
          </>
        ) : (
          <p className="mt-5 text-13 text-muted">
            Entrée le {jourMoisCourt(sejour.dateEntree)}. L'unité n'a pas encore de séjour terminé pour servir de repère de
            durée.
          </p>
        )}
      </Panneau>
    );
  }

  if (dernier) {
    const duree = Math.max(1, ecartJours(dernier.dateEntree, dernier.dateSortie));
    return (
      <Panneau className="p-6">
        <TitrePanneau>Dernier séjour</TitrePanneau>
        <SousTitre>Aucune hospitalisation en cours</SousTitre>
        <div className="mt-6 flex flex-wrap items-end gap-8">
          <Donnee libelle="Unité">{dernier.unite ?? '—'}</Donnee>
          <Donnee libelle="Motif">{dernier.motif}</Donnee>
          <Donnee libelle="Sortie">{SORTIES[dernier.modeSortie] ?? dernier.modeSortie ?? '—'}</Donnee>
          <p className="ml-auto flex items-baseline gap-2 text-ink">
            <span className="text-40 font-semibold">{duree}</span>
            <span className="text-16 text-muted">{duree > 1 ? 'jours' : 'jour'}</span>
          </p>
        </div>
        <p className="mt-5 text-13 text-muted">Du {periode(dernier.dateEntree, dernier.dateSortie)}</p>
      </Panneau>
    );
  }

  return (
    <Panneau className="p-6">
      <TitrePanneau>Séjours</TitrePanneau>
      <Vide texte="Aucune hospitalisation enregistrée : les séjours apparaîtront ici dès une admission." />
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Traitement en cours
// ---------------------------------------------------------------------
function Traitement({ lignes, enSejour }) {
  const recente = lignes[0];
  return (
    <Panneau className="p-6">
      <TitrePanneau>Traitement en cours</TitrePanneau>
      {recente ? (
        <>
          <SousTitre>
            Prescrit le {jourMois(recente.date)} par le Dr {recente.prenomMedecin} {recente.nomMedecin}
          </SousTitre>
          <ul className="mt-5 space-y-5">
            {lignes.map((l) => {
              // Jour 1 = jour de la prescription.
              const n = l.ecoules + 1;
              return (
                <li key={`${l.prescription}-${l.denomination}`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="text-16 font-medium text-ink">
                      {l.denomination} {l.dosage}
                    </p>
                    <p className="whitespace-nowrap text-14 text-muted">
                      jour {n} sur {l.duree}
                    </p>
                  </div>
                  <BarreProgression
                    fine
                    className="mt-2"
                    valeur={n / l.duree}
                    libelle={`Avancement du traitement par ${l.denomination}`}
                    texte={`Jour ${n} sur ${l.duree}`}
                  />
                  <p className="mt-2 text-14 text-muted">{l.posologie}</p>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <Vide
          texte={
            enSejour
              ? 'Aucun médicament en cours pour ce séjour.'
              : 'Aucun traitement en cours : les ordonnances terminées restent dans le parcours de soin.'
          }
        />
      )}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Prochain rendez-vous
// ---------------------------------------------------------------------
function ProchainRendezVous({ rdv, jour, secretaire, naviguer }) {
  return (
    <Panneau className="p-6">
      <TitrePanneau>Prochain rendez-vous</TitrePanneau>
      {rdv ? (
        <>
          <div className="mt-5 flex items-center gap-4">
            <span className="flex size-date shrink-0 flex-col items-center justify-center rounded-carte bg-accent-tint text-accent">
              <span className="text-12">{new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(`${rdv.date}T12:00`))}</span>
              <span className="text-20 font-semibold">{Number(rdv.date.slice(8))}</span>
            </span>
            <div className="min-w-0">
              <p className="text-16 font-semibold text-ink">
                Dr {rdv.prenomMedecin} {rdv.nomMedecin}
              </p>
              <p className="text-14 text-muted">
                {rdv.date === jour ? "Aujourd'hui, " : ''}
                {heureFr(rdv.heure)} · {minuscule(rdv.motif)}
              </p>
            </div>
          </div>
          {secretaire && (
            <Bouton variante="contour" plein className="mt-5" onClick={() => naviguer('/tableau-de-bord')}>
              Ouvrir l'agenda
            </Bouton>
          )}
        </>
      ) : (
        <Vide
          texte="Aucun rendez-vous n'est prévu."
          action={secretaire ? () => naviguer('/tableau-de-bord') : undefined}
          libelleAction="Ouvrir l'agenda"
        />
      )}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Équipe en charge
// ---------------------------------------------------------------------
function Equipe({ equipe }) {
  return (
    <Panneau className="p-6">
      <TitrePanneau>Équipe en charge</TitrePanneau>
      {equipe.length ? (
        <ul className="mt-3">
          {equipe.map((x, i) => (
            <li key={x.matricule} className={`flex items-center gap-3 py-3 ${i ? 'border-t border-line' : ''}`}>
              <Monogramme prenom={x.prenom} nom={x.nom} />
              <Identite titre={`${x.role.startsWith('Médecin') ? 'Dr ' : ''}${x.prenom} ${x.nom}`} sousTitre={x.role} />
            </li>
          ))}
        </ul>
      ) : (
        <Vide texte="Aucun soignant rattaché pour l'instant : l'équipe apparaît avec un rendez-vous ou un séjour." />
      )}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Parcours de soin
// ---------------------------------------------------------------------
function evenement(x, jour) {
  if (x.type === 'ordonnance') {
    return {
      titre: `Ordonnance · ${nombreMedicaments(x.medicaments)}`,
      detail: `${x.medicaments ?? ''} — Dr ${x.medecin}`,
      quand: dateFr(x.date),
    };
  }
  if (x.type === 'sejour') {
    if (!x.dateFin) {
      return {
        titre: `Admission · ${x.unite ?? 'unité à attribuer'}`,
        detail: `${x.lit ? `Lit ${x.lit}` : 'En attente de lit'} · ${minuscule(x.libelle)} — séjour en cours`,
        quand: dateFr(x.date),
      };
    }
    return {
      titre: `Séjour · ${x.unite ?? '—'}`,
      detail: `${jours(Math.max(1, ecartJours(x.date, x.dateFin)))} · ${SORTIES[x.modeSortie] ?? x.modeSortie ?? 'sortie'}`,
      quand: periode(x.date, x.dateFin),
    };
  }
  return {
    titre: `Consultation · Dr ${x.medecin}`,
    detail: `${x.libelle} · ${x.date === jour && x.statut === 'planifié' ? "prévu aujourd'hui" : STATUT_RDV[x.statut]}`,
    quand: dateFr(x.date),
  };
}

function Parcours({ parcours, jour }) {
  const [filtre, setFiltre] = useState('Tout');
  const liste = filtre === 'Tout' ? parcours : parcours.filter((x) => x.type === TYPE_FILTRE[filtre]);

  return (
    <Panneau className="p-6">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex-1">
          <TitrePanneau>Parcours de soin</TitrePanneau>
          <SousTitre>Du plus récent au plus ancien</SousTitre>
        </div>
        <PucesFiltre valeurs={FILTRES} valeur={filtre} onChange={setFiltre} libelle="Filtrer le parcours de soin" />
      </div>
      {liste.length === 0 ? (
        <Vide
          className="mt-3"
          texte={filtre === 'Tout' ? 'Le parcours de soin est vide pour le moment.' : `Aucun élément dans « ${filtre} ».`}
          action={filtre === 'Tout' ? undefined : () => setFiltre('Tout')}
          libelleAction="Tout afficher"
        />
      ) : (
        <div className="relative mt-5">
          <span className="absolute inset-y-2 left-1 w-px bg-line-strong" aria-hidden="true" />
          <Cascade
            as="ol"
            className="space-y-5"
            elements={liste}
            cle={(x) => `${x.type}-${x.cle}`}
            classeElement="relative flex gap-4 pl-8"
            rendu={(x) => {
              const e = evenement(x, jour);
              return (
                <>
                  <span className={`absolute left-0 top-2 size-3 rounded-pastille ${POINT[x.type]}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-16 font-semibold text-ink">{e.titre}</p>
                    <p className="text-14 text-ink-soft">{e.detail}</p>
                  </div>
                  <p className="whitespace-nowrap text-14 text-muted">{e.quand}</p>
                </>
              );
            }}
          />
        </div>
      )}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Dernière ordonnance
// ---------------------------------------------------------------------
function DerniereOrdonnance({ ordonnance, naviguer, rediger }) {
  return (
    <Panneau className="p-6">
      <TitrePanneau>Dernière ordonnance</TitrePanneau>
      {ordonnance ? (
        <CarteDocument
          className="mt-5"
          titre={`Ordonnance du ${jourMois(ordonnance.date)}`}
          detail={`Dr ${ordonnance.medecin} · ${nombreMedicaments(ordonnance.medicaments)}`}
        >
          <Bouton variante="contour" taille="lg" onClick={() => naviguer(`/ordonnances/${encodeURIComponent(ordonnance.cle)}`)}>
            Ouvrir
          </Bouton>
          <Bouton taille="lg" onClick={() => naviguer(`/ordonnances/${encodeURIComponent(ordonnance.cle)}?imprimer=1`)}>
            <Icone nom="imprimante" taille="sm" />
            Imprimer
          </Bouton>
        </CarteDocument>
      ) : (
        <Vide texte="Aucune ordonnance n'a encore été rédigée pour ce patient." action={rediger} libelleAction="Rédiger une ordonnance" />
      )}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------
function Chargement() {
  const bloc = (lignes, className = '') => (
    <Panneau className={`space-y-4 p-6 ${className}`}>
      <Squelette className="h-6 w-1/2" />
      {Array.from({ length: lignes }, (_, i) => (
        <Squelette key={i} className="h-4 w-full" />
      ))}
    </Panneau>
  );
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement du dossier patient">
      <div className="grille-dossier-haut grid gap-5">
        <Panneau className="flex items-center gap-5 p-6">
          <Squelette className="size-avatar-xl rounded-pastille" />
          <div className="flex-1 space-y-3">
            <Squelette className="h-8 w-1/2" />
            <Squelette className="h-4 w-1/3" />
          </div>
        </Panneau>
        {bloc(3)}
      </div>
      <div className="grille-dossier-milieu grid gap-5">
        {bloc(4)}
        {bloc(2)}
        {bloc(3)}
      </div>
      <div className="grille-dossier-bas grid gap-5">
        {bloc(6)}
        {bloc(3)}
      </div>
    </div>
  );
}

export default function DossierPatient() {
  const { dossier } = useParams();
  const { utilisateur, sessionPerdue } = useSession();
  const messages = useMessages();
  const naviguer = useNavigate();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(null);

  const charger = useCallback(async () => {
    setD(null);
    setErreur(null);
    try {
      setD(await api(`/patients/${encodeURIComponent(dossier)}`));
    } catch (e) {
      if (e.statut === 401) {
        messages.erreur('Votre session a expiré. Merci de vous reconnecter.');
        sessionPerdue();
      } else {
        setErreur(e);
      }
    }
  }, [dossier, messages, sessionPerdue]);

  useEffect(() => {
    charger();
  }, [charger]);

  if (erreur) {
    return (
      <Panneau className="flex flex-wrap items-center gap-4 p-6" role="alert">
        <p className="flex-1 text-14 text-ink">
          {erreur.statut === 404 ? erreur.message : `Le dossier n'a pas pu être chargé : ${erreur.message}`}
        </p>
        {erreur.statut === 404 ? (
          <Bouton variante="contour" onClick={() => naviguer('/tableau-de-bord')}>
            Retour au tableau de bord
          </Bouton>
        ) : (
          <Bouton variante="contour" onClick={charger}>
            Réessayer
          </Bouton>
        )}
      </Panneau>
    );
  }
  if (!d) return <Chargement />;

  const derniereOrdonnance = d.parcours.find((x) => x.type === 'ordonnance');
  // Seul le médecin prescrit (le serveur le vérifie aussi).
  const rediger = utilisateur.role === 'médecin' ? () => naviguer(`/patients/${encodeURIComponent(dossier)}/ordonnance`) : undefined;

  return (
    <div className="space-y-5">
      {rediger && (
        <ActionsEnTete>
          <Bouton onClick={rediger}>
            <Icone nom="plus" taille="sm" />
            Rédiger une ordonnance
          </Bouton>
        </ActionsEnTete>
      )}
      <div className="grille-dossier-haut grid items-stretch gap-5">
        <Identification p={d.patient} peutModifier={d.peutModifier} naviguer={naviguer} />
        <Sejour sejour={d.sejour} dernier={d.dernierSejour} jour={d.jour} feminin={d.patient.sexe === 'F'} />
      </div>
      <div className="grille-dossier-milieu grid items-stretch gap-5">
        <Traitement lignes={d.traitement} enSejour={Boolean(d.sejour)} />
        <ProchainRendezVous
          rdv={d.prochainRdv}
          jour={d.jour}
          secretaire={utilisateur.role === 'secrétaire médicale'}
          naviguer={naviguer}
        />
        <Equipe equipe={d.equipe} />
      </div>
      <div className="grille-dossier-bas grid items-start gap-5">
        <Parcours parcours={d.parcours} jour={d.jour} />
        <DerniereOrdonnance ordonnance={derniereOrdonnance} naviguer={naviguer} rediger={rediger} />
      </div>
    </div>
  );
}
