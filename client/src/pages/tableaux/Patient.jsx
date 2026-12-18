import { useState } from 'react';
import { Bouton, Cascade, EnTeteFiche, Icone, LigneInfo, Panneau, Pastille, SousTitre, TitrePanneau, Vide, initiales } from '../../composants/Ui.jsx';
import {
  age,
  dateFr,
  decalerJour,
  ecartJours,
  emplacement,
  heureFr,
  jourComplet,
  jours,
  majusculeInitiale,
  maintenantMinutes,
  minutes,
} from '../../outils/format.js';

function quand(r, aujourdhui) {
  if (r.date === aujourdhui) return `Aujourd'hui à ${heureFr(r.heure)}`;
  if (r.date === decalerJour(aujourdhui, 1)) return `Demain à ${heureFr(r.heure)}`;
  return `${majusculeInitiale(jourComplet(r.date))} à ${heureFr(r.heure)}`;
}

function minuscule(t) {
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
}

/** « 3 au 5 octobre 2026 » */
function periode(debut, fin) {
  const [a1, m1, j1] = debut.split('-');
  const [a2, m2] = fin.split('-');
  if (a1 === a2 && m1 === m2) return `${Number(j1)} au ${dateFr(fin)}`;
  return `${dateFr(debut)} au ${dateFr(fin)}`;
}

const SORTIES = {
  domicile: 'sortie à domicile',
  transfert: 'transfert',
  'autre établissement': 'sortie vers un autre établissement',
};

/** Annulation en deux temps : « Annuler », puis confirmation explicite. */
function BoutonAnnuler({ onConfirmer, sombre = false }) {
  const [confirmer, setConfirmer] = useState(false);
  if (!confirmer) {
    return sombre ? (
      <Bouton variante="sombre" taille="lg" onClick={() => setConfirmer(true)}>
        Annuler
      </Bouton>
    ) : (
      <Bouton variante="fantome" onClick={() => setConfirmer(true)}>
        Annuler
      </Bouton>
    );
  }
  return (
    <span className="flex items-center gap-2">
      <Bouton variante={sombre ? 'sur-sombre' : 'danger-doux'} taille="sm" onClick={onConfirmer}>
        Confirmer l'annulation
      </Bouton>
      <Bouton variante={sombre ? 'sombre' : 'secondaire'} taille="sm" onClick={() => setConfirmer(false)}>
        Garder
      </Bouton>
    </span>
  );
}

