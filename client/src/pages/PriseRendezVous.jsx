import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { Autocompletion, Bloc, Bouton, Champ, Icone, Identite, LigneInfo, Monogramme, Panneau, Squelette, TitrePanneau, Vide } from '../composants/Ui.jsx';
import { CalendrierDisponibilite, EtapeAccordeon, GrilleCreneaux, libelleMois } from '../composants/Planification.jsx';
import { age, emplacement, heureDepuisMinutes, jourComplet, majusculeInitiale } from '../outils/format.js';
import { aujourdhuiParis } from '../outils/fiche.js';
import { DUREE_CONSULTATION, versHeure, versMinutes } from '../../../commun/creneaux.js';

// Prise de rendez-vous en accordéon. Le parcours de base compte quatre
// étapes (spécialité, médecin, date et créneau, motif) ; une étape préalable
// facultative le précède : la secrétaire médicale y cherche le patient.
// Une étape franchie se replie ; « Modifier » la rouvre et invalide les
// suivantes. Le serveur revérifie le créneau à la confirmation.

const MOTIF_MAX = 255;
const SESSION_EXPIREE = 'Votre session a expiré. Merci de vous reconnecter.';

/** Ce que « Modifier » remet à zéro quand on rouvre une étape. */
const INVALIDE = {
  prealable: { creneauValide: false },
  specialite: { medecin: null, date: null, heure: null, creneauValide: false },
  medecin: { date: null, heure: null, creneauValide: false },
  creneau: { creneauValide: false },
};

function estFaite(cle, e) {
  if (cle === 'prealable') return Boolean(e.prealable);
  if (cle === 'specialite') return Boolean(e.specialite);
  if (cle === 'medecin') return Boolean(e.medecin);
  if (cle === 'creneau') return e.creneauValide;
  return false;
}

const nomMedecin = (m) => `Dr ${m.prenom} ${m.nom}`;
const lieu = (m) => (m?.batiment ? majusculeInitiale(emplacement(m.batiment, m.etage)) : null);
const nbCreneaux = (n) => `${n} créneau${n > 1 ? 'x' : ''} de ${DUREE_CONSULTATION} minutes`;

/** Appel à l'API ; une session expirée renvoie à la connexion. */
function useAppel() {
  const messages = useMessages();
  const { sessionPerdue } = useSession();
  return useCallback(
    async (chemin, options) => {
      try {
        return await api(chemin, options);
      } catch (e) {
        if (e.statut === 401) {
          messages.erreur(SESSION_EXPIREE);
          sessionPerdue();
        }
        throw e;
      }
    },
    [messages, sessionPerdue],
  );
}

/** Charge une liste ; null tant qu'elle n'est pas arrivée. */
function useListe(chemin, cle) {
  const appel = useAppel();
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState(null);
  const charger = useCallback(async () => {
    if (!chemin) return;
    setErreur(null);
    setListe(null);
    try {
      setListe((await appel(chemin))[cle]);
    } catch (e) {
      if (e.statut !== 401) setErreur(e.message);
    }
  }, [appel, chemin, cle]);
  useEffect(() => {
    charger();
  }, [charger]);
  return { liste, erreur, recharger: charger };
}

