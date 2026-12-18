// Feuille d'ordonnance, écrite une fois :
//  - « feuille » : page A4, imprimée telle quelle (styles/impression.css) ;
//    sert à la page Ordonnance et à la vue plein écran de la rédaction ;
//  - « apercu » : la même feuille en réduit, dans le panneau de rédaction.
// En-tête : MediCare et l'unité du prescripteur (pas de table établissement).
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'motion/react';
import LogoMediCare from './LogoMediCare.jsx';
import { Bouton, Icone } from './Ui.jsx';
import { apparitionPanneau, jetons } from '../outils/mouvement.js';
import { age, dateCourte, dateFr, emplacement, jours, majusculeInitiale } from '../outils/format.js';

const lieu = (o) => (o.batiment ? majusculeInitiale(emplacement(o.batiment, o.etage)) : null);
const ne = (o) => (o.sexe === 'F' ? 'Née' : 'Né');

function Apercu({ o }) {
  return (
    <article className="rounded-carte border border-line bg-surface p-4 text-12 text-ink" aria-label="Aperçu de l'ordonnance">
      <p className="text-13 font-semibold">MediCare{o.unite ? ` · unité de ${o.unite.toLowerCase()}` : ''}</p>
      {lieu(o) && <p className="text-11 text-muted">{lieu(o)}</p>}
      <p className="mt-3 text-11 text-muted">Prescripteur</p>
      <p className="font-semibold">
        Dr {o.prenomMedecin} {o.nomMedecin}
        {o.specialite ? ` · ${o.specialite.toLowerCase()}` : ''}
      </p>
      <p className="mt-2 text-11 text-muted">Patient{o.sexe === 'F' ? 'e' : ''}</p>
      <p className="font-semibold">
        {o.prenom} {o.nom} · {ne(o).toLowerCase()} le {dateCourte(o.dateNaissance)}
      </p>
      <div className="mt-3 border-t border-line pt-3">
        {o.lignes.length ? (
          <ol className="space-y-2">
            {o.lignes.map((l, i) => (
              <li key={`${l.denomination}-${l.dosage}-${i}`}>
                <p className="font-semibold">
                  {l.denomination} {l.dosage}
                </p>
                <p className="text-muted">
                  {l.posologie} · {jours(l.duree)} · quantité {l.quantite}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-muted">Aucun médicament complet pour l'instant.</p>
        )}
      </div>
      <div className="mt-3 flex justify-between border-t border-line pt-2 text-11 text-muted">
        <span>Le {dateFr(o.date)}</span>
        <span>Signature</span>
      </div>
    </article>
  );
}

export default function FeuilleOrdonnance({ o, variante = 'feuille' }) {
  if (variante === 'apercu') return <Apercu o={o} />;
  return (
    <article className="feuille-ordonnance text-14 text-ink" aria-label={o.numero ? `Ordonnance ${o.numero}` : 'Ordonnance en cours de rédaction'}>
      <header className="flex items-start justify-between gap-8 border-b border-line pb-6">
        <div className="flex items-start gap-3">
          <LogoMediCare className="size-10" />
          <div>
            <p className="text-20 font-semibold">MediCare</p>
            {o.unite && <p className="text-ink-soft">Unité de {o.unite.toLowerCase()}</p>}
            {lieu(o) && <p className="text-muted">{lieu(o)}</p>}
            {o.telephoneUnite && <p className="text-muted">Tél. {o.telephoneUnite}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-16 font-semibold">
            Dr {o.prenomMedecin} {o.nomMedecin}
          </p>
          {o.specialite && <p className="text-ink-soft">{o.specialite}</p>}
          {o.telephoneMedecin && <p className="text-muted">Tél. {o.telephoneMedecin}</p>}
        </div>
      </header>

      <div className="mt-8 flex items-end justify-between gap-8">
        <div>
          <p className="text-13 text-muted">Patient{o.sexe === 'F' ? 'e' : ''}</p>
          <p className="text-16 font-semibold">
            {o.prenom} {o.nom}
          </p>
          <p className="text-ink-soft">
            {ne(o)} le {dateCourte(o.dateNaissance)} · {age(o.dateNaissance)} ans · dossier {o.dossier}
          </p>
        </div>
        <p className="text-ink-soft">Le {dateFr(o.date)}</p>
      </div>

      <h2 className="mt-10 text-20 font-semibold">Ordonnance</h2>
      {o.lignes.length ? (
        <ol className="mt-4 space-y-5">
          {o.lignes.map((l, i) => (
            <li key={`${l.denomination}-${l.dosage}-${i}`} className="flex gap-4">
              <span className="w-6 shrink-0 text-muted">{i + 1}.</span>
              <div>
                <p className="text-16 font-semibold">
                  {l.denomination} {l.dosage}
                  <span className="font-normal text-muted"> · {l.forme}</span>
                </p>
                <p>{l.posologie}</p>
                <p className="text-ink-soft">
                  Pendant {jours(l.duree)} · quantité : {l.quantite}
                </p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-muted">Aucun médicament complet pour l'instant.</p>
      )}

      {o.observations && (
        <div className="mt-8 border-t border-line pt-4">
          <p className="text-13 text-muted">Observations</p>
          <p>{o.observations}</p>
        </div>
      )}

      <footer className="mt-auto flex items-end justify-between gap-8 pt-16">
        <p className="text-13 text-muted">{o.numero ? `Ordonnance n° ${o.numero}` : 'Numéro attribué à l’enregistrement'}</p>
        <div className="w-colonne border-t border-line-strong pt-2 text-center text-13 text-muted">Signature du médecin</div>
      </footer>
    </article>
  );
}

/**
 * Vue imprimable en plein écran, au-dessus de l'application. À l'impression,
 * impression.css ne garde qu'elle (la feuille), sans la barre d'actions.
 * Échap ferme ; le focus reste dans la vue, puis revient au déclencheur.
 */
export function VuePleinEcran({ titre, onFermer, children }) {
  const reduit = useReducedMotion();
  const j = jetons();
  const refFermer = useRef(null);
  const refVue = useRef(null);

  useEffect(() => {
    const declencheur = document.activeElement;
    const debordement = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    refFermer.current?.focus();
    function touche(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onFermer();
      } else if (e.key === 'Tab') {
        const elements = refVue.current?.querySelectorAll('button');
        if (!elements?.length) return;
        const premier = elements[0];
        const dernier = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === premier) {
          e.preventDefault();
          dernier.focus();
        } else if (!e.shiftKey && document.activeElement === dernier) {
          e.preventDefault();
          premier.focus();
        }
      }
    }
    document.addEventListener('keydown', touche);
    return () => {
      document.removeEventListener('keydown', touche);
      document.body.style.overflow = debordement;
      declencheur?.focus?.();
    };
  }, [onFermer]);

  return createPortal(
    <motion.div
      ref={refVue}
      role="dialog"
      aria-modal="true"
      aria-label={titre}
      className="app vue-impression"
      initial={reduit ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduit ? { duration: 0 } : { duration: j.standard, ease: j.entree }}
    >
      <div className="sans-impression mx-auto mb-5 flex max-w-feuille items-center gap-3">
        <p className="flex-1 text-16 font-semibold text-ink">{titre}</p>
        <Bouton onClick={() => window.print()}>
          <Icone nom="imprimante" taille="sm" />
          Imprimer
        </Bouton>
        <Bouton ref={refFermer} variante="contour" onClick={onFermer}>
          Fermer
        </Bouton>
      </div>
      <motion.div {...apparitionPanneau(reduit)}>{children}</motion.div>
    </motion.div>,
    document.body,
  );
}