export default function Patient({ d, agir, bientot }) {
  const p = d.profil;
  // Un rendez-vous du jour dont l'heure est passée n'est plus « à venir ».
  const maintenant = maintenantMinutes();
  const aVenir = d.rendezVous.filter((r) => r.date > d.aujourdhui || minutes(r.heure) >= maintenant);
  const [prochain, ...suivants] = aVenir;
  const annuler = (r) => agir(`/rendez-vous/${encodeURIComponent(r.id)}/annulation`);

  // Ordonnances : regroupe les lignes par prescription.
  const ordonnances = [];
  for (const l of d.lignes) {
    const o = ordonnances.find((x) => x.prescription === l.prescription);
    if (o) o.lignes.push(l);
    else ordonnances.push({ prescription: l.prescription, date: l.date, medecin: l.medecin, lignes: [l] });
  }
  const enCours = ordonnances
    .map((o) => ({ ...o, lignes: o.lignes.filter((l) => l.joursRestants > 0 && l.date <= d.jour) }))
    .filter((o) => o.lignes.length > 0);

  const parcours = [
    ...d.consultations.map((c) => ({
      cle: `c${c.date}${c.medecin}`,
      date: c.date,
      couleur: 'bg-succes',
      quand: dateFr(c.date),
      titre: `Consultation · Dr ${c.medecin}`,
      detail: `${c.motif} · rendez-vous honoré`,
    })),
    ...ordonnances.map((o) => ({
      cle: `o${o.prescription}`,
      date: o.date,
      couleur: 'bg-accent',
      quand: dateFr(o.date),
      titre: `Ordonnance · ${o.lignes.length} médicament${o.lignes.length > 1 ? 's' : ''}`,
      detail: o.lignes.map((l) => `${l.denomination} ${l.dosage}`).join(' · '),
      lien: true,
    })),
    ...d.sejours.map((s) => ({
      cle: `h${s.dateEntree}`,
      date: s.dateEntree,
      couleur: 'bg-info',
      quand: s.dateSortie ? periode(s.dateEntree, s.dateSortie) : `Depuis le ${dateFr(s.dateEntree)}`,
      titre: `Hospitalisation${s.unite ? ` · ${s.unite}` : ''}`,
      detail: s.dateSortie
        ? `${jours(Math.max(1, ecartJours(s.dateEntree, s.dateSortie)))} · ${SORTIES[s.modeSortie] ?? s.modeSortie}`
        : `${s.motif} · séjour en cours`,
    })),
  ]
    .filter((x) => x.date <= d.jour)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.cle < b.cle ? -1 : 1));

  const telephoneAide = prochain?.telephoneUnite;

  return (
    <div className="grille-patient grid items-start gap-5 pl-4">
      <div className="min-w-0 pt-2">
        <h1 className="text-28 font-semibold text-ink">Bonjour {p.prenom}</h1>
        <SousTitre>{majusculeInitiale(dateFr(d.jour, { avecJour: true }))}</SousTitre>

        {/* Prochain rendez-vous */}
        {prochain ? (
          <section className="mt-5 rounded-panneau bg-inverse px-8 pb-8 pt-6 text-on-inverse">
            <p className="text-14 font-semibold text-on-inverse-accent">Votre prochain rendez-vous</p>
            <p className="mt-2 text-40 font-bold">{quand(prochain, d.aujourdhui)}</p>
            <div className="mt-3 flex items-end gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <span className="flex size-avatar-md items-center justify-center rounded-pastille bg-inverse-raised text-14 font-semibold" aria-hidden="true">
                    {initiales(prochain.prenomMedecin, prochain.nomMedecin)}
                  </span>
                  <span>
                    <span className="block text-16 font-semibold">
                      Dr {prochain.prenomMedecin} {prochain.nomMedecin}
                    </span>
                    <span className="block text-14 text-on-inverse-muted">
                      {[prochain.specialite, prochain.batiment && emplacement(prochain.batiment, prochain.etage)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </div>
                <p className="mt-4 text-14 text-on-inverse-muted">
                  Motif : {minuscule(prochain.motif)} · durée {prochain.duree} minutes
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Bouton taille="lg" onClick={() => bientot('Détail du rendez-vous')}>
                  Voir le détail
                </Bouton>
                <BoutonAnnuler sombre onConfirmer={() => annuler(prochain)} />
              </div>
            </div>
          </section>
        ) : (
          <Panneau className="mt-5 px-8 py-6">
            <Vide
              texte="Vous n'avez aucun rendez-vous à venir."
              action={() => bientot('Prendre un rendez-vous')}
              libelleAction="Prendre un rendez-vous"
            />
          </Panneau>
        )}

        {/* Raccourcis */}
        <div className="mt-5 grid grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => bientot('Prendre un rendez-vous')}
            data-etat="actif"
            className="ui-interactif carte-cliquable flex items-center gap-4 rounded-panneau px-6 py-5"
          >
            <span className="flex size-controle-lg items-center justify-center rounded-champ bg-accent text-on-accent">
              <Icone nom="plus" taille="lg" />
            </span>
            <span>
              <span className="block text-16 font-semibold text-ink">Prendre un rendez-vous</span>
              <span className="block text-14 text-muted">Choisissez une spécialité</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => bientot('Mes ordonnances')}
            data-etat="attenue"
            className="ui-interactif carte-cliquable flex items-center gap-4 rounded-panneau px-6 py-5"
          >
            <span className="flex size-controle-lg items-center justify-center rounded-champ bg-hover text-ink-soft">
              <Icone nom="document" taille="lg" />
            </span>
            <span>
              <span className="block text-16 font-semibold text-ink">Mes ordonnances</span>
              <span className="block text-14 text-muted">
                {ordonnances.length} ordonnance{ordonnances.length > 1 ? 's' : ''} enregistrée{ordonnances.length > 1 ? 's' : ''}
              </span>
            </span>
          </button>
        </div>

        {/* Rendez-vous à venir */}
        <TitrePanneau className="mt-6">Rendez-vous à venir</TitrePanneau>
        {suivants.length === 0 && (
          <Vide texte="Aucun autre rendez-vous prévu." action={() => bientot('Prendre un rendez-vous')} libelleAction="En prendre un" />
        )}
        <Cascade
          className="mt-3 space-y-3"
          elements={suivants}
          cle={(r) => r.id}
          rendu={(r) => {
            const mois = new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(`${r.date}T12:00`));
            return (
              <Panneau as="div" className="flex items-center gap-4 rounded-carte px-5 py-4">
                <span className="flex size-date flex-col items-center justify-center rounded-champ bg-sunken">
                  <span className="text-12 text-muted">{mois}</span>
                  <span className="text-20 font-bold text-ink">{r.date.slice(8)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-16 font-semibold text-ink">
                    Dr {r.prenomMedecin} {r.nomMedecin}
                    {r.specialite && ` · ${r.specialite}`}
                  </span>
                  <span className="block text-14 text-muted">
                    {heureFr(r.heure)} · {minuscule(r.motif)}
                  </span>
                </span>
                <Pastille ton="info">Planifié</Pastille>
                <BoutonAnnuler onConfirmer={() => annuler(r)} />
              </Panneau>
            );
          }}
        />

        {/* Parcours */}
        <TitrePanneau className="mt-6">Mon parcours de soin</TitrePanneau>
        <SousTitre>Consultations, séjours et ordonnances, du plus récent au plus ancien</SousTitre>
        <Panneau className="mt-4 px-8 py-6">
          {parcours.length === 0 ? (
            <Vide
              texte="Votre parcours de soin apparaîtra ici après votre première consultation."
              action={() => bientot('Prendre un rendez-vous')}
              libelleAction="Prendre un rendez-vous"
            />
          ) : (
            <ol className="relative space-y-5">
              <span className="absolute inset-y-2 left-1 w-px bg-line-strong" aria-hidden="true" />
              {parcours.map((x) => (
                <li key={x.cle} className="relative pl-8">
                  <span className={`absolute left-0 top-2 size-3 rounded-pastille ${x.couleur}`} aria-hidden="true" />
                  <p className="text-13 text-muted">{x.quand}</p>
                  <p className="text-16 font-semibold text-ink">{x.titre}</p>
                  <p className="text-14 text-ink-soft">{x.detail}</p>
                  {x.lien && (
                    <Bouton variante="fantome" taille="sm" className="-ml-2 mt-1" onClick={() => bientot("Voir l'ordonnance")}>
                      Voir l'ordonnance
                    </Bouton>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Panneau>
      </div>

      {/* Colonne de droite */}
      <div className="space-y-5 pt-8">
        <Panneau className="px-6 pb-6 pt-6">
          <EnTeteFiche prenom={p.prenom} nom={p.nom} detail={`${age(p.dateNaissance)} ans · dossier ${p.dossier}`} />
          <div className="mt-4">
            <LigneInfo libelle="Téléphone">{p.telephone}</LigneInfo>
            <LigneInfo libelle="Commune">{p.ville}</LigneInfo>
            <LigneInfo libelle="Contact d'urgence">{p.contactUrgence ?? '—'}</LigneInfo>
          </div>
          <Bouton variante="secondaire" taille="lg" plein className="mt-3" onClick={() => bientot('Modifier mes informations')}>
            Modifier mes informations
          </Bouton>
        </Panneau>

        <Panneau className="px-6 pb-6 pt-5">
          <TitrePanneau>Traitement en cours</TitrePanneau>
          {enCours.length === 0 ? (
            <p className="mt-3 text-14 text-muted">Aucun traitement en cours.</p>
          ) : (
            enCours.map((o) => (
              <div key={o.prescription}>
                {o.lignes.map((l) => (
                  <div key={l.denomination + l.dosage} className="mt-3 border-t border-line pt-3">
                    <p className="text-16 font-semibold text-ink">
                      {l.denomination} {l.dosage}
                    </p>
                    <p className="text-14 text-muted">
                      {l.posologie} · encore {jours(l.joursRestants)}
                    </p>
                  </div>
                ))}
                <p className="mt-4 text-13 text-muted">
                  Prescrit le {dateFr(o.date).replace(/ \d{4}$/, '')} par le Dr {o.medecin}.
                </p>
              </div>
            ))
          )}
        </Panneau>

        <Panneau className="bg-sunken px-6 pb-6 pt-5">
          <TitrePanneau>Besoin d'aide ?</TitrePanneau>
          <p className="mt-2 text-14 text-ink-soft">
            {telephoneAide
              ? `Pour une question sur votre rendez-vous, appelez le service ${prochain.unite}.`
              : "Pour toute question, adressez-vous à l'accueil de l'hôpital."}
          </p>
          {telephoneAide && (
            <a href={`tel:${telephoneAide.replace(/\s/g, '')}`} className="mt-3 inline-block rounded-controle text-20 font-semibold text-ink">
              {telephoneAide}
            </a>
          )}
        </Panneau>
      </div>
    </div>
  );
}