function ChargementListe({ colonnes = 2 }) {
  return (
    <div className={`grid gap-3 ${colonnes === 2 ? 'grid-cols-2' : ''}`} aria-busy="true" aria-label="Chargement">
      {[0, 1, 2, 3].map((i) => (
        <Squelette key={i} className="h-16 w-full rounded-carte" />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// Étapes 1 et 2 : spécialité, médecin
// ---------------------------------------------------------------------
function ChoixSpecialite({ valeur, onChoix }) {
  const { liste, erreur, recharger } = useListe('/rendez-vous/specialites', 'specialites');
  if (erreur) return <Vide texte={`Les spécialités n'ont pas pu être chargées : ${erreur}`} action={recharger} libelleAction="Réessayer" />;
  if (!liste) return <ChargementListe />;
  if (!liste.length) return <Vide texte="Aucun médecin ne reçoit de rendez-vous pour le moment." action={recharger} libelleAction="Actualiser" />;
  return (
    <ul className="grid grid-cols-2 gap-3">
      {liste.map((s) => {
        const actif = valeur?.code === s.code;
        return (
          <li key={s.code}>
            <button
              type="button"
              className="ui-interactif carte-cliquable flex w-full flex-col px-4 py-3"
              data-etat={actif ? 'actif' : undefined}
              aria-pressed={actif}
              onClick={() => onChoix({ code: s.code, libelle: s.libelle })}
            >
              <span className="text-16 font-semibold text-ink">{s.libelle}</span>
              <span className="text-13 text-muted">
                {s.medecins} médecin{s.medecins > 1 ? 's' : ''}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ChoixMedecin({ specialite, valeur, onChoix }) {
  const { liste, erreur, recharger } = useListe(`/rendez-vous/medecins?specialite=${encodeURIComponent(specialite.code)}`, 'medecins');
  if (erreur) return <Vide texte={`Les médecins n'ont pas pu être chargés : ${erreur}`} action={recharger} libelleAction="Réessayer" />;
  if (!liste) return <ChargementListe colonnes={1} />;
  if (!liste.length) {
    return <Vide texte={`Plus aucun médecin de ${specialite.libelle.toLowerCase()} ne reçoit de rendez-vous.`} action={recharger} libelleAction="Actualiser" />;
  }
  return (
    <ul className="space-y-3">
      {liste.map((m) => {
        const actif = valeur?.matricule === m.matricule;
        return (
          <li key={m.matricule}>
            <button
              type="button"
              className="ui-interactif carte-cliquable flex w-full items-center gap-4 px-4 py-3"
              data-etat={actif ? 'actif' : undefined}
              aria-pressed={actif}
              onClick={() => onChoix(m)}
            >
              <Monogramme prenom={m.prenom} nom={m.nom} />
              <Identite titre={nomMedecin(m)} sousTitre={[m.specialite, lieu(m)].filter(Boolean).join(' · ')} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------
// Étape 3 : date et créneau
// ---------------------------------------------------------------------
function EtapeCreneau({ mois, moisMin, onMois, dispo, date, heure, onDate, onHeure, alerte, onContinuer }) {
  const disponibles = useMemo(
    () => Object.fromEntries(Object.entries(dispo.jours ?? {}).map(([d, l]) => [d, l.length])),
    [dispo.jours],
  );
  const creneaux = date ? (dispo.jours?.[date] ?? []) : [];
  const jourAffiche = date?.startsWith(mois);

  let droite;
  if (dispo.erreur) {
    droite = <Vide texte={`Les disponibilités n'ont pas pu être chargées : ${dispo.erreur}`} action={dispo.recharger} libelleAction="Réessayer" />;
  } else if (dispo.chargement) {
    droite = (
      <div className="space-y-3" aria-hidden="true">
        <Squelette className="h-6 w-1/2" />
        <Squelette className="h-4 w-1/3" />
        <div className="grid grid-cols-4 gap-2 pt-3">
          {Array.from({ length: 8 }, (_, i) => (
            <Squelette key={i} className="h-controle w-full rounded-champ" />
          ))}
        </div>
      </div>
    );
  } else if (!jourAffiche) {
    droite = (
      <p className="text-14 text-muted">
        {Object.keys(disponibles).length
          ? `Choisissez un jour marqué d'un point en ${libelleMois(mois).toLowerCase()}.`
          : `Aucun créneau libre en ${libelleMois(mois).toLowerCase()} : essayez le mois suivant.`}
      </p>
    );
  } else if (!creneaux.length) {
    droite = <p className="text-14 text-muted">Plus aucun créneau libre ce jour-là. Choisissez un autre jour dans le calendrier.</p>;
  } else {
    droite = (
      <GrilleCreneaux
        nom="creneau"
        titre={majusculeInitiale(jourComplet(date))}
        detail={nbCreneaux(creneaux.length)}
        creneaux={creneaux.map(versMinutes)}
        valeur={heure}
        onChange={onHeure}
      />
    );
  }

  return (
    <>
      {alerte && (
        <p role="alert" className="mb-5 rounded-carte bg-attente-fond px-4 py-3 text-14 font-medium text-attente">
          {alerte}
        </p>
      )}
      <div className="grille-etape-creneau grid items-start gap-8">
        <CalendrierDisponibilite
          mois={mois}
          moisMin={moisMin}
          onMois={onMois}
          disponibles={disponibles}
          chargement={dispo.chargement}
          selection={date}
          onSelection={onDate}
          aujourdhui={dispo.aujourdhui ?? aujourdhuiParis()}
        />
        <div>
          {droite}
          <Bouton taille="lg" plein className="mt-6" disabled={!date || heure == null || dispo.chargement} onClick={onContinuer}>
            Continuer
          </Bouton>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------
// Récapitulatif de droite : se remplit à mesure
// ---------------------------------------------------------------------
function Valeur({ children }) {
  return children ?? <span className="font-normal text-muted">à choisir</span>;
}

function Recapitulatif({ e, titre, libellePatient, note }) {
  const m = e.medecin;
  return (
    <Panneau className="p-6">
      <TitrePanneau niveau={2} className="text-16">
        {titre}
      </TitrePanneau>
      <div className="mt-4 flex items-center gap-3 pb-4">
        {m ? (
          <Monogramme prenom={m.prenom} nom={m.nom} />
        ) : (
          <span className="flex size-avatar-md shrink-0 items-center justify-center rounded-pastille bg-sunken text-muted" aria-hidden="true">
            <Icone nom="personne" />
          </span>
        )}
        <Identite titre={m ? nomMedecin(m) : 'Médecin à choisir'} attenue={!m} sousTitre={e.specialite?.libelle ?? 'Spécialité à choisir'} />
      </div>
      {libellePatient && <LigneInfo libelle="Patient">{e.prealable ? libellePatient(e.prealable) : <Valeur />}</LigneInfo>}
      <LigneInfo libelle="Date">
        <Valeur>{e.date ? majusculeInitiale(jourComplet(e.date)) : null}</Valeur>
      </LigneInfo>
      <LigneInfo libelle="Heure">
        <Valeur>{e.heure != null ? heureDepuisMinutes(e.heure) : null}</Valeur>
      </LigneInfo>
      <LigneInfo libelle="Durée">{DUREE_CONSULTATION} minutes</LigneInfo>
      <LigneInfo libelle="Lieu">
        <Valeur>{m ? (lieu(m) ?? 'Non renseigné') : null}</Valeur>
      </LigneInfo>
      {note && <p className="mt-3 text-13 text-muted">{note}</p>}
    </Panneau>
  );
}

// ---------------------------------------------------------------------
// Parcours
// ---------------------------------------------------------------------
/**
 * @param {object} [props.etapePrealable] étape placée avant les quatre autres :
 *   { titre, sousTitre, Contenu({ valeur, onChoix }), resume(valeur), avant(valeur),
 *     libelleRecap(valeur), dossier(valeur) }
 * @param {object} [props.depart] { matricule, date, heure } : parcours préparé
 *   depuis un créneau de l'agenda (spécialité et médecin déjà choisis).
 * @param {(r) => void} props.apresConfirmation
 */
export function ParcoursRendezVous({ etapePrealable = null, depart = null, titreRecap = 'Votre rendez-vous', apresConfirmation }) {
  const appel = useAppel();
  const messages = useMessages();
  const jour = useMemo(() => aujourdhuiParis(), []);
  const moisMin = jour.slice(0, 7);
  const cles = useMemo(() => [...(etapePrealable ? ['prealable'] : []), 'specialite', 'medecin', 'creneau', 'motif'], [etapePrealable]);

  const [e, setE] = useState({ prealable: null, specialite: null, medecin: null, date: null, heure: null, creneauValide: false, motif: '' });
  const [courante, setCourante] = useState(0);
  const [mois, setMois] = useState(moisMin);
  const [dispo, setDispo] = useState({ cle: null, jours: null, aujourdhui: null, chargement: false, erreur: null });
  const [alerte, setAlerte] = useState(null);
  const [erreurMotif, setErreurMotif] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [preparation, setPreparation] = useState(Boolean(depart));
  const refTitre = useRef(null);
  const focaliser = useRef(false);

  // Le focus suit l'étape qui s'ouvre (après un choix ou « Modifier »).
  useEffect(() => {
    if (!focaliser.current) return;
    focaliser.current = false;
    refTitre.current?.focus();
  }, [courante]);

  /** Applique un changement et ouvre la première étape encore à faire. */
  function valider(cle, changement) {
    const suite = { ...e, ...changement };
    let j = cles.indexOf(cle) + 1;
    while (j < cles.length - 1 && estFaite(cles[j], suite)) j++;
    setE(suite);
    setCourante(j);
    focaliser.current = true;
  }

  function modifier(cle) {
    setE((x) => ({ ...x, ...INVALIDE[cle] }));
    setAlerte(null);
    setCourante(cles.indexOf(cle));
    focaliser.current = true;
  }

  // Parcours préparé depuis l'agenda : le médecin est relu au serveur.
  useEffect(() => {
    if (!depart) return;
    let actif = true;
    (async () => {
      try {
        const { medecins } = await appel(`/rendez-vous/medecins?matricule=${encodeURIComponent(depart.matricule)}`);
        const m = medecins[0];
        if (!actif) return;
        if (m) {
          setE((x) => ({
            ...x,
            specialite: { code: m.codeSpecialite, libelle: m.specialite },
            medecin: m,
            date: depart.date >= jour ? depart.date : null,
            heure: depart.date >= jour && depart.heure != null ? depart.heure : null,
          }));
          if (depart.date >= jour) setMois(depart.date.slice(0, 7));
          setCourante(etapePrealable ? 0 : cles.indexOf('creneau'));
        } else {
          messages.erreur("Ce médecin ne prend plus de rendez-vous : choisissez-en un autre.");
        }
      } catch (err) {
        if (err.statut !== 401) messages.erreur(err.message);
      } finally {
        if (actif) setPreparation(false);
      }
    })();
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Disponibilités : une requête par médecin et par mois affiché.
  const matricule = e.medecin?.matricule ?? null;
  const cleDispo = matricule ? `${matricule}|${mois}` : null;
  const chargerDispo = useCallback(async () => {
    if (!matricule) return null;
    const cle = `${matricule}|${mois}`;
    // Les jours d'un autre mois ne doivent pas passer pour ceux-ci pendant le chargement.
    setDispo({ cle, jours: null, aujourdhui: null, chargement: true, erreur: null });
    try {
      const r = await appel(`/rendez-vous/disponibilites?medecin=${encodeURIComponent(matricule)}&mois=${mois}`);
      setDispo({ cle, jours: r.jours, aujourdhui: r.aujourdhui, chargement: false, erreur: null });
      return r.jours;
    } catch (err) {
      setDispo({ cle, jours: null, aujourdhui: null, chargement: false, erreur: err.statut === 401 ? null : err.message });
      return null;
    }
  }, [appel, matricule, mois]);

  useEffect(() => {
    if (cleDispo && dispo.cle !== cleDispo) chargerDispo();
  }, [cleDispo, dispo.cle, chargerDispo]);

  // Tant qu'aucun jour n'est choisi, on propose le premier jour libre du mois.
  useEffect(() => {
    if (dispo.cle !== cleDispo || !dispo.jours || e.date) return;
    const premier = Object.keys(dispo.jours).sort()[0];
    if (premier) setE((x) => ({ ...x, date: premier, heure: null }));
  }, [dispo, cleDispo, e.date]);

  // Un créneau choisi qui n'est plus libre (données relues) est retiré.
  useEffect(() => {
    if (dispo.cle !== cleDispo || !dispo.jours || !e.date?.startsWith(mois) || e.heure == null) return;
    if (!(dispo.jours[e.date] ?? []).includes(versHeure(e.heure))) setE((x) => ({ ...x, heure: null }));
  }, [dispo, cleDispo, mois, e.date, e.heure]);

  async function confirmer(ev) {
    ev.preventDefault();
    if (!e.motif.trim()) {
      setErreurMotif('Indiquez le motif du rendez-vous.');
      return;
    }
    setEnvoi(true);
    try {
      const r = await appel('/rendez-vous', {
        methode: 'POST',
        corps: {
          medecin: e.medecin.matricule,
          date: e.date,
          heure: versHeure(e.heure),
          motif: e.motif.trim(),
          ...(etapePrealable ? { dossier: etapePrealable.dossier(e.prealable) } : {}),
        },
      });
      messages.succes(`Rendez-vous confirmé : ${jourComplet(e.date)} à ${heureDepuisMinutes(e.heure)} avec le ${nomMedecin(e.medecin)}.`);
      apresConfirmation(r);
    } catch (err) {
      if (err.statut === 401) return;
      if (err.code === 'creneau_pris' || err.code === 'patient_occupe') {
        // On rouvre l'étape 3 avec les créneaux du jour relus au serveur.
        const perdu = heureDepuisMinutes(e.heure);
        messages.erreur(err.message);
        setE((x) => ({ ...x, heure: null, creneauValide: false }));
        setCourante(cles.indexOf('creneau'));
        focaliser.current = true;
        setAlerte(
          err.code === 'creneau_pris'
            ? `Le créneau de ${perdu} vient d'être pris. Voici les créneaux encore libres.`
            : `Le patient a déjà un rendez-vous à ${perdu} ce jour-là. Choisissez une autre heure.`,
        );
        await chargerDispo();
      } else {
        if (err.erreurs?.motif) setErreurMotif(err.erreurs.motif);
        messages.erreur(err.message);
      }
    } finally {
      setEnvoi(false);
    }
  }

  const n = (cle) => cles.indexOf(cle) + 1;
  const etat = (cle) => {
    const i = cles.indexOf(cle);
    if (i < courante) return 'faite';
    return i === courante ? 'courante' : 'avenir';
  };
  const ouverte = cles[courante];
  const dispoAffichee = dispo.cle === cleDispo ? { ...dispo, recharger: chargerDispo } : { chargement: true };

  let note = "Rien n'est enregistré tant que vous n'avez pas confirmé à la dernière étape.";
  if (ouverte === 'creneau') {
    note = e.heure == null ? 'Choisissez un jour puis un créneau.' : "Rien n'est enregistré tant que vous n'avez pas confirmé à l'étape suivante.";
  } else if (ouverte === 'motif') {
    note = 'Vérifiez le motif, puis confirmez le rendez-vous.';
  }

  if (preparation) {
    return (
      <div className="grille-rdv grid items-start gap-5" aria-busy="true" aria-label="Préparation du rendez-vous">
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <Squelette key={i} className="h-16 w-full rounded-panneau" />
          ))}
        </div>
        <Squelette className="h-64 w-full rounded-panneau" />
      </div>
    );
  }

  const P = etapePrealable;
  return (
    <div className="grille-rdv grid items-start gap-5">
      <div className="min-w-0 space-y-3">
        {P && (
          <EtapeAccordeon
            numero={n('prealable')}
            titre={P.titre}
            sousTitre={P.sousTitre}
            etat={etat('prealable')}
            resume={e.prealable && P.resume(e.prealable)}
            avant={e.prealable && P.avant?.(e.prealable)}
            libelleModifier={`Modifier : ${P.titre.toLowerCase()}`}
            onModifier={() => modifier('prealable')}
            refTitre={ouverte === 'prealable' ? refTitre : undefined}
          >
            <P.Contenu valeur={e.prealable} onChoix={(v) => valider('prealable', { prealable: v })} />
          </EtapeAccordeon>
        )}

        <EtapeAccordeon
          numero={n('specialite')}
          titre="Spécialité"
          sousTitre="Seules les spécialités qui reçoivent des rendez-vous sont proposées."
          etat={etat('specialite')}
          resume={e.specialite?.libelle}
          libelleModifier="Modifier la spécialité"
          onModifier={() => modifier('specialite')}
          refTitre={ouverte === 'specialite' ? refTitre : undefined}
        >
          <ChoixSpecialite
            valeur={e.specialite}
            onChoix={(s) => valider('specialite', s.code === e.specialite?.code ? { specialite: s } : { specialite: s, medecin: null, date: null, heure: null })}
          />
        </EtapeAccordeon>

        <EtapeAccordeon
          numero={n('medecin')}
          titre="Médecin"
          sousTitre={e.specialite ? `Médecins de ${e.specialite.libelle.toLowerCase()} qui reçoivent des rendez-vous.` : 'Après la spécialité'}
          etat={etat('medecin')}
          resume={e.medecin && nomMedecin(e.medecin)}
          avant={e.medecin && <Monogramme prenom={e.medecin.prenom} nom={e.medecin.nom} taille="sm" />}
          libelleModifier="Modifier le médecin"
          onModifier={() => modifier('medecin')}
          refTitre={ouverte === 'medecin' ? refTitre : undefined}
        >
          {e.specialite && (
            <ChoixMedecin
              specialite={e.specialite}
              valeur={e.medecin}
              onChoix={(m) => {
                if (m.matricule !== e.medecin?.matricule) {
                  setMois(moisMin);
                  valider('medecin', { medecin: m, date: null, heure: null });
                } else valider('medecin', { medecin: m });
              }}
            />
          )}
        </EtapeAccordeon>

        <EtapeAccordeon
          numero={n('creneau')}
          titre="Date et créneau"
          sousTitre={ouverte === 'creneau' ? "Les créneaux déjà pris n'apparaissent pas dans la liste." : 'Après le médecin'}
          etat={etat('creneau')}
          resume={e.date && e.heure != null && `${majusculeInitiale(jourComplet(e.date))} · ${heureDepuisMinutes(e.heure)}`}
          libelleModifier="Modifier la date et le créneau"
          onModifier={() => modifier('creneau')}
          refTitre={ouverte === 'creneau' ? refTitre : undefined}
        >
          {e.medecin && (
            <EtapeCreneau
              mois={mois}
              moisMin={moisMin}
              onMois={setMois}
              dispo={dispoAffichee}
              date={e.date}
              heure={e.heure}
              onDate={(d) => {
                setAlerte(null);
                setE((x) => ({ ...x, date: d, heure: d === x.date ? x.heure : null }));
              }}
              onHeure={(h) => {
                setAlerte(null);
                setE((x) => ({ ...x, heure: h }));
              }}
              alerte={alerte}
              onContinuer={() => valider('creneau', { creneauValide: true })}
            />
          )}
        </EtapeAccordeon>

        <EtapeAccordeon
          numero={n('motif')}
          titre="Motif et confirmation"
          sousTitre={ouverte === 'motif' ? 'Le motif aide le médecin à préparer la consultation.' : 'Dernière étape'}
          etat={etat('motif')}
          refTitre={ouverte === 'motif' ? refTitre : undefined}
        >
          {ouverte === 'motif' && (
            <form onSubmit={confirmer} noValidate>
              <Champ
                libelle="Motif du rendez-vous"
                requis
                as="textarea"
                rows={3}
                maxLength={MOTIF_MAX}
                value={e.motif}
                erreur={erreurMotif}
                aide={`${e.motif.length} / ${MOTIF_MAX} caractères`}
                onChange={(ev) => {
                  setErreurMotif(null);
                  setE((x) => ({ ...x, motif: ev.target.value }));
                }}
              />
              <Bloc className="mt-5 px-5 py-2">
                {P && <LigneInfo separee={false} libelle="Patient">{P.libelleRecap(e.prealable)}</LigneInfo>}
                <LigneInfo separee={Boolean(P)} libelle="Médecin">
                  {nomMedecin(e.medecin)} · {e.specialite.libelle.toLowerCase()}
                </LigneInfo>
                <LigneInfo libelle="Quand">
                  {majusculeInitiale(jourComplet(e.date))} à {heureDepuisMinutes(e.heure)} · {DUREE_CONSULTATION} minutes
                </LigneInfo>
                <LigneInfo libelle="Lieu">{lieu(e.medecin) ?? 'Non renseigné'}</LigneInfo>
              </Bloc>
              <Bouton type="submit" taille="lg" className="mt-5" disabled={envoi || !e.motif.trim()}>
                {envoi ? 'Confirmation…' : 'Confirmer le rendez-vous'}
              </Bouton>
            </form>
          )}
        </EtapeAccordeon>
      </div>

      <div className="sticky top-6 space-y-5">
        <Recapitulatif e={e} titre={titreRecap} libellePatient={P?.libelleRecap} note={note} />
        {!P && e.medecin?.telephoneUnite && (
          <aside className="rounded-panneau border border-line bg-sunken p-6">
            <h2 className="text-16 font-semibold text-ink">Besoin d'un rendez-vous plus tôt ?</h2>
            <p className="mt-1 text-14 text-muted">Appelez directement le service de {e.medecin.unite.toLowerCase()}.</p>
            <a href={`tel:${e.medecin.telephoneUnite.replace(/\s/g, '')}`} className="mt-3 inline-block text-20 font-semibold text-ink">
              {e.medecin.telephoneUnite}
            </a>
          </aside>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Étape préalable de la secrétaire : chercher le patient
// ---------------------------------------------------------------------
function ChoixPatient({ valeur, onChoix }) {
  const naviguer = useNavigate();
  return (
    <Autocompletion
      libelle="Patient"
      libelleVisible={false}
      placeholder="Nom, prénom ou numéro de dossier"
      chercher={async (q) => (await api(`/recherche?q=${encodeURIComponent(q)}`)).resultats}
      cle={(p) => p.id}
      texteDe={(p) => `${p.prenom} ${p.nom}`}
      rendu={(p) => (
        <>
          <Monogramme prenom={p.prenom} nom={p.nom} taille="sm" />
          <Identite titre={`${p.prenom} ${p.nom}`} sousTitre={`${age(p.dateNaissance)} ans · dossier ${p.id}`} />
        </>
      )}
      selection={valeur}
      onChoix={(p) => p && onChoix(p)}
      extra={{ libelle: 'Nouvelle fiche patient', onChoix: () => naviguer('/patients/nouveau') }}
      messageVide="Aucun patient ne correspond."
      aide="Saisissez au moins deux lettres, puis choisissez le patient dans la liste."
    />
  );
}

export const ETAPE_PATIENT = {
  titre: 'Patient',
  sousTitre: 'Le rendez-vous sera inscrit dans son dossier.',
  Contenu: ChoixPatient,
  resume: (p) => `${p.prenom} ${p.nom}`,
  avant: (p) => <Monogramme prenom={p.prenom} nom={p.nom} taille="sm" />,
  libelleRecap: (p) => `${p.prenom} ${p.nom}`,
  dossier: (p) => p.id,
};

// ---------------------------------------------------------------------
// Page : le patient pour lui-même, la secrétaire avec l'étape patient
// ---------------------------------------------------------------------
export default function PriseRendezVous() {
  const { utilisateur } = useSession();
  const naviguer = useNavigate();
  const { state } = useLocation();
  const secretaire = utilisateur.role === 'secrétaire médicale';

  if (secretaire) {
    return (
      <ParcoursRendezVous
        etapePrealable={ETAPE_PATIENT}
        depart={state?.depart ?? null}
        titreRecap="Le rendez-vous"
        apresConfirmation={(r) => naviguer(`/patients/${encodeURIComponent(r.dossier)}`, { replace: true })}
      />
    );
  }
  return <ParcoursRendezVous apresConfirmation={() => naviguer('/tableau-de-bord', { replace: true })} />;
}
