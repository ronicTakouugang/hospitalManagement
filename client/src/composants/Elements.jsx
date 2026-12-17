import { majusculeInitiale } from '../outils/format.js';

export function Carte({ libelle, valeur, detail }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6">
      <p className="text-sm text-slate-500">{libelle}</p>
      <p className="mt-2 text-3xl font-semibold text-slate-900">{valeur}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

export function Vide({ children }) {
  return (
    <p className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

export function Bloc({ titre, sousTitre, children }) {
  return (
    <section>
      <div className="mb-4">
        <h2 className="text-base font-semibold">{titre}</h2>
        {sousTitre && <p className="text-sm text-slate-500">{sousTitre}</p>}
      </div>
      {children}
    </section>
  );
}

const STYLES_STATUT = {
  planifié: 'bg-teal-50 text-teal-800',
  honoré: 'bg-slate-100 text-slate-700',
  annulé: 'bg-red-50 text-red-700',
};

export function BadgeStatut({ statut }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${
        STYLES_STATUT[statut] ?? 'bg-slate-100 text-slate-700'
      }`}
    >
      {majusculeInitiale(statut)}
    </span>
  );
}

/** Tableau simple : colonnes = [{ titre, rendu: (ligne) => … }]. */
export function Tableau({ colonnes, lignes }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-slate-500">
          <tr>
            {colonnes.map((c) => (
              <th key={c.titre} className="px-4 py-3 font-medium">
                {c.titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne) => (
            <tr key={ligne.id} className="border-t border-slate-100">
              {colonnes.map((c) => (
                <td key={c.titre} className="px-4 py-3">
                  {c.rendu(ligne)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CartesLits({ lits }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <Carte libelle="Lits libres" valeur={lits.libres} detail={`sur ${lits.total} lits`} />
      <Carte libelle="Lits occupés" valeur={lits.occupes} />
      <Carte libelle="Lits hors service" valeur={lits.horsService} />
    </div>
  );
}
