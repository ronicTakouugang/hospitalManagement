// Panneau latéral d'édition, NON modal : la page reste lisible et
// utilisable derrière lui (pas de voile, pas de piège à focus).
//  - à l'ouverture, le focus va sur son titre (annoncé par le lecteur
//    d'écran) ; à la fermeture, il revient à `origine` (la ligne d'où l'on
//    vient) ou, à défaut, à `secours` ;
//  - Échap, la croix ou un clic ailleurs demandent la fermeture : c'est le
//    parent qui décide (fermer tout de suite, ou demander confirmation
//    s'il y a des modifications) et qui passe alors `confirmation`.
// Réutilisable tel quel pour toute édition « liste + fiche » (personnel,
// patients…) : le contenu est fourni en enfants.
import { useEffect, useId, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Bouton, BoutonIcone } from './Ui.jsx';
import { jetons } from '../outils/mouvement.js';

export default function PanneauLateral({
  titre,
  sousTitre,
  surTitre = null,
  onDemandeFermeture,
  confirmation = null,
  onAbandonner,
  onReprendre,
  origine,
  secours,
  children,
  className = '',
}) {
  const reduit = useReducedMotion();
  const j = jetons();
  const idTitre = useId();
  const refPanneau = useRef(null);
  const refTitre = useRef(null);
  const refReprendre = useRef(null);
  // Lu à la fermeture seulement : la dernière valeur suffit.
  const demande = useRef(onDemandeFermeture);
  demande.current = onDemandeFermeture;
  const retour = useRef({ origine, secours });
  retour.current = { origine, secours };

  // Focus à l'ouverture, rendu à la fermeture.
  useEffect(() => {
    refTitre.current?.focus();
    return () => {
      const { origine: o, secours: s } = retour.current;
      // Après le rendu suivant : la ligne d'origine a pu être redessinée.
      requestAnimationFrame(() => {
        // Un autre panneau a déjà pris le focus (passage d'une ligne à
        // l'autre) : on ne le lui reprend pas.
        const actif = document.activeElement;
        if (actif && actif !== document.body && actif.isConnected) return;
        const cible = typeof o === 'function' ? o() : o;
        if (cible?.isConnected) cible.focus();
        else (typeof s === 'function' ? s() : s)?.focus();
      });
    };
  }, []);

  // Échap et clic ailleurs : une demande, jamais une fermeture directe.
  useEffect(() => {
    function touche(e) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        demande.current('echap');
      }
    }
    function dehors(e) {
      if (!refPanneau.current?.contains(e.target)) demande.current('dehors');
    }
    document.addEventListener('keydown', touche);
    document.addEventListener('mousedown', dehors);
    return () => {
      document.removeEventListener('keydown', touche);
      document.removeEventListener('mousedown', dehors);
    };
  }, []);

  // La question de confirmation prend le focus sur le choix prudent.
  useEffect(() => {
    if (confirmation) refReprendre.current?.focus();
  }, [confirmation]);

  return (
    <motion.aside
      ref={refPanneau}
      aria-labelledby={idTitre}
      className={`rounded-panneau border border-line bg-surface ${className}`}
      initial={reduit ? false : { opacity: 0, x: j.distancePanneau }}
      animate={{ opacity: 1, x: 0 }}
      transition={reduit ? { duration: 0 } : { duration: j.panneau, ease: j.entree }}
    >
      <div className="flex items-start gap-3 px-6 pt-6">
        <div className="min-w-0 flex-1">
          {surTitre && <div className="mb-3">{surTitre}</div>}
          <h2 id={idTitre} ref={refTitre} tabIndex={-1} className={`${surTitre ? 'text-20' : 'text-16'} font-semibold text-ink`}>
            {titre}
          </h2>
          {sousTitre && <p className="text-13 text-muted">{sousTitre}</p>}
        </div>
        <BoutonIcone icone="croix" libelle="Fermer le panneau" onClick={() => demande.current('croix')} className="-mr-2 -mt-1" />
      </div>

      {confirmation && (
        <div role="alert" className="mx-6 mt-4 rounded-carte bg-attente-fond px-4 py-3">
          <p className="text-14 font-semibold text-ink">Abandonner les modifications ?</p>
          <p className="mt-1 text-13 text-ink-soft">{confirmation}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Bouton ref={refReprendre} variante="contour" taille="sm" onClick={onReprendre}>
              Reprendre
            </Bouton>
            <Bouton variante="fantome" taille="sm" onClick={onAbandonner}>
              Abandonner
            </Bouton>
          </div>
        </div>
      )}

      <div className="px-6 pb-6 pt-5">{children}</div>
    </motion.aside>
  );
}
