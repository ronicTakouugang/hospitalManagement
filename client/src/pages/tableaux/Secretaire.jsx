import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { JOURS_FERIES, creneauxLibres, joursDeLaSemaine, lundiDe } from '../../../../commun/creneaux.js';
import { useMessages } from '../../contexte/Messages.jsx';
import GrilleTemporelle, { LegendeAgenda, refusCreneau } from '../../composants/GrilleTemporelle.jsx';
import {
  BoutonIcone,
  Bouton,
  Coordonnee,
  EnTeteFiche,
  Identite,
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
import {
  age,
  decalerJour,
  depuis,
  heureDepuisMinutes,
  jourComplet,
  jourMois,
  majusculeInitiale,
  maintenantMinutes,
  minutes,
} from '../../outils/format.js';

/** Créneaux de 30 minutes libres pour un médecin un jour donné. */
function libresDuMedecin(rendezVous, matricule, jour, aujourdhui) {
  return creneauxLibres({
    date: jour,
    rendezVous: rendezVous.filter((r) => r.matricule === matricule && r.date === jour),
    aujourdhui,
    maintenant: maintenantMinutes(),
  });
}

const nomJour = (j) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long' }).format(new Date(`${j}T12:00`));

/**
 * Agenda du tableau de bord : la même grille que la page Agenda
 * (GrilleTemporelle), médecins en colonnes (jour) ou jours d'un médecin
 * (semaine). Un bloc s'ouvre dans la page Agenda ; un espace vide lance
 * la planification préremplie.
 */
function Agenda({ d, vue, setVue, medecin, changerJour }) {
  const naviguer = useNavigate();
  const { info } = useMessages();
  const maintenant = maintenantMinutes();
  const lundi = lundiDe(d.jour);
  const colonnes =
    vue === 'Jour'
      ? d.medecins.map((m) => ({
          cle: m.matricule,
          date: d.jour,
          matricule: m.matricule,
          ferie: JOURS_FERIES[d.jour] ?? null,
          libelleEntete: `Dr ${m.prenom} ${m.nom}`,
          entete: (
            <span className="flex max-w-full items-center gap-2 text-14 font-medium text-ink">
              <Monogramme prenom={m.prenom} nom={m.nom} taille="xs" />
              <span className="truncate">Dr {m.nom}</span>
            </span>
          ),
          rendezVous: d.rendezVous.filter((r) => r.matricule === m.matricule && r.date === d.jour),
        }))
      : joursDeLaSemaine(lundi).map((j) => ({
          cle: j,
          date: j,
          matricule: medecin?.matricule,
          ferie: JOURS_FERIES[j] ?? null,
          libelleEntete: `${jourComplet(j)}${JOURS_FERIES[j] ? ', jour férié' : ''}`,
          entete: (
            <span className={`text-14 font-medium ${JOURS_FERIES[j] ? 'text-muted' : j === d.aujourdhui ? 'text-accent' : 'text-ink'}`}>
              {majusculeInitiale(nomJour(j))} {Number(j.slice(8))}
            </span>
          ),
          rendezVous: d.rendezVous.filter((r) => r.matricule === medecin?.matricule && r.date === j),
        }));
  const pas = vue === 'Jour' ? 1 : 7;

  function ouvrir(r) {
    const p = new URLSearchParams({ date: r.date, medecin: r.matricule, rdv: r.id });
    if (vue === 'Jour') p.set('vue', 'jour');
    naviguer(`/agenda?${p}`);
  }

  function planifierA(c, minute) {
    const refus = refusCreneau(c, minute, d.aujourdhui, maintenant);
    if (refus) info(refus);
    else naviguer('/rendez-vous/nouveau', { state: { depart: { matricule: c.matricule, date: c.date, heure: minute } } });
  }

  return (
    <Panneau className="px-6 pb-5 pt-5">
      <div className="flex items-center gap-3">
        <TitrePanneau>{vue === 'Jour' ? majusculeInitiale(jourComplet(d.jour)) : `Semaine du ${jourMois(lundi)}`}</TitrePanneau>
        <PucesFiltre valeurs={['Jour', 'Semaine']} valeur={vue} onChange={setVue} libelle="Affichage de l'agenda" className="ml-2 flex-1" />
        <div className="flex gap-2">
          <BoutonIcone icone="gauche" variante="contour" grand libelle="Précédent" onClick={() => changerJour(decalerJour(d.jour, -pas))} />
          <BoutonIcone icone="droite" variante="contour" grand libelle="Suivant" onClick={() => changerJour(decalerJour(d.jour, pas))} />
        </div>
      </div>
      {vue === 'Semaine' && medecin && (
        <SousTitre className="mt-1">
          Dr {medecin.prenom} {medecin.nom} · {medecin.specialite}
        </SousTitre>
      )}

      <div className="mt-4">
        <GrilleTemporelle
          colonnes={colonnes}
          libelle={vue === 'Jour' ? `Agenda des médecins, ${jourComplet(d.jour)}` : `Agenda de Dr ${medecin?.prenom} ${medecin?.nom}, semaine du ${jourMois(lundi)}`}
          aujourdhui={d.aujourdhui}
          maintenant={maintenant}
          onChoisir={ouvrir}
          onVide={planifierA}
        />
      </div>
      <LegendeAgenda aide="Un rendez-vous s'ouvre dans l'agenda ; un espace vide se clique pour planifier." />
    </Panneau>
  );
}

const COLONNES_ATTENTE = [
  {
    titre: 'Patient',
    rendu: (h) => (
      <span className="flex items-center gap-3 font-medium text-ink">
        <Monogramme prenom={h.prenom} nom={h.nom} taille="sm" />
        {h.prenom} {h.nom}
        <span className="font-normal text-muted">· {age(h.dateNaissance)} ans</span>
      </span>
    ),
  },
  { titre: "Motif d'admission", rendu: (h) => h.motif },
  { titre: 'Admis le', rendu: (h) => jourMois(h.dateEntree) },
  { titre: 'Attente', rendu: (h) => depuis(h.dateEntree) },
];

export default function Secretaire({ d, bientot, changerJour }) {
  const [texte, setTexte] = useState('');
  const [selection, setSelection] = useState(d.medecins.find((m) => m.matricule === 'P001')?.matricule ?? d.medecins[0]?.matricule);
  const [vue, setVue] = useState('Jour');
  const naviguer = useNavigate();

  const liste = d.medecins.filter((m) => `${m.prenom} ${m.nom}`.toLowerCase().includes(texte.trim().toLowerCase()));
  const m = d.medecins.find((x) => x.matricule === selection) ?? d.medecins[0];
  const libres = m ? libresDuMedecin(d.rendezVous, m.matricule, d.jour, d.aujourdhui) : [];
  const estAujourdhui = d.jour === d.aujourdhui;

  return (
    <div className="grille-tableau-bord grid items-start gap-5">
      <Panneau className="pb-3">
        <div className="flex items-center px-4 pt-5">
          <TitrePanneau className="flex-1">Médecins</TitrePanneau>
          <BoutonIcone icone="plus" variante="primaire" grand libelle="Nouveau médecin" onClick={() => bientot('Nouveau médecin')} />
        </div>
        <div className="mt-4 px-4">
          <Recherche valeur={texte} onChange={setTexte} />
        </div>
        <div className="mt-1">
          {liste.length === 0 ? (
            <Vide
              className="px-4"
              texte={`Aucun médecin ne s'appelle « ${texte.trim()} ».`}
              action={() => setTexte('')}
              libelleAction="Effacer la recherche"
            />
          ) : (
            <ListeAlphabetique
              elements={liste}
              cle={(x) => x.matricule}
              nomDe={(x) => x.nom}
              selection={m?.matricule}
              onSelection={setSelection}
              rendu={(x) => (
                <>
                  <Monogramme prenom={x.prenom} nom={x.nom} />
                  <Identite titre={`Dr ${x.prenom} ${x.nom}`} sousTitre={x.specialite ?? '—'} />
                </>
              )}
            />
          )}
        </div>
      </Panneau>

      <div className="space-y-5">
        {m && (
          <Panneau className="relative px-6 pb-5 pt-6">
            <BoutonIcone
              icone="crayon"
              libelle="Modifier la fiche médecin"
              onClick={() => bientot('Modifier la fiche médecin')}
              className="absolute right-4 top-4"
            />
            <EnTeteFiche
              prenom={m.prenom}
              nom={m.nom}
              titre={`Dr ${m.prenom} ${m.nom}`}
              detail={`${m.specialite ? `${m.specialite} · ` : ''}matricule ${m.matricule}`}
            />
            <div className="mt-5 space-y-4">
              {m.telephone && (
                <Coordonnee
                  libelle="Ligne interne"
                  valeur={m.telephone}
                  action={<BoutonIcone icone="telephone" variante="primaire" grand href={`tel:${m.telephone.replace(/\s/g, '')}`} libelle="Appeler" />}
                />
              )}
              <Coordonnee
                libelle="Adresse professionnelle"
                valeur={m.email}
                action={<BoutonIcone icone="mail" variante="primaire" grand href={`mailto:${m.email}`} libelle="Écrire un e-mail" />}
              />
              <Coordonnee
                libelle="Unité"
                valeur={m.unite ? `${m.unite} · ${m.batiment.replace(/^Bâtiment/, 'bât.')}` : '—'}
                action={<BoutonIcone icone="droite" variante="contour" grand libelle="Voir l'agenda de la semaine" onClick={() => setVue('Semaine')} />}
              />
            </div>
          </Panneau>
        )}

        <Panneau className="px-6 pb-6 pt-5">
          <TitrePanneau>Créneaux libres</TitrePanneau>
          <SousTitre>{estAujourdhui ? "Aujourd'hui" : majusculeInitiale(jourComplet(d.jour))} · 30 minutes chacun</SousTitre>
          {libres.length === 0 ? (
            <Vide
              texte="Plus aucun créneau libre ce jour-là."
              action={() => changerJour(decalerJour(d.jour, 1))}
              libelleAction="Voir le jour suivant"
            />
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {libres.slice(0, 6).map((c) => (
                <Bouton key={c} variante="contour" rond onClick={() => naviguer('/rendez-vous/nouveau', { state: { depart: { matricule: m.matricule, date: d.jour, heure: c } } })}>
                  {heureDepuisMinutes(c)}
                </Bouton>
              ))}
            </div>
          )}
          <p className="mt-4 text-13 text-muted">
            {libres.length > 6 ? `Et ${libres.length - 6} autres. ` : ''}Les créneaux déjà pris n'apparaissent pas.
          </p>
        </Panneau>
      </div>

      <div className="min-w-0 space-y-5">
        <Agenda d={d} vue={vue} setVue={setVue} medecin={m} changerJour={changerJour} />

        <Panneau className="px-6 pb-3 pt-5">
          <div className="flex items-center gap-3">
            <TitrePanneau>Patients en attente de lit</TitrePanneau>
            <Pastille ton="attente">
              {d.enAttenteDeLit.length} patient{d.enAttenteDeLit.length > 1 ? 's' : ''}
            </Pastille>
            <Bouton rond className="ml-auto" onClick={() => bientot('Enregistrer une admission')}>
              Enregistrer une admission
            </Bouton>
          </div>
          <Tableau
            colonnes={COLONNES_ATTENTE}
            lignes={d.enAttenteDeLit}
            cle={(h) => h.sejour}
            vide={<Vide className="py-6" texte="Tous les patients hospitalisés ont un lit." />}
          />
        </Panneau>
      </div>
    </div>
  );
}
