// Agenda de la secrétaire médicale. Une seule grille (GrilleTemporelle) :
//  - vue semaine : un médecin, les jours du lundi au vendredi en colonnes ;
//  - vue jour : un jour, les médecins en colonnes.
// La vue, la date, le médecin et le rendez-vous ouvert vivent dans l'URL :
// un retour arrière ou un rafraîchissement retombe sur le même écran.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { ActionsEnTete } from '../composants/EnTete.jsx';
import GrilleTemporelle, { LegendeAgenda, refusCreneau, statutAffiche } from '../composants/GrilleTemporelle.jsx';
import DetailRendezVous, { StatutRendezVous, lieuRendezVous, titreRendezVous } from '../composants/DetailRendezVous.jsx';
import PanneauLateral from '../composants/PanneauLateral.jsx';
import { Bouton, BoutonIcone, Icone, Monogramme, Panneau, PucesFiltre, Squelette, Vide } from '../composants/Ui.jsx';
import { decaler, estJourOuvre, estJourFerie } from '../../../commun/creneaux.js';
import { jourComplet, jourMois } from '../outils/format.js';

const VUES = { semaine: 'Semaine', jour: 'Jour' };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Jour ouvré ou férié le plus proche dans le sens donné (pas de week-end). */
function jourVoisin(date, sens) {
  let d = decaler(date, sens);
  while (!estJourOuvre(d) && !estJourFerie(d)) d = decaler(d, sens);
  return d;
}

/** « 21 au 25 décembre » ; sur deux mois : « 28 décembre au 1 janvier ». */
function intervalle(debut, fin) {
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  return `${memeMois ? Number(debut.slice(8)) : jourMois(debut)} au ${jourMois(fin)}`;
}

const nomJour = (d) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(new Date(`${d}T12:00`));

