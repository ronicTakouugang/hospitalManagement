import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../contexte/Session.jsx';
import { useMessages } from '../contexte/Messages.jsx';
import { api } from '../api.js';
import { ActionsEnTete } from '../composants/EnTete.jsx';
import EditeurLignes, { ligneComplete, ligneEntamee, ligneVide } from '../composants/EditeurLignes.jsx';
import FeuilleOrdonnance, { VuePleinEcran } from '../composants/FeuilleOrdonnance.jsx';
import { Bouton, Icone, Monogramme, Panneau, Squelette, SousTitre, TitrePanneau } from '../composants/Ui.jsx';
import { age, jourMois } from '../outils/format.js';

// Rédaction d'une ordonnance par le médecin. Contexte (séjour en cours ou
// consultation honorée récente), lignes de médicaments, aperçu à la frappe.
// Le serveur pose la date, prend le prescripteur dans la session et vérifie
// la fonction « médecin » ; il enregistre tout ou rien.

const SESSION_EXPIREE = 'Votre session a expiré. Merci de vous reconnecter.';
const cleContexte = (c) => `${c.type}:${c.id}`;
const ordinal = (n) => (n === 1 ? 're' : 'e');

function libelleContexte(c) {
  if (c.type === 'sejour') {
    return {
      titre: `Séjour en cours · ${c.unite ?? 'en attente de lit'}`,
      detail: [c.lit && `Lit ${c.lit}`, `admis le ${jourMois(c.dateEntree)}`, c.motif.toLowerCase()].filter(Boolean).join(' · '),
    };
  }
  return { titre: `Consultation du ${jourMois(c.date)}`, detail: `${c.motif} · rendez-vous honoré` };
}

function Point({ fait }) {
  return fait ? (
    <span className="flex size-icone-lg shrink-0 items-center justify-center rounded-pastille bg-succes-fond text-succes" aria-hidden="true">
      <Icone nom="coche" taille="sm" />
    </span>
  ) : (
    <span className="size-icone-lg shrink-0 rounded-pastille border border-line-strong bg-surface" aria-hidden="true" />
  );
}

