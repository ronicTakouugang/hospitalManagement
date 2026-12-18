import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bloc,
  Bouton,
  Cascade,
  Champ,
  Monogramme,
  Panneau,
  Pastille,
  PointLit,
  PucesFiltre,
  RepartitionLits,
  Rubrique,
  SousTitre,
  Tableau,
  TexteEtatLit,
  TitrePanneau,
  TuileLit,
  Vide,
  compterLits,
  etatLit,
  parChambre,
} from '../../composants/Ui.jsx';
import { age, emplacement, jourMois, jourMoisCourt, jours, joursDepuis } from '../../outils/format.js';
import { apparitionPanneau } from '../../outils/mouvement.js';

const MODES = [
  ['domicile', 'Retour à domicile'],
  ['transfert', 'Transfert'],
  ['autre établissement', 'Autre établissement'],
];

function e(sexe) {
  return sexe === 'F' ? 'e' : '';
}

const POINT_MOUVEMENT = { entree: 'bg-succes', admission: 'bg-info', sortie: 'bg-attente' };

function Mouvement({ m }) {
  const texte =
    m.type === 'entree' ? `· entrée en ${m.lit}` : m.type === 'admission' ? '· admission, sans lit' : `· sortie du lit ${m.lit}`;
  return (
    <span className="flex gap-3">
      <span className={`mt-2 size-point-sm shrink-0 rounded-pastille ${POINT_MOUVEMENT[m.type]}`} aria-hidden="true" />
      <span className="text-14 text-ink">
        {m.prenom} {m.nom} <span className="text-muted">{texte}</span>
      </span>
    </span>
  );
}

function TuilePlan({ l, onLiberer, onPlacer, onRemettre, cible }) {
  const etat = etatLit(l);
  return (
    <TuileLit etat={etat} cible={cible} className="px-4 py-3">
      <div className="flex items-center justify-between text-13">
        <span className="flex items-center gap-2 text-muted">
          <PointLit etat={etat} />
          Lit {l.lit}
        </span>
        <TexteEtatLit etat={etat} className="font-medium" />
      </div>
      {l.sejour ? (
        <>
          <div className="mt-2 flex items-center gap-3">
            <Monogramme prenom={l.prenom} nom={l.nom} taille="sm" />
            <span className="min-w-0">
              <span className="block truncate text-16 font-semibold text-ink">
                {l.prenom} {l.nom}
              </span>
              <span className="block text-13 text-muted">
                {joursDepuis(l.dateEntree) <= 0
                  ? `entré${e(l.sexe)} aujourd'hui`
                  : `entré${e(l.sexe)} le ${jourMoisCourt(l.dateEntree)} · ${jours(joursDepuis(l.dateEntree))}`}
              </span>
            </span>
          </div>
          <Bouton variante="contour" plein className="mt-3" onClick={onLiberer}>
            Libérer le lit
          </Bouton>
        </>
      ) : etat === 'hs' ? (
        <>
          <p className="mt-2 text-14 text-muted">Indisponible</p>
          <Bouton variante="contour" plein className="mt-3" onClick={onRemettre}>
            Remettre en service
          </Bouton>
        </>
      ) : (
        <>
          <p className="mt-2 text-14 text-muted">Prêt à accueillir</p>
          <Bouton plein className="mt-3" onClick={onPlacer}>
            Placer un patient
          </Bouton>
        </>
      )}
    </TuileLit>
  );
}

