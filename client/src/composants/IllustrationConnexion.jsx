import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Stéthoscope (modèle 3D fourni, client/public/modeles/stethoscope.fbx)
// posé au-dessus d'un socle. Le modèle n'a ni matériaux ni textures : on
// le découpe en pièces séparées pour colorer chacune à notre façon.

const URL_MODELE = '/modeles/stethoscope.fbx';

const COULEURS = {
  socleDessus: '#cdebe5',
  socleCote: '#3f9d91',
};

/**
 * Découpe une géométrie en morceaux connectés (pièces du modèle), en
 * gardant les normales d'origine. Renvoie les pièces triées de la plus
 * grosse à la plus petite.
 */
function decouperEnPieces(geometrieSource) {
  const source = geometrieSource.index ? geometrieSource.toNonIndexed() : geometrieSource;
  const nbSommets = source.attributes.position.count;

  // Sommets fusionnés par position, pour savoir quels triangles se touchent
  const positions = new THREE.BufferGeometry();
  positions.setAttribute('position', source.attributes.position.clone());
  const fusion = mergeVertices(positions, 1e-4).index.array;

  const parent = new Int32Array(nbSommets).map((_, i) => i);
  const racine = (a) => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  for (let i = 0; i < nbSommets; i += 3) {
    const a = racine(fusion[i]);
    parent[racine(fusion[i + 1])] = a;
    parent[racine(fusion[i + 2])] = a;
  }

  // Regroupe les triangles par pièce
  const parPiece = new Map();
  for (let t = 0; t < nbSommets; t += 3) {
    const r = racine(fusion[t]);
    if (!parPiece.has(r)) parPiece.set(r, []);
    parPiece.get(r).push(t);
  }

  const attributs = Object.keys(source.attributes).filter((n) => n === 'position' || n === 'normal');
  return [...parPiece.values()]
    .sort((a, b) => b.length - a.length)
    .map((triangles) => {
      const g = new THREE.BufferGeometry();
      for (const nom of attributs) {
        const src = source.attributes[nom];
        const dst = new Float32Array(triangles.length * 3 * src.itemSize);
        let k = 0;
        for (const t of triangles) {
          for (let s = 0; s < 3; s++) {
            for (let c = 0; c < src.itemSize; c++) dst[k++] = src.array[(t + s) * src.itemSize + c];
          }
        }
        g.setAttribute(nom, new THREE.BufferAttribute(dst, src.itemSize));
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      return g;
    });
}

function construireDecor(scene, rendu) {
  // Environnement « studio » : reflets doux, appliqué au stéthoscope seulement
  const pmrem = new THREE.PMREMGenerator(rendu);
  const studio = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight('#ffffff', '#9fd6cd', 1.25));
  const soleil = new THREE.DirectionalLight('#ffffff', 2.0);
  soleil.position.set(-2.5, 7, 4);
  scene.add(soleil);
  const contre = new THREE.DirectionalLight('#dff7f3', 0.8);
  contre.position.set(4, 2, -3);
  scene.add(contre);

  // Socle
  const socle = new THREE.Mesh(
    new THREE.CylinderGeometry(1.95, 1.95, 0.6, 128),
    [
      new THREE.MeshStandardMaterial({ color: COULEURS.socleCote, roughness: 0.85 }), // côté
      new THREE.MeshStandardMaterial({ color: COULEURS.socleDessus, roughness: 0.95 }), // dessus
      new THREE.MeshStandardMaterial({ color: COULEURS.socleCote }), // dessous
    ],
  );
  socle.position.set(0.25, -0.3, 0);
  scene.add(socle);

  // Ombre douce et diffuse sous le stéthoscope
  const toile = document.createElement('canvas');
  toile.width = 256;
  toile.height = 64;
  const ctx = toile.getContext('2d');
  const degrade = ctx.createRadialGradient(128, 32, 0, 128, 32, 128);
  degrade.addColorStop(0, 'rgba(25, 75, 68, 0.38)');
  degrade.addColorStop(0.55, 'rgba(25, 75, 68, 0.14)');
  degrade.addColorStop(1, 'rgba(25, 75, 68, 0)');
  ctx.fillStyle = degrade;
  ctx.fillRect(0, 0, 256, 64);
  const ombre = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 0.42),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(toile), transparent: true, depthWrite: false }),
  );
  ombre.rotation.set(-Math.PI / 2, 0, 0.2);
  ombre.position.set(0.2, 0.002, 0.1);
  scene.add(ombre);

  return studio;
}

/**
 * Sépare le pavillon en deux : la membrane (face avant, au centre) et le
 * reste (bord, dos), pour colorer la membrane seule.
 */
