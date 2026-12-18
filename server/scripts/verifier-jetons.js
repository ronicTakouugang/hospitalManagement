// Vérifie qu'aucune valeur visuelle n'est écrite en dur dans les écrans des
// tableaux de bord : tout doit passer par les jetons (tokens.css) exposés
// dans index.css. Usage : npm run verifier:jetons
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const racine = join(import.meta.dirname, '..', '..', 'client', 'src');
const fichiers = [
  join(racine, 'composants', 'Ui.jsx'),
  join(racine, 'composants', 'Layout.jsx'),
  join(racine, 'composants', 'EnTete.jsx'),
  join(racine, 'composants', 'Planification.jsx'),
  join(racine, 'composants', 'EditeurLignes.jsx'),
  join(racine, 'composants', 'FeuilleOrdonnance.jsx'),
  join(racine, 'pages', 'TableauDeBord.jsx'),
  join(racine, 'pages', 'MonProfil.jsx'),
  join(racine, 'pages', 'DossierPatient.jsx'),
  join(racine, 'pages', 'FichePatient.jsx'),
  join(racine, 'pages', 'Inscription.jsx'),
  join(racine, 'pages', 'Ordonnance.jsx'),
  join(racine, 'pages', 'PriseRendezVous.jsx'),
  join(racine, 'pages', 'RedactionOrdonnance.jsx'),
  join(racine, 'pages', 'Referentiels.jsx'),
  join(racine, 'composants', 'ListeServeur.jsx'),
  join(racine, 'composants', 'PanneauLateral.jsx'),
  join(racine, 'composants', 'GrilleTemporelle.jsx'),
  join(racine, 'composants', 'DetailRendezVous.jsx'),
  join(racine, 'pages', 'Agenda.jsx'),
  join(racine, 'pages', 'Unites.jsx'),
  ...readdirSync(join(racine, 'pages', 'tableaux')).map((f) => join(racine, 'pages', 'tableaux', f)),
];

const ESPACEMENTS = new Set(['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16', 'px', 'full', '1/2', 'auto']);
const PALETTE = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white';

const regles = [
  [/\b[\w:-]+-\[[^\]]+\]/g, 'valeur arbitraire'],
  [/#[0-9a-fA-F]{3,8}\b/g, 'couleur hexadécimale'],
  [/\brgba?\(/g, 'couleur rgb'],
  [/\b\d+(\.\d+)?px\b/g, 'pixels en dur'],
  [new RegExp(`\\b(bg|text|border|ring|fill|stroke|from|to|via|divide|outline|shadow)-(${PALETTE})(-\\d+)?\\b`, 'g'), 'palette par défaut'],
  [/\btext-(xs|sm|base|lg|xl|\dxl)\b/g, 'taille de texte hors échelle'],
  [/\brounded-(none|sm|md|lg|xl|\dxl|full)\b|\brounded(?=["'\s`])/g, 'rayon hors jetons'],
  [/\bshadow-(sm|md|lg|xl|2xl|inner)\b|\bshadow(?=["'\s`])/g, 'ombre hors jetons'],
  [/\b(tracking|leading)-\w+/g, 'interlettrage ou interlignage en dur'],
  [/\bstyle=\{\{(?![^}]*'--)[^}]*\}\}/g, 'style en ligne hors variable CSS'],
];

// Espacements : p-, m-, gap-, space-, inset-, top-... hors échelle.
const espacement = /(?<![\w-])-?(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|bottom|left|right)-(\d+(?:\.\d+)?|\d+\/\d+)(?![\w/-])/g;

let erreurs = 0;
for (const f of fichiers) {
  const lignes = readFileSync(f, 'utf8').split('\n');
  lignes.forEach((ligne, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(ligne)) return;
    for (const [motif, nom] of regles) {
      for (const m of ligne.matchAll(motif)) {
        console.log(`${f.replace(racine, 'src')}:${i + 1}  ${nom} : ${m[0]}`);
        erreurs += 1;
      }
    }
    for (const m of ligne.matchAll(espacement)) {
      if (!ESPACEMENTS.has(m[2])) {
        console.log(`${f.replace(racine, 'src')}:${i + 1}  espacement hors échelle : ${m[0]}`);
        erreurs += 1;
      }
    }
  });
}

if (erreurs) {
  console.log(`\n${erreurs} valeur(s) en dur.`);
  process.exit(1);
}
console.log(`Aucune valeur en dur dans ${fichiers.length} fichiers.`);