function Verifications({ contextes, contexte, completes, entamees }) {
  const items = [
    {
      fait: Boolean(contexte),
      texte: contexte ? 'Un contexte est choisi' : contextes.length ? 'Choisissez un contexte' : 'Aucun séjour ni consultation récente',
    },
    { fait: completes > 0, texte: completes > 0 ? 'Au moins un médicament' : 'Au moins un médicament complet' },
    ...entamees.map((n) => ({
      fait: false,
      texte: (
        <>
          La {n}
          <sup>{ordinal(n)}</sup> ligne est incomplète — elle sera ignorée
        </>
      ),
    })),
  ];
  return (
    <section className="rounded-panneau border border-line bg-sunken p-6" aria-labelledby="titre-verifications">
      <h2 id="titre-verifications" className="text-16 font-semibold text-ink">
        Avant d'enregistrer
      </h2>
      <ul className="mt-4 space-y-3" aria-live="polite">
        {items.map((x, i) => (
          <li key={i} className={`flex items-center gap-3 text-14 ${x.fait ? 'text-ink' : 'text-muted'}`}>
            <Point fait={x.fait} />
            <span>
              {x.texte}
              <span className="sr-only">{x.fait ? ' : fait' : ' : à faire'}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chargement() {
  return (
    <div className="grille-ordonnance grid items-start gap-5" aria-busy="true" aria-label="Chargement">
      <div className="space-y-5">
        <Squelette className="h-16 w-full rounded-panneau" />
        <Squelette className="h-64 w-full rounded-panneau" />
        <Squelette className="h-64 w-full rounded-panneau" />
      </div>
      <Squelette className="h-64 w-full rounded-panneau" />
    </div>
  );
}

export default function RedactionOrdonnance() {
  const { dossier } = useParams();
  const naviguer = useNavigate();
  const messages = useMessages();
  const { sessionPerdue } = useSession();
  const [d, setD] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [contexte, setContexte] = useState(null);
  const [lignes, setLignes] = useState(() => [ligneVide()]);
  const [envoi, setEnvoi] = useState(false);
  const [agrandi, setAgrandi] = useState(false);
  const [enregistre, setEnregistre] = useState(false);
  const fermerApercu = useCallback(() => setAgrandi(false), []);

  const perdue = useCallback(
    (e) => {
      if (e.statut !== 401) return false;
      messages.erreur(SESSION_EXPIREE);
      sessionPerdue();
      return true;
    },
    [messages, sessionPerdue],
  );

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const r = await api(`/patients/${encodeURIComponent(dossier)}/ordonnance`);
      setD(r);
      // Le séjour en cours est présélectionné ; une consultation, jamais.
      setContexte((c) => {
        if (c && r.contextes.some((x) => cleContexte(x) === c)) return c;
        const sejour = r.contextes.find((x) => x.type === 'sejour');
        return sejour ? cleContexte(sejour) : null;
      });
    } catch (e) {
      if (!perdue(e)) setErreur(e);
    }
  }, [dossier, perdue]);

  useEffect(() => {
    charger();
  }, [charger]);

  const completes = lignes.filter(ligneComplete);
  const entamees = lignes.map((l, i) => (ligneEntamee(l) ? i + 1 : null)).filter(Boolean);
  const modifie = lignes.some((l) => ligneComplete(l) || ligneEntamee(l));
  const pret = Boolean(d && contexte && completes.length > 0 && !envoi && !enregistre);

  useEffect(() => {
    if (!modifie || enregistre) return undefined;
    const avertir = (e) => e.preventDefault();
    window.addEventListener('beforeunload', avertir);
    return () => window.removeEventListener('beforeunload', avertir);
  }, [modifie, enregistre]);

  const chercher = useCallback(async (q) => (await api(`/medicaments?q=${encodeURIComponent(q)}`)).medicaments, []);

  // Données de la feuille : seules les lignes complètes y figurent.
  const feuille = useMemo(
    () =>
      d && {
        ...d.prescripteur,
        ...d.patient,
        date: d.jour,
        numero: null,
        observations: null,
        lignes: completes.map((l) => ({
          denomination: l.medicament.denomination,
          dosage: l.medicament.dosage,
          forme: l.medicament.forme,
          posologie: l.posologie.trim(),
          duree: Number(l.duree),
          quantite: Number(l.quantite),
        })),
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d, lignes],
  );

  async function enregistrer() {
    if (!pret) return;
    const c = d.contextes.find((x) => cleContexte(x) === contexte);
    setEnvoi(true);
    try {
      const r = await api(`/patients/${encodeURIComponent(dossier)}/ordonnances`, {
        methode: 'POST',
        corps: {
          contexte: { type: c.type, id: c.id },
          // Les lignes incomplètes sont laissées de côté, sans message.
          lignes: completes.map((l) => ({
            medicament: l.medicament.code,
            posologie: l.posologie.trim(),
            duree: Number(l.duree),
            quantite: Number(l.quantite),
          })),
        },
      });
      setEnregistre(true);
      messages.succes(r.message);
      naviguer(`/ordonnances/${encodeURIComponent(r.numero)}`, { replace: true });
    } catch (e) {
      if (perdue(e)) return;
      messages.erreur(e.message);
      if (e.statut === 409) charger();
    } finally {
      setEnvoi(false);
    }
  }

  function annuler() {
    if ((window.history.state?.idx ?? 0) > 0) naviguer(-1);
    else naviguer(`/patients/${encodeURIComponent(dossier)}`, { replace: true });
  }

  const actions = (
    <ActionsEnTete>
      <Bouton variante="contour" onClick={annuler} disabled={envoi}>
        Annuler
      </Bouton>
      <Bouton onClick={enregistrer} disabled={!pret}>
        {envoi ? 'Enregistrement…' : "Enregistrer l'ordonnance"}
      </Bouton>
    </ActionsEnTete>
  );

  if (erreur) {
    return (
      <>
        {actions}
        <Panneau className="flex flex-wrap items-center gap-4 p-6" role="alert">
          <p className="flex-1 text-14 text-ink">
            {erreur.statut === 404 ? erreur.message : `La rédaction n'a pas pu être préparée : ${erreur.message}`}
          </p>
          <Bouton variante="contour" onClick={erreur.statut === 404 ? () => naviguer('/tableau-de-bord') : charger}>
            {erreur.statut === 404 ? 'Retour au tableau de bord' : 'Réessayer'}
          </Bouton>
        </Panneau>
      </>
    );
  }
  if (!d) {
    return (
      <>
        {actions}
        <Chargement />
      </>
    );
  }

  const p = d.patient;
  return (
    <>
      {actions}
      <div className="grille-ordonnance grid items-start gap-5">
        <div className="min-w-0 space-y-5">
          <Panneau className="flex items-center gap-4 px-6 py-4">
            <Monogramme prenom={p.prenom} nom={p.nom} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-16 font-semibold text-ink">
                {p.prenom} {p.nom}
              </p>
              <p className="text-13 text-muted">
                {age(p.dateNaissance)} ans · dossier {p.dossier}
              </p>
            </div>
            <Bouton variante="fantome" onClick={() => naviguer(`/patients/${encodeURIComponent(p.dossier)}`)}>
              Ouvrir le dossier
            </Bouton>
          </Panneau>

          <Panneau className="p-6">
            <fieldset>
              <legend className="contents">
                <TitrePanneau className="text-16">Contexte de l'ordonnance</TitrePanneau>
              </legend>
              <SousTitre className="text-13">Une ordonnance se rattache à un séjour ou à une consultation, jamais aux deux.</SousTitre>
              {d.contextes.length ? (
                <div className="mt-4 space-y-2">
                  {d.contextes.map((c) => {
                    const { titre, detail } = libelleContexte(c);
                    return (
                      <label key={cleContexte(c)} className="choix py-3">
                        <input type="radio" name="contexte" value={cleContexte(c)} checked={contexte === cleContexte(c)} onChange={() => setContexte(cleContexte(c))} />
                        <span>
                          <span className="block text-14 font-semibold text-ink">{titre}</span>
                          <span className="block text-13 text-muted">{detail}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 rounded-carte bg-sunken px-4 py-3 text-14 text-ink">
                  {p.prenom} {p.nom} n'a ni séjour en cours ni consultation honorée ces 30 derniers jours. Une ordonnance doit se
                  rattacher à l'un ou à l'autre : elle ne peut pas être enregistrée pour l'instant.
                </p>
              )}
            </fieldset>
          </Panneau>

          <Panneau className="p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <TitrePanneau className="text-16">Médicaments</TitrePanneau>
                <SousTitre className="text-13">Au moins un médicament est obligatoire</SousTitre>
              </div>
              <p className="text-13 text-muted" aria-live="polite">
                {completes.length === 0 ? 'Aucune ligne complète' : `${completes.length} ligne${completes.length > 1 ? 's' : ''}`}
              </p>
            </div>
            <div className="mt-5">
              <EditeurLignes lignes={lignes} onChange={setLignes} chercher={chercher} />
            </div>
          </Panneau>
        </div>

        <div className="sticky top-6 space-y-5">
          <Panneau className="p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-14 font-medium text-muted">Aperçu avant impression</h2>
              <Bouton variante="fantome" onClick={() => setAgrandi(true)}>
                Agrandir
              </Bouton>
            </div>
            <div className="mt-3">
              <FeuilleOrdonnance o={feuille} variante="apercu" />
            </div>
            <p className="mt-4 text-13 text-muted">Une ligne n'apparaît qu'une fois complète : médicament, posologie, durée et quantité.</p>
          </Panneau>
          <Verifications contextes={d.contextes} contexte={contexte} completes={completes.length} entamees={entamees} />
        </div>
      </div>

      {agrandi && (
        <VuePleinEcran titre="Aperçu de l'ordonnance" onFermer={fermerApercu}>
          <FeuilleOrdonnance o={feuille} />
        </VuePleinEcran>
      )}
    </>
  );
}