function Chiffres({ titre, comptes }) {
  return (
    <section aria-labelledby="chiffres-agenda" className="rounded-panneau bg-sunken px-6 py-5">
      <h2 id="chiffres-agenda" className="text-16 font-semibold text-ink">
        {titre}
      </h2>
      <dl className="mt-3 space-y-2 text-14">
        {[
          ['Rendez-vous', comptes?.rendezVous],
          ['Annulés', comptes?.annules],
          ['Créneaux libres', comptes?.creneauxLibres],
        ].map(([libelle, n]) => (
          <div key={libelle} className="flex items-center justify-between">
            <dt className="text-ink-soft">{libelle}</dt>
            <dd className="font-semibold tabular-nums text-ink">{n ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function Agenda() {
  const naviguer = useNavigate();
  const { succes, erreur, info } = useMessages();
  const [params, setParams] = useSearchParams();
  const [d, setD] = useState(null);
  const [charge, setCharge] = useState(true);
  const [version, setVersion] = useState(0);
  const origine = useRef(null);
  const refGrille = useRef(null);

  const vue = params.get('vue') === 'jour' ? 'jour' : 'semaine';
  const dateUrl = DATE.test(params.get('date') ?? '') ? params.get('date') : null;
  const medecinUrl = params.get('medecin');
  const rdvUrl = params.get('rdv');

  /** Met à jour l'URL. La sélection d'un bloc remplace l'entrée d'historique. */
  const changer = useCallback(
    (partiel, { remplacer = false } = {}) => {
      const p = new URLSearchParams(params);
      for (const [k, v] of Object.entries(partiel)) {
        if (v === null || v === undefined || (k === 'vue' && v === 'semaine')) p.delete(k);
        else p.set(k, v);
      }
      if (!('rdv' in partiel)) p.delete('rdv');
      setParams(p, { replace: remplacer });
    },
    [params, setParams],
  );

  useEffect(() => {
    let vivant = true;
    setCharge(true);
    const q = new URLSearchParams({ vue });
    if (dateUrl) q.set('date', dateUrl);
    if (medecinUrl) q.set('medecin', medecinUrl);
    api(`/agenda?${q}`)
      .then((r) => vivant && setD(r))
      .catch((e) => vivant && erreur(e.message))
      .finally(() => vivant && setCharge(false));
    return () => {
      vivant = false;
    };
  }, [vue, dateUrl, medecinUrl, version, erreur]);

  // Flèches gauche / droite : période précédente / suivante (hors saisie).
  const deplacer = useCallback(
    (sens) => {
      if (!d) return;
      const base = d.dates[0];
      changer({ date: vue === 'semaine' ? decaler(base, 7 * sens) : jourVoisin(base, sens) });
    },
    [d, vue, changer],
  );
  useEffect(() => {
    function touche(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.target.closest?.('input, select, textarea, [role=dialog]')) return;
      if (e.key === 'ArrowLeft') deplacer(-1);
      if (e.key === 'ArrowRight') deplacer(1);
    }
    document.addEventListener('keydown', touche);
    return () => document.removeEventListener('keydown', touche);
  }, [deplacer]);

  if (!d) {
    return (
      <div className="grille-agenda-page grid items-start gap-5" aria-busy="true">
        <Panneau className="space-y-4 p-6">
          <Squelette className="h-10 w-2/3" />
          <Squelette className="h-96 w-full" />
        </Panneau>
        <Squelette className="h-40 w-full" />
      </div>
    );
  }

  const medecin = vue === 'semaine' ? (d.medecins.find((m) => m.matricule === medecinUrl) ?? d.medecins[0]) : null;
  const parColonne = (matricule, date) => d.rendezVous.filter((r) => r.matricule === matricule && r.date === date);
  const colonnes =
    vue === 'semaine'
      ? d.dates.map((date) => {
          const ferie = d.feries[date] ?? null;
          const aujourd = date === d.aujourdhui;
          return {
            cle: date,
            date,
            matricule: medecin?.matricule,
            ferie,
            libelleEntete: `${jourComplet(date)}${aujourd ? ", aujourd'hui" : ''}${ferie ? `, jour férié (${ferie})` : ''}`,
            entete: (
              <>
                <span className="text-13 text-muted">{nomJour(date)}</span>
                <span className={`text-20 font-semibold tabular-nums ${ferie ? 'text-muted' : aujourd ? 'text-accent' : 'text-ink'}`}>
                  {Number(date.slice(8))}
                </span>
              </>
            ),
            rendezVous: medecin ? parColonne(medecin.matricule, date) : [],
          };
        })
      : d.medecins.map((m) => ({
          cle: m.matricule,
          date: d.dates[0],
          matricule: m.matricule,
          ferie: d.feries[d.dates[0]] ?? null,
          libelleEntete: `Dr ${m.prenom} ${m.nom}${m.specialite ? `, ${m.specialite}` : ''}`,
          entete: (
            <span className="flex max-w-full items-center gap-2 text-14 font-medium text-ink">
              <Monogramme prenom={m.prenom} nom={m.nom} taille="xs" />
              <span className="truncate">Dr {m.nom}</span>
            </span>
          ),
          rendezVous: parColonne(m.matricule, d.dates[0]),
        }));

  const debut = d.dates[0];
  const fin = d.dates[d.dates.length - 1];
  const contientAujourdhui = d.dates.includes(d.aujourdhui);
  const choisi = d.rendezVous.find((r) => r.id === rdvUrl) ?? null;
  const libelleGrille =
    vue === 'semaine'
      ? `Agenda de Dr ${medecin?.prenom} ${medecin?.nom}, semaine du ${intervalle(debut, fin)}`
      : `Agenda des médecins, ${jourComplet(debut)}`;

  function choisir(r, bouton) {
    origine.current = bouton;
    changer({ rdv: r.id }, { remplacer: true });
  }

  function fermer() {
    changer({ rdv: null }, { remplacer: true });
  }

  function planifierA(c, minute) {
    const refus = refusCreneau(c, minute, d.aujourdhui, d.maintenant);
    if (refus) info(refus);
    else naviguer('/rendez-vous/nouveau', { state: { depart: { matricule: c.matricule, date: c.date, heure: minute } } });
  }

  async function annuler() {
    try {
      const r = await api(`/agenda/rendez-vous/${encodeURIComponent(choisi.id)}/annulation`, { methode: 'POST', corps: {} });
      succes(r.message);
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      erreur(e.message);
      setVersion((v) => v + 1);
      return false;
    }
  }

  return (
    <div className="grille-agenda-page grid items-start gap-5">
      <ActionsEnTete>
        <Bouton
          onClick={() => naviguer('/rendez-vous/nouveau', medecin ? { state: { depart: { matricule: medecin.matricule } } } : undefined)}
        >
          <Icone nom="plus" taille="sm" />
          Planifier
        </Bouton>
      </ActionsEnTete>

      <Panneau className="min-w-0 px-6 pb-5 pt-5">
        <div className="flex flex-wrap items-center gap-3">
          {vue === 'semaine' && medecin && (
            <label className="selecteur-pilule ui-interactif">
              <Monogramme prenom={medecin.prenom} nom={medecin.nom} taille="xs" />
              <span className="sr-only">Médecin</span>
              <select value={medecin.matricule} onChange={(e) => changer({ medecin: e.target.value })}>
                {d.medecins.map((m) => (
                  <option key={m.matricule} value={m.matricule}>
                    Dr {m.prenom} {m.nom}
                  </option>
                ))}
              </select>
              <Icone nom="bas" taille="sm" className="pointer-events-none text-muted" />
            </label>
          )}
          <PucesFiltre
            valeurs={Object.values(VUES)}
            valeur={VUES[vue]}
            onChange={(v) => changer({ vue: v === 'Jour' ? 'jour' : 'semaine', date: vue === 'semaine' && contientAujourdhui ? d.aujourdhui : debut })}
            libelle="Affichage de l'agenda"
          />
          <div className="ml-auto flex items-center gap-2">
            <Bouton variante="contour" disabled={contientAujourdhui} onClick={() => changer({ date: null })}>
              Aujourd'hui
            </Bouton>
            <BoutonIcone icone="gauche" variante="contour" libelle={vue === 'semaine' ? 'Semaine précédente' : 'Jour précédent'} onClick={() => deplacer(-1)} />
            <p className="px-1 text-center text-16 font-semibold tabular-nums text-ink" aria-live="polite">
              {vue === 'semaine' ? intervalle(debut, fin) : jourComplet(debut)}
            </p>
            <BoutonIcone icone="droite" variante="contour" libelle={vue === 'semaine' ? 'Semaine suivante' : 'Jour suivant'} onClick={() => deplacer(1)} />
          </div>
        </div>

        <div ref={refGrille} tabIndex={-1} className="mt-5" aria-busy={charge}>
          {colonnes.length ? (
            <GrilleTemporelle
              colonnes={colonnes}
              libelle={libelleGrille}
              aujourdhui={d.aujourdhui}
              maintenant={d.maintenant}
              selection={choisi?.id}
              onChoisir={choisir}
              onVide={planifierA}
            />
          ) : (
            <Vide texte="Aucun médecin au compte actif : il n'y a pas d'agenda à afficher." />
          )}
        </div>
        <LegendeAgenda aide="Un espace vide se clique pour planifier à cette heure-là." />
      </Panneau>

      <div className="space-y-5">
        {choisi && (
          <PanneauLateral
            key={choisi.id}
            surTitre={<StatutRendezVous statut={statutAffiche(choisi, d.aujourdhui, d.maintenant)} />}
            titre={titreRendezVous(choisi)}
            sousTitre={lieuRendezVous(choisi)}
            onDemandeFermeture={fermer}
            origine={() => origine.current ?? document.querySelector(`[aria-pressed="true"].bloc-rdv`)}
            secours={() => refGrille.current}
          >
            <DetailRendezVous
              r={choisi}
              avecMedecin={vue === 'jour'}
              annulable={choisi.statut === 'planifié' && choisi.date >= d.aujourdhui}
              onDossier={() => naviguer(`/patients/${encodeURIComponent(choisi.dossier)}`)}
              onAnnuler={annuler}
            />
          </PanneauLateral>
        )}
        <Chiffres titre={vue === 'semaine' ? 'Cette semaine' : 'Ce jour'} comptes={d.comptes} />
        {!choisi && (
          <p className="px-2 text-13 text-muted">
            Choisissez un rendez-vous dans la grille pour voir son détail{d.rendezVous.length ? '' : ' (aucun sur cette période)'}.
          </p>
        )}
      </div>
    </div>
  );
}