function separerMembrane(geometrie) {
  geometrie.computeBoundingBox();
  const boite = geometrie.boundingBox;
  const centre = boite.getCenter(new THREE.Vector3());
  const rayon = (boite.max.x - boite.min.x) / 2;
  const pos = geometrie.attributes.position;
  const nor = geometrie.attributes.normal;

  const membrane = [];
  const reste = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < pos.count; t += 3) {
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1);
    c.fromBufferAttribute(pos, t + 2);
    const milieu = a.add(b).add(c).divideScalar(3);
    const distanceAxe = Math.hypot(milieu.x - centre.x, milieu.y - centre.y);
    const versAvant = (nor.getZ(t) + nor.getZ(t + 1) + nor.getZ(t + 2)) / 3;
    (distanceAxe < rayon * 0.74 && milieu.z > centre.z && versAvant > 0.6 ? membrane : reste).push(t);
  }

  const extraire = (triangles) => {
    const g = new THREE.BufferGeometry();
    for (const nom of ['position', 'normal']) {
      const src = geometrie.attributes[nom];
      const dst = new Float32Array(triangles.length * 9);
      let k = 0;
      for (const t of triangles) for (let i = 0; i < 9; i++) dst[k++] = src.array[t * 3 + i];
      g.setAttribute(nom, new THREE.BufferAttribute(dst, 3));
    }
    return g;
  };
  return { membrane: extraire(membrane), reste: extraire(reste) };
}

/** Construit le stéthoscope coloré à partir du modèle chargé. */
function construireStethoscope(modele, studio) {
  let maillage = null;
  modele.updateMatrixWorld(true);
  modele.traverse((o) => {
    if (o.isMesh && !maillage) maillage = o;
  });
  const geometrie = maillage.geometry.clone().applyMatrix4(maillage.matrixWorld);
  const pieces = decouperEnPieces(geometrie);

  const materiaux = {
    caoutchouc: new THREE.MeshPhysicalMaterial({
      color: '#1d2130', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3,
      envMap: studio, envMapIntensity: 0.35,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: '#dfe5ea', metalness: 1, roughness: 0.22, envMap: studio, envMapIntensity: 1.1,
    }),
    vert: new THREE.MeshPhysicalMaterial({
      color: '#0d9488', roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25,
      envMap: studio, envMapIntensity: 0.4,
    }),
  };

  // Rôle de chaque pièce, par rang de taille (identifié sur le modèle) :
  // 0 pavillon, 1 tube, 2-3 embouts d'oreille, 4-5 tubes auriculaires,
  // 6 raccord du pavillon, 7 jonction des branches, 8-10 petites pièces.
  const ROLES = ['pavillon', 'caoutchouc', 'vert', 'vert', 'metal', 'metal', 'metal', 'vert'];

  const groupe = new THREE.Group();
  pieces.forEach((g, rang) => {
    const role = ROLES[rang] ?? 'metal';
    if (role === 'pavillon') {
      const { membrane, reste } = separerMembrane(g);
      groupe.add(new THREE.Mesh(reste, materiaux.metal), new THREE.Mesh(membrane, materiaux.vert));
    } else {
      groupe.add(new THREE.Mesh(g, materiaux[role]));
    }
  });

  // Mise à l'échelle et centrage
  const boite = new THREE.Box3().setFromObject(groupe);
  const taille = boite.getSize(new THREE.Vector3());
  const centre = boite.getCenter(new THREE.Vector3());
  const pivot = new THREE.Group();
  groupe.position.copy(centre).multiplyScalar(-1);
  pivot.add(groupe);
  pivot.scale.setScalar(2.5 / taille.y);
  pivot.position.set(0.3, 1.38, -0.2);
  pivot.rotation.y = 0.25;
  return pivot;
}

export default function IllustrationConnexion({ className = '' }) {
  const cadre = useRef(null);

  useEffect(() => {
    const conteneur = cadre.current;
    const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    conteneur.appendChild(rendu.domElement);

    const scene = new THREE.Scene();
    const studio = construireDecor(scene, rendu);
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    camera.position.set(0, 2.5, 9.6);
    camera.lookAt(0.3, 0.95, 0);

    const dessiner = () => {
      const { clientWidth: l, clientHeight: h } = conteneur;
      if (!l || !h) return;
      rendu.setSize(l, h);
      camera.aspect = l / h;
      camera.updateProjectionMatrix();
      rendu.render(scene, camera);
    };

    let actif = true;
    new FBXLoader().load(URL_MODELE, (modele) => {
      if (!actif) return;
      scene.add(construireStethoscope(modele, studio));
      dessiner();
    });

    const observateur = new ResizeObserver(dessiner);
    observateur.observe(conteneur);
    dessiner();

    return () => {
      actif = false;
      observateur.disconnect();
      scene.traverse((o) => {
        o.geometry?.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m?.dispose());
      });
      studio.dispose();
      rendu.dispose();
      conteneur.removeChild(rendu.domElement);
    };
  }, []);

  return <div ref={cadre} className={className} aria-hidden="true" />;
}
