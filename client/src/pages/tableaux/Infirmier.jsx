import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bloc,
  Bouton,
  Cascade,
  EnTeteFiche,
  Identite,
  LegendeLits,
  LigneInfo,
  LigneSelectionnable,
  Monogramme,
  Panneau,
  Pastille,
  PointLit,
  PucesFiltre,
  Recherche,
  RepartitionLits,
  Rubrique,
  SousTitre,
  Tableau,
  TitrePanneau,
  TuileLit,
  Vide,
  compterLits,
  etatLit,
  parChambre,
} from '../../composants/Ui.jsx';
import { age, emplacement, jourMois, jours, joursDepuis } from '../../outils/format.js';

/** « Lit 201-A · 4e jour » ou « entrée aujourd'hui ». */
export function jourDeSejour(l) {
  const n = joursDepuis(l.dateEntree);
  if (n <= 0) return `entré${l.sexe === 'F' ? 'e' : ''} aujourd'hui`;
  return n === 1 ? '1er jour' : `${n}e jour`;
}

export function dureeSejour(dateEntree) {
  const n = joursDepuis(dateEntree);
  return n <= 0 ? "Moins d'un jour" : jours(n);
}

function TuileChambre({ l, onClick, active }) {
  const etat = etatLit(l);
  return (
    <TuileLit
      as={l.sejour ? 'button' : 'div'}
      etat={etat}
      cible={active}
      onClick={l.sejour ? onClick : undefined}
      aria-current={active ? 'true' : undefined}
      className="py-3 pl-4 pr-3"
    >
      <p className="flex items-center gap-2 text-13 text-muted">
        <PointLit etat={etat} />
        Lit {l.lit}
      </p>
      {l.sejour ? (
        <>
          <p className="mt-1 flex items-center gap-2 text-16 font-semibold text-ink">
            <Monogramme prenom={l.prenom} nom={l.nom} taille="xs" />
            <span className="truncate">
              {l.prenom} {l.nom}
            </span>
          </p>
          <p className="mt-1 text-13 text-muted">
            {joursDepuis(l.dateEntree) <= 0 ? `entré${l.sexe === 'F' ? 'e' : ''} aujourd'hui` : `depuis ${jours(joursDepuis(l.dateEntree))}`}
          </p>
        </>
      ) : etat === 'hs' ? (
        <>
          <p className="mt-1 text-16 font-semibold text-ink-soft">Hors service</p>
          <p className="text-13 text-muted">indisponible</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-16 font-semibold text-succes">Libre</p>
          <p className="text-13 text-muted">prêt à accueillir</p>
        </>
      )}
    </TuileLit>
  );
}

const MOMENTS = ['Ce matin', 'Cet après-midi', 'Ce soir'];
const MOTS = { 'Ce matin': /matin/i, 'Cet après-midi': /midi/i, 'Ce soir': /soir/i };

/** Une posologie sans moment précis (« toutes les 6 h ») vaut pour chaque moment. */
function concerne(posologie, moment) {
  const precise = /matin|midi|soir/i.test(posologie);
  return !precise || MOTS[moment].test(posologie);
}

function momentActuel() {
  const h = new Date().getHours();
  return h < 12 ? 'Ce matin' : h < 18 ? 'Cet après-midi' : 'Ce soir';
}

const COLONNES_TRAITEMENTS = [
  {
    titre: 'Patient',
    rendu: (t) => (
      <span className="flex items-center gap-3 font-medium text-ink">
        <Monogramme prenom={t.prenom} nom={t.nom} taille="sm" />
        {t.prenom} {t.nom}
      </span>
    ),
  },
  { titre: 'Médicament', rendu: (t) => `${t.denomination} ${t.dosage}` },
  { titre: 'Posologie', rendu: (t) => <span className="text-ink-soft">{t.posologie}</span> },
  { titre: 'Lit', rendu: (t) => t.lit },
  {
    titre: 'Fin du traitement',
    rendu: (t) =>
      t.joursRestants <= 1 ? <Pastille ton="attente">Dernier jour</Pastille> : <Pastille ton="accent">Encore {jours(t.joursRestants)}</Pastille>,
  },
];