function FormulaireSortie({ lit, aujourdhui, onAnnuler, onConfirmer }) {
  const reduit = useReducedMotion();
  const [date, setDate] = useState(aujourdhui);
  const [mode, setMode] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const valide = date && mode && date >= lit.dateEntree && date <= aujourdhui;

  async function confirmer(ev) {
    ev.preventDefault();
    if (!valide) return;
    setEnvoi(true);
    await onConfirmer(date, mode);
    setEnvoi(false);
  }

  return (
    <Panneau as={motion.section} {...apparitionPanneau(reduit)} className="px-6 pb-6 pt-5">
      <TitrePanneau>Libérer le lit {lit.lit}</TitrePanneau>
      <SousTitre>
        {lit.prenom} {lit.nom} · entré{e(lit.sexe)} le {jourMois(lit.dateEntree)}
      </SousTitre>
      <form onSubmit={confirmer} className="mt-4 flex flex-wrap items-end gap-4">
        <Champ
          libelle="Date de sortie"
          requis
          type="date"
          value={date}
          min={lit.dateEntree}
          max={aujourdhui}
          onChange={(ev) => setDate(ev.target.value)}
          className="min-w-champ-min flex-1"
        />
        <Champ
          libelle="Mode de sortie"
          requis
          as="select"
          value={mode}
          onChange={(ev) => setMode(ev.target.value)}
          data-vide={mode ? undefined : 'true'}
          className="min-w-champ-min flex-1"
        >
          <option value="">À choisir</option>
          {MODES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Champ>
        <Bouton variante="contour" taille="lg" onClick={onAnnuler}>
          Annuler
        </Bouton>
        <Bouton type="submit" taille="lg" disabled={!valide || envoi}>
          {envoi ? 'Enregistrement…' : 'Confirmer la sortie'}
        </Bouton>
      </form>
      <p className="mt-3 text-14 text-muted">Les deux champs sont obligatoires : le bouton s'active une fois le mode choisi.</p>
    </Panneau>
  );
}

export default function ResponsableUnite({ d, agir, bientot }) {
  const [patientChoisi, setPatientChoisi] = useState(null);
  const [litChoisi, setLitChoisi] = useState(null);
  const [vue, setVue] = useState('Chambres');
  const [aLiberer, setALiberer] = useState(() => d.lits?.find((l) => l.sejour)?.lit ?? null);

  if (!d.unite) {
    return (
      <Panneau className="p-6">
        <Vide texte="Aucune unité ne vous est confiée pour le moment : l'administrateur vous la rattache depuis la fiche de l'unité." />
      </Panneau>
    );
  }

  const attente = d.enAttenteDeLit;
  const patient = attente.find((h) => h.sejour === patientChoisi) ?? attente[0];
  const disponibles = d.lits.filter((l) => !l.horsService && !l.sejour);
  const lit = disponibles.find((l) => l.lit === litChoisi) ?? disponibles[0];
  const compte = compterLits(d.lits);
  const litLiberer = d.lits.find((l) => l.lit === aLiberer && l.sejour);
  const chambres = parChambre(d.lits);

  function voisin(l) {
    const autre = d.lits.find((x) => x.chambre === l.chambre && x.lit !== l.lit && x.sejour);
    return autre ? `voisin de ${autre.prenom} ${autre.nom}` : 'chambre libre';
  }

  async function affecter() {
    if (!patient || !lit) return;
    const ok = await agir(`/hospitalisations/${encodeURIComponent(patient.sejour)}/lit`, { corps: { lit: lit.lit } });
    if (ok) {
      setPatientChoisi(null);
      setLitChoisi(null);
    }
  }

  const changerService = (l) =>
    agir(`/lits/${encodeURIComponent(l.lit)}`, { methode: 'PATCH', corps: { horsService: !l.horsService } });

  const colonnesLits = [
    { titre: 'Lit', rendu: (l) => <span className="font-medium text-ink">{l.lit}</span> },
    { titre: 'Chambre', rendu: (l) => l.chambre },
    { titre: 'Type', rendu: (l) => l.type.charAt(0).toUpperCase() + l.type.slice(1) },
    { titre: 'Patient', rendu: (l) => (l.sejour ? `${l.prenom} ${l.nom}` : '—') },
    {
      titre: 'État',
      rendu: (l) =>
        l.horsService ? (
          <Pastille ton="neutre">Hors service</Pastille>
        ) : l.sejour ? (
          <Pastille ton="accent">Occupé</Pastille>
        ) : (
          <Pastille ton="succes">Libre</Pastille>
        ),
    },
    {
      titre: 'Actions',
      cache: true,
      classe: 'text-right',
      rendu: (l) =>
        !l.sejour && (
          <Bouton variante="fantome" taille="sm" onClick={() => changerService(l)}>
            {l.horsService ? 'Remettre en service' : 'Mettre hors service'}
          </Bouton>
        ),
    },
  ];

  return (
    <div className="grille-tableau-bord grid items-start gap-5">
      {/* Colonne 1 : patients en attente, mouvements */}
      <Panneau className="px-3 pb-6 pt-5">
        <div className="px-2">
          <TitrePanneau>En attente de lit</TitrePanneau>
          <SousTitre>Admis, pas encore placés</SousTitre>
        </div>
        {attente.length === 0 && (
          <Vide className="px-2" texte="Aucun patient en attente : chaque patient admis a déjà son lit." />
        )}
        <Cascade
          as="div"
          className="mt-4 space-y-3"
          elements={attente}
          cle={(h) => h.sejour}
          rendu={(h) => {
            const actif = patient?.sejour === h.sejour;
            const n = joursDepuis(h.dateEntree);
            return (
              <button
                type="button"
                onClick={() => setPatientChoisi(h.sejour)}
                aria-current={actif ? 'true' : undefined}
                data-etat={actif ? 'actif' : 'attenue'}
                className="ui-interactif carte-cliquable block w-full px-4 py-3"
              >
                <span className="flex items-center gap-3">
                  <Monogramme prenom={h.prenom} nom={h.nom} />
                  <span>
                    <span className="block text-16 font-semibold text-ink">
                      {h.prenom} {h.nom}
                    </span>
                    <span className="block text-13 text-muted">
                      {age(h.dateNaissance)} ans · {h.dossier}
                    </span>
                  </span>
                </span>
                <span className="mt-2 block text-14 text-ink-soft">{h.motif}</span>
                <span className="mt-2 block">
                  {n <= 0 ? (
                    <Pastille ton="neutre">Admis{e(h.sexe)} aujourd'hui</Pastille>
                  ) : (
                    <Pastille ton="attente">Attend depuis {jours(n)}</Pastille>
                  )}
                </span>
              </button>
            );
          }}
        />
        <div className="mx-2 mt-6 border-t border-line pt-5">
          <Rubrique>Mouvements du jour</Rubrique>
          {d.mouvements.length === 0 ? (
            <p className="mt-2 text-14 text-muted">Aucun mouvement aujourd'hui.</p>
          ) : (
            <Cascade
              className="mt-3 space-y-2"
              elements={d.mouvements}
              cle={(m) => `${m.type}${m.prenom}${m.nom}`}
              rendu={(m) => <Mouvement m={m} />}
            />
          )}
        </div>
      </Panneau>

      {/* Colonne 2 : placement et synthèse de l'unité */}
      <div className="space-y-5">
        <Panneau className="px-6 pb-6 pt-5">
          <p className="text-14 font-semibold text-accent">Placer ce patient</p>
          {!patient ? (
            <p className="mt-3 text-14 text-muted">Aucun patient n'attend de lit.</p>
          ) : (
            <>
              <div className="mt-3 flex items-center gap-4">
                <Monogramme prenom={patient.prenom} nom={patient.nom} taille="lg" />
                <span>
                  <span className="block text-20 font-semibold text-ink">
                    {patient.prenom} {patient.nom}
                  </span>
                  <span className="block text-14 text-muted">
                    Admis{e(patient.sexe)} le {jourMois(patient.dateEntree)}
                  </span>
                </span>
              </div>
              <p className="mt-5 text-14 font-semibold text-ink">Lits disponibles</p>
              {disponibles.length === 0 ? (
                <Vide
                  texte="Aucun lit libre dans l'unité."
                  action={() => setVue('Liste des lits')}
                  libelleAction="Voir les lits hors service"
                />
              ) : (
                <div className="mt-3 space-y-3" role="radiogroup" aria-label="Lits disponibles">
                  {disponibles.map((l) => (
                    <label key={l.lit} className="choix">
                      <input type="radio" name="lit" checked={lit?.lit === l.lit} onChange={() => setLitChoisi(l.lit)} />
                      <span>
                        <span className="block text-16 font-semibold text-ink">Lit {l.lit}</span>
                        <span className="block text-13 text-muted">
                          Chambre {l.chambre} · {voisin(l)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              <Bouton taille="lg" plein className="mt-4" onClick={affecter} disabled={!lit}>
                Affecter le lit
              </Bouton>
              <p className="mt-3 text-13 text-muted">Un lit déjà occupé ou hors service n'est jamais proposé.</p>
            </>
          )}
        </Panneau>

        <Panneau className="px-6 pb-5 pt-5">
          <TitrePanneau>{d.unite.libelle}</TitrePanneau>
          <SousTitre>
            {emplacement(d.unite.batiment, d.unite.etage).replace(/^b/, 'B')} · {d.lits.length} lits
          </SousTitre>
          <RepartitionLits {...compte} />
          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-14">
            <span className="whitespace-nowrap text-muted">Durée moyenne de séjour</span>
            <span className="whitespace-nowrap font-semibold text-ink">
              {d.dureeMoyenne == null ? '—' : `${d.dureeMoyenne.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} jours`}
            </span>
          </div>
        </Panneau>
      </div>

      {/* Colonne 3 : plan de l'unité et sortie */}
      <div className="min-w-0 space-y-5">
        <Panneau className="p-6">
          <div className="flex items-center justify-between">
            <TitrePanneau>Plan de l'unité</TitrePanneau>
            <PucesFiltre
              valeurs={['Chambres', 'Liste des lits', 'Vue 3D']}
              valeur={vue}
              libelle="Affichage du plan"
              onChange={(v) => (v === 'Vue 3D' ? bientot('Vue 3D de l’unité') : setVue(v))}
            />
          </div>
          <SousTitre className="mt-1">Un lit libre se clique pour y placer un patient, un lit occupé pour le libérer.</SousTitre>

          {vue === 'Chambres' ? (
            <div className="mt-5 grid grid-cols-2 gap-4">
              {chambres.map((c, i) => {
                const occupes = c.lits.filter((l) => l.sejour).length;
                const pleine = i === chambres.length - 1 && chambres.length % 2 === 1;
                return (
                  <Bloc key={c.numero} className={`p-4 ${pleine ? 'col-span-2' : ''}`}>
                    <div className="flex items-baseline justify-between">
                      <p className="text-16 font-semibold text-ink">Chambre {c.numero}</p>
                      <span className="text-13 text-muted">
                        {occupes} / {c.lits.length}
                      </span>
                    </div>
                    <div className="mt-3 space-y-3">
                      {c.lits.map((l) => (
                        <TuilePlan
                          key={l.lit}
                          l={l}
                          cible={l.lit === aLiberer || (!l.sejour && l.lit === lit?.lit)}
                          onLiberer={() => setALiberer(l.lit)}
                          onPlacer={() => {
                            setLitChoisi(l.lit);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          onRemettre={() => changerService(l)}
                        />
                      ))}
                    </div>
                  </Bloc>
                );
              })}
            </div>
          ) : (
            <Tableau
              colonnes={colonnesLits}
              lignes={d.lits}
              cle={(l) => l.lit}
              vide={<Vide texte="Aucun lit n'est encore enregistré dans l'unité." />}
            />
          )}
        </Panneau>

        <AnimatePresence initial={false}>
          {litLiberer && (
            <FormulaireSortie
              key={litLiberer.sejour}
              lit={litLiberer}
              aujourdhui={d.aujourdhui}
              onAnnuler={() => setALiberer(null)}
              onConfirmer={async (date, mode) => {
                const ok = await agir(`/hospitalisations/${encodeURIComponent(litLiberer.sejour)}/sortie`, {
                  corps: { dateSortie: date, modeSortie: mode },
                });
                if (ok) setALiberer(null);
                return ok;
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
