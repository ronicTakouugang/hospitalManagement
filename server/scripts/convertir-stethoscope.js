// Convertit le modèle source (FBX, une seule pièce sans couleurs) en GLB
// prêt à l'emploi : pièces séparées, nommées et colorées aux couleurs de
// l'application.
//
// Usage :  npm run modele
// Entrée :  modeles-sources/stethoscope.fbx
// Sortie :  client/public/modeles/stethoscope.glb

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RACINE_PROJET } from '../src/config.js';

const ENTREE = path.join(RACINE_PROJET, 'modeles-sources', 'stethoscope.fbx');
const SORTIE = path.join(RACINE_PROJET, 'client', 'public', 'modeles', 'stethoscope.glb');

// L'exportateur GLB s'appuie sur FileReader, absent de Node.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onload?.({ target: this });
      this.onloadend?.({ target: this });
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(b).toString('base64')}`;
      this.onload?.({ target: this });
      this.onloadend?.({ target: this });
    });
  }
};

// ---------------------------------------------------------------------
// Découpage en pièces
// ---------------------------------------------------------------------

/** Liste des triangles (indice du 1er sommet) de chaque morceau connecté, du plus gros au plus petit. */
function morceauxConnectes(source) {
  const n = source.attributes.position.count;
  const positions = new THREE.BufferGeometry();
  positions.setAttribute('position', source.attributes.position.clone());
  const fusion = mergeVertices(positions, 1e-4).index.array;

  const parent = new Int32Array(n).map((_, i) => i);
  const racine = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  for (let i = 0; i < n; i += 3) {
    const a = racine(fusion[i]);
    parent[racine(fusion[i + 1])] = a;
    parent[racine(fusion[i + 2])] = a;
  }
  const groupes = new Map();
  for (let t = 0; t < n; t += 3) {
    const r = racine(fusion[t]);
    if (!groupes.has(r)) groupes.set(r, []);
    groupes.get(r).push(t);
  }
  return [...groupes.values()].sort((a, b) => b.length - a.length);
}

/**
 * Géométrie indexée (plus légère) à partir d'une liste de triangles.
 * Les normales sont recalculées : lissées sur les surfaces courbes, nettes
 * sur les arêtes de plus de 30°. Les sommets identiques sont alors partagés.
 */
function extraire(source, triangles) {
  const src = source.attributes.position;
  const dst = new Float32Array(triangles.length * 9);
  let k = 0;
  for (const t of triangles) for (let i = 0; i < 9; i++) dst[k++] = src.array[t * 3 + i];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dst, 3));
  return mergeVertices(toCreasedNormals(g, (30 * Math.PI) / 180), 1e-4);
}

/**
 * Pavillon : toute la face avant (membrane, paroi et anneau surélevé)
 * passe en vert ; le bord extérieur et le dos restent en métal.
 * (Mesures relevées sur le modèle : membrane jusqu'à 55 % du rayon,
 * anneau jusqu'à 74 %, face avant au-delà de z = 3,1.)
 */
function separerFaceAvant(source, triangles) {
  const boite = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const t of triangles) for (let s = 0; s < 3; s++) boite.expandByPoint(p.fromBufferAttribute(source.attributes.position, t + s));
  const centre = boite.getCenter(new THREE.Vector3());
  const rayon = (boite.max.x - boite.min.x) / 2;
  const avantMin = centre.z + (boite.max.z - centre.z) * 0.85;

  const P = source.attributes.position;
  const N = source.attributes.normal;
  const face = [];
  const reste = [];
  const m = new THREE.Vector3();
  for (const t of triangles) {
    m.set(0, 0, 0);
    for (let s = 0; s < 3; s++) m.add(p.fromBufferAttribute(P, t + s));
    m.divideScalar(3);
    const distance = Math.hypot(m.x - centre.x, m.y - centre.y) / rayon;
    const nz = (N.getZ(t) + N.getZ(t + 1) + N.getZ(t + 2)) / 3;
    (distance < 0.74 && m.z > avantMin && nz > -0.2 ? face : reste).push(t);
  }
  return { face, reste };
}

// ---------------------------------------------------------------------
// Conversion
// ---------------------------------------------------------------------

const MATERIAUX = {
  caoutchouc: new THREE.MeshPhysicalMaterial({
    name: 'caoutchouc', color: '#1d2130', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3,
  }),
  metal: new THREE.MeshStandardMaterial({ name: 'metal', color: '#dfe5ea', metalness: 1, roughness: 0.22 }),
  vert: new THREE.MeshPhysicalMaterial({
    name: 'vert', color: '#0d9488', roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25,
  }),
};

// Rôle de chaque pièce, par rang de taille (identifié visuellement sur le modèle)
const PIECES = [
  ['pavillon', null],
  ['tube', 'caoutchouc'],
  ['embout_oreille_1', 'vert'],
  ['embout_oreille_2', 'vert'],
  ['tube_auriculaire_1', 'metal'],
  ['tube_auriculaire_2', 'metal'],
  ['raccord_pavillon', 'metal'],
  ['jonction', 'vert'],
];

const octets = fs.readFileSync(ENTREE);
const modele = new FBXLoader().parse(octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength), '');
modele.updateMatrixWorld(true);
let maillage = null;
modele.traverse((o) => {
  if (o.isMesh && !maillage) maillage = o;
});
let source = maillage.geometry.clone().applyMatrix4(maillage.matrixWorld);
if (source.index) source = source.toNonIndexed();

const scene = new THREE.Scene();
const stethoscope = new THREE.Group();
stethoscope.name = 'stethoscope';
scene.add(stethoscope);

morceauxConnectes(source).forEach((triangles, rang) => {
  const [nom, materiau] = PIECES[rang] ?? [`petite_piece_${rang}`, 'metal'];
  if (nom === 'pavillon') {
    const { face, reste } = separerFaceAvant(source, triangles);
    const bord = new THREE.Mesh(extraire(source, reste), MATERIAUX.metal);
    bord.name = 'pavillon_bord';
    const membrane = new THREE.Mesh(extraire(source, face), MATERIAUX.vert);
    membrane.name = 'pavillon_membrane';
    stethoscope.add(bord, membrane);
  } else {
    const piece = new THREE.Mesh(extraire(source, triangles), MATERIAUX[materiau]);
    piece.name = nom;
    stethoscope.add(piece);
  }
});

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
fs.mkdirSync(path.dirname(SORTIE), { recursive: true });
fs.writeFileSync(SORTIE, Buffer.from(glb));

console.log(`Modèle converti : ${path.relative(RACINE_PROJET, SORTIE)} (${Math.round(glb.byteLength / 1024)} Ko)`);
stethoscope.children.forEach((o) => console.log(`  ${o.name.padEnd(20)} ${o.material.name}`));
