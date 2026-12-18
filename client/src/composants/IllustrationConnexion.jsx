import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Stéthoscope 3D posé au-dessus d'un socle.
// Le modèle (client/public/modeles/stethoscope.glb) est déjà découpé et
// coloré : il est produit par « npm run modele » à partir du FBX source.

const URL_MODELE = '/modeles/stethoscope.glb';

const COULEURS = {
  socleDessus: '#cdebe5',
  socleCote: '#3f9d91',
};

// Intensité des reflets « studio », par matériau du modèle
const REFLETS = { caoutchouc: 0.35, metal: 1.1, vert: 0.4 };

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

/** Place le modèle chargé : reflets, taille, position. */
function placerStethoscope(modele, studio) {
  modele.traverse((o) => {
    if (o.isMesh) {
      o.material.envMap = studio;
      o.material.envMapIntensity = REFLETS[o.material.name] ?? 0.4;
    }
  });

  const boite = new THREE.Box3().setFromObject(modele);
  const taille = boite.getSize(new THREE.Vector3());
  const centre = boite.getCenter(new THREE.Vector3());
  modele.position.copy(centre).multiplyScalar(-1);

  const pivot = new THREE.Group();
  pivot.add(modele);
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
    new GLTFLoader().load(URL_MODELE, (gltf) => {
      if (!actif) return;
      scene.add(placerStethoscope(gltf.scene, studio));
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
