import { useEffect, useState } from 'react';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { age, dateFr, depuis, heureFr, majusculeInitiale } from '../outils/format.js';
import { BadgeStatut, Bloc, Carte, CartesLits, Tableau, Vide } from '../composants/Elements.jsx';

// ---------------------------------------------------------------------
// Un composant par rôle
// ---------------------------------------------------------------------

function Medecin({ d }) {
  return (
    <Bloc titre="Mes rendez-vous du jour">
      {d.rendezVous.length === 0 ? (
        <Vide>Aucun rendez-vous prévu aujourd'hui.</Vide>
      ) : (
        <Tableau
          lignes={d.rendezVous}
          colonnes={[
            {
              titre: 'Heure',
              rendu: (r) => (
                <span className="whitespace-nowrap">
                  {heureFr(r.heure)} <span className="text-slate-400">· {r.duree} min</span>
                </span>
              ),
            },
            {
              titre: 'Patient',
              rendu: (r) => (
                <>
                  {r.prenomPatient} {r.nomPatient}{' '}
                  <span className="text-slate-400">· {age(r.dateNaissance)} ans</span>
                </>
              ),
            },
            { titre: 'Motif', rendu: (r) => r.motif },
            { titre: 'Statut', rendu: (r) => <BadgeStatut statut={r.statut} /> },
          ]}
        />
      )}
    </Bloc>
  );
}

function Infirmier({ d }) {
  if (!d.unite) {
    return <Vide>Vous n'êtes rattaché à aucune unité pour le moment.</Vide>;
  }
  return (
    <>
      <Bloc titre="Occupation de mon unité" sousTitre={d.unite}>
        {d.lits.total === 0 ? <Vide>Aucun lit n'est enregistré dans votre unité.</Vide> : <CartesLits lits={d.lits} />}
      </Bloc>
      <Bloc titre="Traitements">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Carte
            libelle="Prescriptions en cours"
            valeur={d.prescriptionsEnCours}
            detail="patients hospitalisés dans l'unité"
          />
        </div>
      </Bloc>
    </>
  );
}

function Secretaire({ d }) {
  return (
    <>
      <Bloc titre="Rendez-vous du jour" sousTitre="Tous médecins confondus">
        {d.rendezVous.length === 0 ? (
          <Vide>Aucun rendez-vous prévu aujourd'hui.</Vide>
        ) : (
          <Tableau
            lignes={d.rendezVous}
            colonnes={[
              { titre: 'Heure', rendu: (r) => <span className="whitespace-nowrap">{heureFr(r.heure)}</span> },
              { titre: 'Médecin', rendu: (r) => `Dr ${r.prenomMedecin} ${r.nomMedecin}` },
              { titre: 'Patient', rendu: (r) => `${r.prenomPatient} ${r.nomPatient}` },
              { titre: 'Motif', rendu: (r) => r.motif },
              { titre: 'Statut', rendu: (r) => <BadgeStatut statut={r.statut} /> },
            ]}
          />
        )}
      </Bloc>

      <Bloc titre="Patients en attente de lit" sousTitre="Hospitalisations sans lit affecté">
        {d.enAttenteDeLit.length === 0 ? (
          <Vide>Tous les patients hospitalisés ont un lit.</Vide>
        ) : (
          <Tableau
            lignes={d.enAttenteDeLit}
            colonnes={[
              {
                titre: 'Patient',
                rendu: (h) => (
                  <>
                    {h.prenomPatient} {h.nomPatient}{' '}
                    <span className="text-slate-400">· {age(h.dateNaissance)} ans</span>
                  </>
                ),
              },
              { titre: "Motif d'admission", rendu: (h) => h.motif },
              { titre: 'Admis le', rendu: (h) => <span className="whitespace-nowrap">{dateFr(h.dateEntree)}</span> },
              {
                titre: 'Attente',
                rendu: (h) => <span className="whitespace-nowrap">En attente de lit {depuis(h.dateEntree)}</span>,
              },
            ]}
          />
        )}
      </Bloc>
    </>
  );
}

function ResponsableUnite({ d }) {
  if (!d.unite) {
    return (
      <Bloc titre="Lits de mon unité">
        <Vide>Aucune unité ne vous est confiée pour le moment.</Vide>
      </Bloc>
    );
  }
  const etage = d.unite.etage === 0 ? 'rez-de-chaussée' : `étage ${d.unite.etage}`;
  return (
    <Bloc titre="Lits de mon unité" sousTitre={`${d.unite.libelle} · ${d.unite.batiment}, ${etage}`}>
      {d.lits.total === 0 ? <Vide>Aucun lit n'est enregistré dans votre unité.</Vide> : <CartesLits lits={d.lits} />}
    </Bloc>
  );
}

function Administrateur({ d }) {
  const c = d.compteurs;
  return (
    <Bloc titre="Vue d'ensemble de l'établissement">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Carte libelle="Membres du personnel" valeur={c.personnel} />
        <Carte libelle="Unités de soins" valeur={c.unites} />
        <Carte libelle="Lits" valeur={c.lits} />
        <Carte libelle="Patients" valeur={c.patients} />
      </div>
    </Bloc>
  );
}

function Patient({ d }) {
  return (
    <Bloc titre="Mes prochains rendez-vous">
      {d.rendezVous.length === 0 ? (
        <Vide>Vous n'avez aucun rendez-vous à venir.</Vide>
      ) : (
        <ul className="space-y-3">
          {d.rendezVous.map((r) => (
            <li
              key={r.id}
              className="flex items-start justify-between gap-6 rounded-lg border border-slate-200 bg-white p-5"
            >
              <div>
                <p className="font-medium">
                  {majusculeInitiale(dateFr(r.date, { avecJour: true }))} à {heureFr(r.heure)}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Dr {r.prenomMedecin} {r.nomMedecin}
                  {r.specialite && ` · ${r.specialite}`}
                </p>
                <p className="mt-1 text-sm text-slate-500">{r.motif}</p>
              </div>
              <BadgeStatut statut={r.statut} />
            </li>
          ))}
        </ul>
      )}
    </Bloc>
  );
}

const VUES = {
  médecin: Medecin,
  infirmier: Infirmier,
  'secrétaire médicale': Secretaire,
  "responsable d'unité": ResponsableUnite,
  administrateur: Administrateur,
  patient: Patient,
};

// ---------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------

export default function TableauDeBord() {
  const { utilisateur, sessionPerdue } = useSession();
  const { erreur: afficherErreur } = useMessages();
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let actif = true;
    api('/tableau-de-bord')
      .then((d) => actif && setDonnees(d))
      .catch((e) => {
        if (!actif) return;
        if (e.statut === 401) {
          afficherErreur('Votre session a expiré. Merci de vous reconnecter.');
          sessionPerdue();
        } else {
          setErreur(e.message);
        }
      });
    return () => {
      actif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Vue = VUES[utilisateur.role];
  const jour = donnees?.jour;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold">Bonjour, {utilisateur.nom}</h1>
        {jour && <p className="mt-1 text-sm text-slate-500">{majusculeInitiale(dateFr(jour, { avecJour: true }))}</p>}
      </div>

      {erreur && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {erreur}
        </div>
      )}

      {!donnees && !erreur && <p className="text-sm text-slate-500">Chargement…</p>}

      {donnees && Vue && (
        <div className="space-y-10">
          <Vue d={donnees} />
        </div>
      )}
    </div>
  );
}
