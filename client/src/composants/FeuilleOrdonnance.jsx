// Feuille d'ordonnance A4, écrite une fois et imprimée telle quelle
// (styles/impression.css). En-tête : MediCare et l'unité du prescripteur
// (pas de table établissement).
import LogoMediCare from './LogoMediCare.jsx';
import { age, dateCourte, dateFr, emplacement, jours, majusculeInitiale } from '../outils/format.js';

const lieu = (o) => (o.batiment ? majusculeInitiale(emplacement(o.batiment, o.etage)) : null);
const ne = (o) => (o.sexe === 'F' ? 'Née' : 'Né');

export default function FeuilleOrdonnance({ o }) {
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
