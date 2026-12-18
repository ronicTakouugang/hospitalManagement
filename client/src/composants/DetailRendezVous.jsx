// Détail d'un rendez-vous, à placer dans un PanneauLateral (agenda jour ou
// semaine, ou tout autre écran qui liste des rendez-vous). Il affiche ce
// que la base connaît et propose l'annulation, avec confirmation : le
// patient la voit dans son espace. L'annulation passe statut_rdv à
// « annulé » ; la ligne n'est jamais supprimée.
import { useEffect, useRef, useState } from 'react';
import { Bouton, Monogramme, Pastille } from './Ui.jsx';
import { STATUTS, plageHoraire } from './GrilleTemporelle.jsx';
import { age, emplacement, heureDepuisMinutes, jourMois, majusculeInitiale, minutes } from '../outils/format.js';

const TON = { planifié: 'info', honoré: 'succes', encours: 'accent', annulé: 'neutre' };

/** « Mardi 22 à 10 h 30 » */
export function titreRendezVous(r) {
  const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric' }).format(new Date(`${r.date}T12:00`));
  return `${majusculeInitiale(jour)} à ${heureDepuisMinutes(minutes(r.heure))}`;
}

/** Pastille de statut, pour le haut du panneau. */
export function StatutRendezVous({ statut }) {
  return <Pastille ton={TON[statut]}>{STATUTS[statut]}</Pastille>;
}

/** « 30 minutes · cardiologie, bâtiment A, étage 2 » */
export function lieuRendezVous(r) {
  const lieu = r.unite ? `${r.unite.toLowerCase()}, ${emplacement(r.batiment, r.etage)}` : null;
  return [`${r.duree} minutes`, lieu].filter(Boolean).join(' · ');
}

/**
 * @param r            rendez-vous (lignes de /api/agenda)
 * @param annulable    vrai si planifié et pas encore passé
 * @param onDossier    ouvrir le dossier du patient
 * @param onAnnuler    () => Promise<boolean> : l'appel à l'API, vrai si réussi
 * @param avecMedecin  afficher le médecin (vue jour : plusieurs médecins)
 */
export default function DetailRendezVous({ r, annulable, onDossier, onAnnuler, avecMedecin = false }) {
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const refGarder = useRef(null);
  const refNote = useRef(null);

  useEffect(() => {
    if (confirmer) refGarder.current?.focus();
  }, [confirmer]);

  async function annuler() {
    setEnvoi(true);
    try {
      const reussi = await onAnnuler();
      setConfirmer(false);
      // Le bouton d'annulation disparaît : le focus va sur la note, qui dit
      // désormais que le rendez-vous est annulé.
      if (reussi) requestAnimationFrame(() => refNote.current?.focus());
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <Monogramme prenom={r.prenom} nom={r.nom} />
        <div className="min-w-0">
          <p className="truncate text-16 font-semibold text-ink">
            {r.prenom} {r.nom}
          </p>
          <p className="text-13 text-muted">
            {age(r.dateNaissance)} ans · dossier {r.dossier}
          </p>
        </div>
      </div>

      <dl className="mt-4 space-y-3 text-14">
        <div>
          <dt className="text-13 text-muted">Motif</dt>
          <dd className="text-ink">{r.motif}</dd>
        </div>
        {avecMedecin && (
          <div>
            <dt className="text-13 text-muted">Médecin</dt>
            <dd className="text-ink">
              Dr {r.prenomMedecin} {r.nomMedecin}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-13 text-muted">Heure</dt>
          <dd className="text-ink">{plageHoraire(r)}</dd>
        </div>
        <div>
          <dt className="text-13 text-muted">Pris le</dt>
          <dd className="text-ink">{jourMois(r.datePrise)}</dd>
        </div>
      </dl>

      <div className="mt-5 space-y-2">
        <Bouton variante="contour" plein onClick={onDossier}>
          Ouvrir le dossier
        </Bouton>
        {annulable && !confirmer && (
          <Bouton variante="danger-doux" plein onClick={() => setConfirmer(true)}>
            Annuler le rendez-vous
          </Bouton>
        )}
      </div>

      {confirmer && (
        <div role="alert" className="mt-3 rounded-carte bg-danger-fond px-4 py-3">
          <p className="text-14 font-semibold text-ink">Annuler ce rendez-vous ?</p>
          <p className="mt-1 text-13 text-ink-soft">
            {r.prenom} {r.nom} ne le verra plus dans ses rendez-vous à venir.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Bouton ref={refGarder} variante="contour" taille="sm" onClick={() => setConfirmer(false)} disabled={envoi}>
              Garder
            </Bouton>
            <Bouton variante="danger-doux" taille="sm" onClick={annuler} disabled={envoi}>
              {envoi ? 'Annulation…' : "Confirmer l'annulation"}
            </Bouton>
          </div>
        </div>
      )}

      <p ref={refNote} tabIndex={-1} className="mt-3 text-13 text-muted outline-none">
        {r.statut === 'annulé'
          ? "Ce rendez-vous est annulé. Il reste dans l'agenda et dans l'historique du patient."
          : "L'annulation passe le rendez-vous à « annulé ». La ligne reste dans l'historique du patient."}
      </p>
    </div>
  );
}