export default function Infirmier({ d }) {
  const naviguer = useNavigate();
  const [texte, setTexte] = useState('');
  const [moment, setMoment] = useState(momentActuel);
  const presents = (d.lits ?? []).filter((l) => l.sejour);
  const [selection, setSelection] = useState(presents[0]?.sejour);

  if (!d.unite) {
    return (
      <Panneau className="p-6">
        <Vide texte="Vous n'êtes rattaché à aucune unité pour le moment : demandez votre affectation à l'administrateur." />
      </Panneau>
    );
  }

  const filtres = presents.filter((l) => `${l.prenom} ${l.nom} ${l.lit}`.toLowerCase().includes(texte.trim().toLowerCase()));
  const p = presents.find((l) => l.sejour === selection) ?? presents[0];
  const compte = compterLits(d.lits);
  const traitements = d.traitements.filter((t) => concerne(t.posologie, moment));

  return (
    <div className="grille-tableau-bord grid items-start gap-5">
      {/* Colonne 1 : mon unité */}
      <Panneau className="pb-6 pt-5">
        <div className="px-4">
          <TitrePanneau>Mon unité</TitrePanneau>
          <SousTitre>
            {d.unite.libelle} · {emplacement(d.unite.batiment, d.unite.etage)}
          </SousTitre>
          <Recherche valeur={texte} onChange={setTexte} className="mt-4" />
          <Rubrique className="mt-4">Patients présents · {presents.length}</Rubrique>
        </div>
        <div className="mt-1 px-2">
          {filtres.length === 0 && (
            <Vide
              className="px-2"
              texte={presents.length ? `Aucun patient présent ne correspond à « ${texte.trim()} ».` : "Aucun patient n'est hospitalisé dans l'unité."}
              action={texte ? () => setTexte('') : undefined}
              libelleAction="Effacer la recherche"
            />
          )}
          <Cascade
            elements={filtres}
            cle={(l) => l.sejour}
            rendu={(l) => (
              <LigneSelectionnable active={p?.sejour === l.sejour} onClick={() => setSelection(l.sejour)}>
                <Monogramme prenom={l.prenom} nom={l.nom} />
                <Identite titre={`${l.prenom} ${l.nom}`} sousTitre={`Lit ${l.lit} · ${jourDeSejour(l)}`} />
              </LigneSelectionnable>
            )}
          />
        </div>
        <div className="mt-6 px-4">
          <Rubrique>Sorties du jour</Rubrique>
          {d.sorties.length === 0 ? (
            <p className="mt-2 text-14 text-muted">Aucune sortie enregistrée aujourd'hui.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-14">
              {d.sorties.map((s) => (
                <li key={`${s.prenom}${s.nom}`}>
                  {s.prenom} {s.nom} <span className="text-muted">· lit {s.lit} · {s.mode}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panneau>

      {/* Colonne 2 : fiche du séjour et occupation */}
      <div className="space-y-5">
        <Panneau className="px-6 pb-6 pt-6">
          {p ? (
            <>
              <EnTeteFiche prenom={p.prenom} nom={p.nom} detail={`${age(p.dateNaissance)} ans · dossier ${p.dossier}`}>
                <Pastille ton="info" className="mt-3">
                  Lit {p.lit}
                </Pastille>
              </EnTeteFiche>
              <div className="mt-4">
                <LigneInfo libelle={p.sexe === 'F' ? 'Entrée le' : 'Entré le'}>{jourMois(p.dateEntree)}</LigneInfo>
                <LigneInfo libelle="Durée du séjour">{dureeSejour(p.dateEntree)}</LigneInfo>
                <LigneInfo libelle="Motif">{p.motif}</LigneInfo>
                <LigneInfo libelle="Médecin">{p.medecin ?? '—'}</LigneInfo>
              </div>
              <Bouton variante="secondaire" taille="lg" plein className="mt-4" onClick={() => naviguer(`/patients/${encodeURIComponent(p.dossier)}`)}>
                Ouvrir le dossier
              </Bouton>
            </>
          ) : (
            <Vide texte="Aucun patient n'est hospitalisé dans l'unité : la fiche s'affichera à la prochaine admission." />
          )}
        </Panneau>
        <Panneau className="px-6 pb-6 pt-5">
          <TitrePanneau>Occupation</TitrePanneau>
          <SousTitre>{d.lits.length} lits dans l'unité</SousTitre>
          <RepartitionLits {...compte} />
        </Panneau>
      </div>

      {/* Colonne 3 : chambres et traitements */}
      <div className="min-w-0 space-y-5">
        <Panneau className="p-6">
          <div className="flex items-center justify-between">
            <TitrePanneau>Chambres</TitrePanneau>
            <LegendeLits />
          </div>
          <div className="mt-5 grid grid-cols-3 gap-4">
            {parChambre(d.lits).map((c) => (
              <Bloc key={c.numero} className="p-3">
                <p className="text-16 font-semibold text-ink">Chambre {c.numero}</p>
                <div className="mt-3 space-y-3">
                  {c.lits.map((l) => (
                    <TuileChambre
                      key={l.lit}
                      l={l}
                      active={Boolean(p?.sejour && p.sejour === l.sejour)}
                      onClick={() => setSelection(l.sejour)}
                    />
                  ))}
                </div>
              </Bloc>
            ))}
          </div>
        </Panneau>

        <Panneau className="px-6 pb-4 pt-5">
          <div className="flex items-center gap-5">
            <TitrePanneau>Traitements à administrer</TitrePanneau>
            <PucesFiltre valeurs={MOMENTS} valeur={moment} onChange={setMoment} libelle="Moment de la journée" />
          </div>
          <Tableau
            colonnes={COLONNES_TRAITEMENTS}
            lignes={traitements}
            cle={(t) => `${t.prescription}-${t.medicament}`}
            vide={
              <Vide
                className="py-6"
                texte={`Aucun traitement en cours pour ${moment.toLowerCase()}.`}
                action={() => setMoment(MOMENTS[(MOMENTS.indexOf(moment) + 1) % MOMENTS.length])}
                libelleAction={`Voir ${MOMENTS[(MOMENTS.indexOf(moment) + 1) % MOMENTS.length].toLowerCase()}`}
              />
            }
          />
        </Panneau>
      </div>
    </div>
  );
}
