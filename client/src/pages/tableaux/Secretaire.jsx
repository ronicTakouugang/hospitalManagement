import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { creneauxLibres } from '../../../../commun/creneaux.js';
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

// Statuts de l'agenda : fond teinté plein et point de couleur, sans barre latérale.
const STYLE_STATUT = {
  planifié: { fond: 'bg-info-fond', point: 'bg-info', libelle: 'Planifié' },
  honoré: { fond: 'bg-succes-fond', point: 'bg-succes', libelle: 'Honoré' },
  encours: { fond: 'bg-accent-tint-strong', point: 'bg-accent', libelle: 'En cours' },
  annulé: { fond: 'bg-surface border border-dashed border-line-strong', point: 'bg-data-hs', libelle: 'Annulé' },
};

function etat(r, aujourdhui) {
  if (r.statut === 'planifié' && r.date === aujourdhui) {
    const now = maintenantMinutes();
    const debut = minutes(r.heure);
    if (debut <= now && now < debut + r.duree) return 'encours';
  }
  return r.statut;
}

// L'agenda s'affiche de 8 h à 18 h ; les créneaux proposés (9 h à 17 h) sont
// calculés par la même fonction que la prise de rendez-vous et le serveur.
const JOUR_DEBUT = 8 * 60;

/** Créneaux de 30 minutes libres pour un médecin un jour donné. */
function libresDuMedecin(rendezVous, matricule, jour, aujourdhui) {
  return creneauxLibres({
    date: jour,
    rendezVous: rendezVous.filter((r) => r.matricule === matricule && r.date === jour),
    aujourdhui,
    maintenant: maintenantMinutes(),
  });
}

function ColonneAgenda({ rendezVous, aujourdhui, debut }) {
  return (
    <div className="relative h-full rounded-carte border border-line bg-sunken">
      {rendezVous.map((r) => {
        const e = etat(r, aujourdhui);
        const s = STYLE_STATUT[e];
        const annule = e === 'annulé';
        return (
          <div
            key={r.id}
            title={`${r.prenom} ${r.nom} · ${r.motif}`}
            className={`pos-heure-agenda haut-duree-agenda absolute inset-x-1 mt-1 overflow-hidden rounded-champ px-2 py-1 ${s.fond}`}
            style={{ '--h': (minutes(r.heure) - debut) / 60, '--d': r.duree / 60 }}
          >
            <p className={`flex items-center gap-1 truncate text-13 ${annule ? 'text-muted line-through' : 'font-semibold text-ink'}`}>
              <span className={`size-point-sm shrink-0 rounded-pastille ${s.point}`} aria-hidden="true" />
              <span className="truncate">
                {r.prenom} {r.nom}
              </span>
            </p>
            <p className="truncate text-12 text-ink-soft">
              {r.duree > 30 ? `${heureDepuisMinutes(minutes(r.heure))} – ${heureDepuisMinutes(minutes(r.heure) + r.duree)}` : heureDepuisMinutes(minutes(r.heure))}
              {annule && ' · annulé'}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Agenda({ d, vue, setVue, medecin, changerJour }) {
  const lundi = decalerJour(d.jour, -((new Date(`${d.jour}T12:00`).getDay() + 6) % 7));
  const colonnes =
    vue === 'Jour'
      ? d.medecins.map((m) => ({
          cle: m.matricule,
          entete: (
            <>
              <Monogramme prenom={m.prenom} nom={m.nom} taille="xs" />
              Dr {m.nom}
            </>
          ),
          rdv: d.rendezVous.filter((r) => r.matricule === m.matricule && r.date === d.jour),
        }))
      : [0, 1, 2, 3, 4].map((i) => {
          const j = decalerJour(lundi, i);
          return {
            cle: j,
            entete: (
              <span className={j === d.jour ? 'font-semibold text-accent' : ''}>
                {majusculeInitiale(jourComplet(j).replace(/ \d+ .*/, ''))} {jourMois(j).split(' ')[0]}
              </span>
            ),
            rdv: d.rendezVous.filter((r) => r.matricule === medecin?.matricule && r.date === j),
          };
        });

  const tous = colonnes.flatMap((c) => c.rdv);
  const derniere = tous.length ? Math.max(...tous.map((r) => minutes(r.heure) + r.duree)) : 14 * 60;
  const finHeure = Math.max(14, Math.ceil(derniere / 60));
  const heures = [];
  for (let h = 8; h <= finHeure; h += 1) heures.push(h);
  const pas = vue === 'Jour' ? 1 : 7;
  const n = finHeure - 8;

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

      <div className="grille-agenda mt-4 grid gap-x-3" style={{ '--n': colonnes.length }}>
        <span />
        {colonnes.map((c) => (
          <p key={c.cle} className="flex items-center gap-2 truncate pb-2 text-14 font-medium text-ink">
            {c.entete}
          </p>
        ))}
        <div className="haut-heures-agenda relative" style={{ '--n': n }}>
          {heures.map((h) => (
            <span key={h} className="pos-heure-agenda absolute left-0 mt-1 -translate-y-1/2 text-13 text-muted" style={{ '--h': h - 8 }}>
              {h}:00
            </span>
          ))}
        </div>
        {colonnes.map((c) => (
          <div key={c.cle} className="haut-heures-agenda relative" style={{ '--n': n }}>
            <div className="absolute inset-0">
              <ColonneAgenda rendezVous={c.rdv} aujourdhui={d.aujourdhui} debut={JOUR_DEBUT} />
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                {heures.slice(1).map((h) => (
                  <span key={h} className="pos-heure-agenda absolute inset-x-0 mt-1 h-px bg-line" style={{ '--h': h - 8 }} />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-13 text-ink-soft">
        {['planifié', 'honoré', 'encours', 'annulé'].map((k) => (
          <span key={k} className="flex items-center gap-2">
            <span className={`size-point rounded-pastille ${STYLE_STATUT[k].point}`} aria-hidden="true" />
            {STYLE_STATUT[k].libelle}
          </span>
        ))}
        <span className="text-muted">Survolez un rendez-vous pour voir son motif.</span>
      </div>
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
