import * as THREE from 'three';
import type { PlanetId } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_SLATE = '#222D45';
const COLOR_DARK_NAVY = '#10182B';
const COLOR_TITANIUM = '#98A6BC';
const COLOR_CYAN = '#2CE6FF';
const COLOR_EMERALD = '#38E59B';

export interface SpaceStationHandle {
  group: THREE.Group;
  stageGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  animatedParts: {
    dishes: THREE.Object3D[];
    rings: THREE.Object3D[];
    beacons: THREE.Mesh[];
    glowMats: THREE.MeshStandardMaterial[];
  };
  radius: number;
  height: number;
  update(elapsedTime: number, dt: number): void;
  setBuildProgress(progress: number): void;
  dispose(): void;
}

function disposeTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!geos.has(obj.geometry)) {
        geos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!mats.has(m)) {
          mats.add(m);
          m.dispose();
        }
      }
    }
  });
}

function easeOutBack(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function createRadarDishAssembly(
  ceramicMat: THREE.Material,
  titaniumMat: THREE.Material,
  accentMat: THREE.Material,
  glowMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const pivot = new THREE.Group();
  pivot.scale.setScalar(scale);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.1, 10), titaniumMat);
  mast.position.y = 0.55;
  pivot.add(mast);

  const bowl = new THREE.Mesh(
    new THREE.SphereGeometry(1.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.4),
    ceramicMat
  );
  bowl.rotation.x = Math.PI * 0.65;
  bowl.position.set(0, 1.35, 0.25);
  pivot.add(bowl);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.07, 8, 22), accentMat);
  rim.rotation.x = Math.PI * 0.15;
  rim.position.set(0, 1.68, 0.72);
  pivot.add(rim);

  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 1.15, 8), titaniumMat);
  feed.rotation.x = Math.PI * 0.16;
  feed.position.set(0, 1.62, 0.92);
  pivot.add(feed);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), glowMat);
  tip.position.set(0, 1.9, 1.24);
  pivot.add(tip);

  return pivot;
}

/**
 * Creates one of 6 unique, architecturally distinct Retro-NASA space stations split cleanly
 * into 4 progressive construction stages (`[foundation, framework, modules, powerAndBeacons]`).
 */
export function createSpaceStationModel(
  planetId: PlanetId,
  options?: { showSkyBeacon?: boolean }
): SpaceStationHandle {
  const group = new THREE.Group();
  const s0 = new THREE.Group(); // Stage 1: Foundation & anchors
  const s1 = new THREE.Group(); // Stage 2: Structural framework & connectors
  const s2 = new THREE.Group(); // Stage 3: Pressurized modules & specialist cores
  const s3 = new THREE.Group(); // Stage 4: Power arrays, rotating dishes, rings & beacons
  group.add(s0, s1, s2, s3);

  const dishes: THREE.Object3D[] = [];
  const rings: THREE.Object3D[] = [];
  const beacons: THREE.Mesh[] = [];
  const glowMats: THREE.MeshStandardMaterial[] = [];

  const ceramicMat = new THREE.MeshStandardMaterial({ color: COLOR_CERAMIC, roughness: 0.36, metalness: 0.14 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.36, metalness: 0.14 });
  const slateMat = new THREE.MeshStandardMaterial({ color: COLOR_SLATE, roughness: 0.56, metalness: 0.42 });
  const darkNavyMat = new THREE.MeshStandardMaterial({ color: COLOR_DARK_NAVY, roughness: 0.48, metalness: 0.55 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: COLOR_TITANIUM, roughness: 0.32, metalness: 0.82 });
  const goldMetalMat = new THREE.MeshStandardMaterial({ color: '#E8A82A', roughness: 0.22, metalness: 0.88 });

  const makeGlowMat = (hex: string, intensity = 1.4): THREE.MeshStandardMaterial => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: intensity,
      roughness: 0.2,
      metalness: 0.1,
    });
    glowMats.push(mat);
    return mat;
  };

  let radius = 14;
  let height = 13;

  // ===========================================================================
  // 1. EARTH — EARTH SPACEPORT HQ
  // ===========================================================================
  if (planetId === 'earth') {
    radius = 15.5;
    height = 14.5;
    const cyanGlow = makeGlowMat(COLOR_CYAN, 1.5);
    const warmWindow = makeGlowMat('#FFD878', 1.1);
    const beaconGlow = makeGlowMat(COLOR_ORANGE, 1.8);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#7CE4FF',
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.15,
    });

    // Stage 0: Reinforced octagonal pad & blast trench
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 12.0, 1.2, 8), slateMat);
    deck.position.y = -0.45;
    s0.add(deck);

    const blastRing = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.26, 10, 32), orangeMat);
    blastRing.rotation.x = Math.PI / 2;
    blastRing.position.y = 0.22;
    s0.add(blastRing);

    const innerPlate = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.0, 0.2, 16), darkNavyMat);
    innerPlate.position.y = 0.12;
    s0.add(innerPlate);

    // Stage 1: Perimeter deck wing piers & launch-control comms spire skeleton
    for (const side of [-1, 1]) {
      const wingDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.7, 4.8), slateMat);
      wingDeck.position.set(side * 10.6, 0.05, 0);
      s1.add(wingDeck);
    }

    const spireBase = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.0, 4.5, 8), titaniumMat);
    spireBase.position.set(0, 2.35, -9.2);
    s1.add(spireBase);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 7.6, 8), orangeMat);
      strut.position.set(Math.cos(a) * 0.75, 7.6, -9.2 + Math.sin(a) * 0.75);
      s1.add(strut);
    }

    // Stage 2: Twin mission-control glass domes & comms control pod
    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 1.0, 20), ceramicMat);
      plinth.position.set(side * 10.8, 0.85, 0);
      s2.add(plinth);

      const glassDome = new THREE.Mesh(
        new THREE.SphereGeometry(2.9, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
        glassMat
      );
      glassDome.position.set(side * 10.8, 1.3, 0);
      s2.add(glassDome);

      const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.9, 1.4, 14), warmWindow);
      innerCore.position.set(side * 10.8, 1.9, 0);
      s2.add(innerCore);

      const domeCollar = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.16, 8, 24), orangeMat);
      domeCollar.rotation.x = Math.PI / 2;
      domeCollar.position.set(side * 10.8, 1.35, 0);
      s2.add(domeCollar);
    }

    const ctrlPod = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.5, 1.9, 12), ceramicMat);
    ctrlPod.position.set(0, 11.4, -9.2);
    s2.add(ctrlPod);

    const ctrlWin = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.65, 0.65, 12), warmWindow);
    ctrlWin.position.set(0, 11.55, -9.2);
    s2.add(ctrlWin);

    // Stage 3: Twin tracking dishes, glowing cyan beacon ring & spire beacon
    for (const side of [-1, 1]) {
      const dish = createRadarDishAssembly(ceramicMat, titaniumMat, orangeMat, cyanGlow, 0.92);
      dish.position.set(side * 10.8, 4.15, 0);
      s3.add(dish);
      dishes.push(dish);
    }

    const navRing = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.14, 8, 36), cyanGlow);
    navRing.rotation.x = Math.PI / 2;
    navRing.position.y = 0.34;
    s3.add(navRing);

    const spireTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.2, 8), titaniumMat);
    spireTip.position.set(0, 13.3, -9.2);
    s3.add(spireTip);

    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), beaconGlow);
    topBeacon.position.set(0, 14.5, -9.2);
    s3.add(topBeacon);
    beacons.push(topBeacon);
  }

  // ===========================================================================
  // 2. THE MOON — LUNAR GATEWAY STATION
  // ===========================================================================
  else if (planetId === 'moon') {
    radius = 15.0;
    height = 11.2;
    const cyanGlow = makeGlowMat(COLOR_CYAN, 1.6);
    const warmWindow = makeGlowMat('#FFE184', 1.15);

    // Stage 0: Crater-anchored landing pad + 6 articulated hydraulic leveling legs
    const padDeck = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.4, 0.95, 20), slateMat);
    padDeck.position.y = 0.55;
    s0.add(padDeck);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 2.2, 8), titaniumMat);
      leg.position.set(Math.cos(a) * 9.3, 0.1, Math.sin(a) * 9.3);
      leg.rotation.z = Math.cos(a) * 0.38;
      leg.rotation.x = -Math.sin(a) * 0.38;
      s0.add(leg);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.92, 0.25, 10), orangeMat);
      foot.position.set(Math.cos(a) * 9.9, -0.55, Math.sin(a) * 9.9);
      s0.add(foot);
    }

    // Stage 1: Ribbed pressurized airlock tunnel & habitat foundations
    const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 8.6, 14), titaniumMat);
    tunnel.rotation.z = Math.PI / 2;
    tunnel.position.set(0, 2.1, -9.4);
    s1.add(tunnel);

    for (let x = -3.2; x <= 3.2; x += 1.6) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.12, 8, 18), orangeMat);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(x, 2.1, -9.4);
      s1.add(rib);
    }

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 4.2), slateMat);
    bridge.position.set(0, 0.9, -7.2);
    s1.add(bridge);

    // Stage 2: Twin white pressurized geodesic habitat domes + twin gleaming cyan cryo-fuel spheres
    for (const side of [-1, 1]) {
      const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.8, 1.3, 18), slateMat);
      domeBase.position.set(side * 5.8, 0.95, -9.4);
      s2.add(domeBase);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(3.45, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
        ceramicMat
      );
      dome.position.set(side * 5.8, 1.5, -9.4);
      s2.add(dome);

      const band = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.16, 8, 24), orangeMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(side * 5.8, 2.3, -9.4);
      s2.add(band);

      for (let w = 0; w < 4; w++) {
        const wa = (w * Math.PI) / 2 + 0.4;
        const port = new THREE.Mesh(new THREE.CircleGeometry(0.46, 12), warmWindow);
        port.position.set(side * 5.8 + Math.cos(wa) * 3.35, 2.5, -9.4 + Math.sin(wa) * 3.35);
        port.lookAt(side * 5.8 + Math.cos(wa) * 7, 2.5, -9.4 + Math.sin(wa) * 7);
        s2.add(port);
      }

      // Gleaming cyan cryo-fuel sphere flanking pad
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(2.15, 20, 16), cyanGlow);
      sphere.position.set(side * 10.6, 2.65, 2.8);
      s2.add(sphere);

      const cradle = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.15, 8, 24), titaniumMat);
      cradle.rotation.x = Math.PI / 2;
      cradle.position.set(side * 10.6, 2.65, 2.8);
      s2.add(cradle);

      const legPost = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 10), slateMat);
      legPost.position.set(side * 10.6, 0.9, 2.8);
      s2.add(legPost);
    }

    // Stage 3: Rotating deep-space dish & landing beacon ring
    const dish = createRadarDishAssembly(ceramicMat, titaniumMat, orangeMat, cyanGlow, 1.25);
    dish.position.set(0, 3.55, -9.4);
    s3.add(dish);
    dishes.push(dish);

    const padHalo = new THREE.Mesh(new THREE.TorusGeometry(7.0, 0.18, 8, 32), cyanGlow);
    padHalo.rotation.x = Math.PI / 2;
    padHalo.position.y = 1.08;
    s3.add(padHalo);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), cyanGlow);
    beacon.position.set(-5.8, 5.2, -9.4);
    s3.add(beacon);
    beacons.push(beacon);
  }

  // ===========================================================================
  // 3. MARS — MARS RED FOUNDRY
  // ===========================================================================
  else if (planetId === 'mars') {
    radius = 15.5;
    height = 12.8;
    const rustSteelMat = new THREE.MeshStandardMaterial({ color: '#7D3B28', roughness: 0.68, metalness: 0.55 });
    const furnaceGlow = makeGlowMat('#FF6E1A', 2.0);
    const cyanGlow = makeGlowMat(COLOR_CYAN, 1.4);
    const bioGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#B6F7D4',
      transparent: true,
      opacity: 0.36,
      roughness: 0.12,
      metalness: 0.08,
    });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#38B862', roughness: 0.72, flatShading: true });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6E462C', roughness: 0.85 });

    // Stage 0: Heavy rust-steel industrial deck & blast pad
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 11.2, 1.3, 12), rustSteelMat);
    deck.position.y = -0.35;
    s0.add(deck);

    const indWing = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.9, 6.2), slateMat);
    indWing.position.set(0, 0.05, -8.8);
    s0.add(indWing);

    // Stage 1: Ore-refinery framework, dual exhaust stacks & crane tower
    const furnaceFrame = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.5, 4.2, 8), rustSteelMat);
    furnaceFrame.position.set(-5.6, 2.5, -8.8);
    s1.add(furnaceFrame);

    for (const sx of [-7.6, -3.6]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 8.8, 10), titaniumMat);
      stack.position.set(sx, 4.8, -10.8);
      s1.add(stack);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 6, 12), orangeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(sx, 8.6, -10.8);
      s1.add(collar);
    }

    const craneMast = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 7.2, 8), orangeMat);
    craneMast.position.set(9.4, 3.8, 2.2);
    s1.add(craneMast);

    // Stage 2: Glowing orange refinery core + pressurized glass biodome greenhouse with trees inside!
    const coreChamber = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 3.2, 16), furnaceGlow);
    coreChamber.position.set(-5.6, 5.2, -8.8);
    s2.add(coreChamber);

    const coreCap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.6, 8), rustSteelMat);
    coreCap.position.set(-5.6, 7.6, -8.8);
    s2.add(coreCap);

    // Pressurized glass biodome greenhouse at (+5.4, 0.5, -8.8)
    const bioBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.8, 20), ceramicMat);
    bioBase.position.set(5.4, 0.8, -8.8);
    s2.add(bioBase);

    // Green stylized foliage & mini trees flourishing inside the Mars biodome!
    for (const [tx, tz, ts] of [
      [0, 0, 1.15],
      [-1.5, 0.9, 0.85],
      [1.4, -0.7, 0.92],
      [-0.7, -1.5, 0.78],
      [1.3, 1.3, 0.8],
    ]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * ts, 0.2 * ts, 1.1 * ts, 6), trunkMat);
      trunk.position.set(5.4 + tx, 1.45, -8.8 + tz);
      s2.add(trunk);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95 * ts, 0), foliageMat);
      canopy.position.set(5.4 + tx, 2.35 * ts, -8.8 + tz);
      s2.add(canopy);
    }

    const bioDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
      bioGlassMat
    );
    bioDome.position.set(5.4, 1.15, -8.8);
    s2.add(bioDome);

    for (let r = 0; r < 3; r++) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(4.14, 0.1, 6, 24, Math.PI), titaniumMat);
      arch.position.set(5.4, 1.15, -8.8);
      arch.rotation.y = (r * Math.PI) / 3;
      s2.add(arch);
    }

    // Stage 3: Rotating drill crane boom, refinery beacon & pad guide ring
    const craneBoom = new THREE.Group();
    craneBoom.position.set(9.4, 7.4, 2.2);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.55, 0.65), orangeMat);
    arm.position.set(-2.2, 0.3, 0);
    const drill = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.6, 8), titaniumMat);
    drill.rotation.x = Math.PI;
    drill.position.set(-5.2, -1.2, 0);
    craneBoom.add(arm, drill);
    s3.add(craneBoom);
    dishes.push(craneBoom);

    const padGuide = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.2, 8, 32), furnaceGlow);
    padGuide.rotation.x = Math.PI / 2;
    padGuide.position.y = 0.38;
    s3.add(padGuide);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), cyanGlow);
    beacon.position.set(-5.6, 8.7, -8.8);
    s3.add(beacon);
    beacons.push(beacon);
  }

  // ===========================================================================
  // 4. VENUS — VENUS CLOUD AEROSTAT
  // ===========================================================================
  else if (planetId === 'venus') {
    radius = 15.0;
    height = 14.2;
    const goldCeramicMat = new THREE.MeshStandardMaterial({ color: '#E8C574', roughness: 0.32, metalness: 0.45 });
    const amberGlow = makeGlowMat('#FFB838', 1.7);

    // Stage 0: 6 articulated shock-absorber stilts & elevated heat-shielded golden-ceramic deck
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.6, 10), titaniumMat);
      stilt.position.set(Math.cos(a) * 8.4, 1.2, Math.sin(a) * 8.4);
      stilt.rotation.z = Math.cos(a) * 0.24;
      stilt.rotation.x = -Math.sin(a) * 0.24;
      s0.add(stilt);

      const shock = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 8, 14), orangeMat);
      shock.rotation.x = Math.PI / 2;
      shock.position.set(Math.cos(a) * 8.4, 1.6, Math.sin(a) * 8.4);
      s0.add(shock);
    }

    const aeroDeck = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 8.0, 1.15, 24), goldCeramicMat);
    aeroDeck.position.y = 2.6;
    s0.add(aeroDeck);

    // Stage 1: Heat-shielded under-hull & central thermal pylon
    const heatCone = new THREE.Mesh(new THREE.ConeGeometry(7.4, 2.2, 16), darkNavyMat);
    heatCone.rotation.x = Math.PI;
    heatCone.position.y = 1.1;
    s1.add(heatCone);

    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.1, 6.4, 12), slateMat);
    pylon.position.set(0, 6.1, -8.5);
    s1.add(pylon);

    // Stage 2: Radiating gold-fin thermal heat exchangers & shielded habitat pod
    const habPod = new THREE.Mesh(new THREE.SphereGeometry(3.2, 20, 14), goldCeramicMat);
    habPod.scale.set(1.15, 0.78, 1.15);
    habPod.position.set(0, 5.2, -8.5);
    s2.add(habPod);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 2.4), goldMetalMat);
      fin.position.set(Math.cos(a) * 4.4, 5.2, -8.5 + Math.sin(a) * 4.4);
      fin.rotation.y = -a + Math.PI / 2;
      s2.add(fin);
    }

    // Stage 3: Floating upper rotating ring collar & amber storm-sensor spire
    const floatRingGroup = new THREE.Group();
    floatRingGroup.position.set(0, 8.6, -8.5);
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.35, 10, 32), goldMetalMat);
    collarRing.rotation.x = Math.PI / 2;
    const collarGlow = new THREE.Mesh(new THREE.TorusGeometry(4.75, 0.14, 8, 32), amberGlow);
    collarGlow.rotation.x = Math.PI / 2;
    floatRingGroup.add(collarRing, collarGlow);
    s3.add(floatRingGroup);
    rings.push(floatRingGroup);

    const sensorSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 5.2, 10), titaniumMat);
    sensorSpire.position.set(0, 11.2, -8.5);
    s3.add(sensorSpire);

    const stormOrb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), amberGlow);
    stormOrb.position.set(0, 14.0, -8.5);
    s3.add(stormOrb);
    beacons.push(stormOrb);

    const deckRing = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.18, 8, 32), amberGlow);
    deckRing.rotation.x = Math.PI / 2;
    deckRing.position.y = 3.24;
    s3.add(deckRing);
  }

  // ===========================================================================
  // 5. MERCURY — MERCURY SOLAR FORGE
  // ===========================================================================
  else if (planetId === 'mercury') {
    radius = 15.8;
    height = 14.8;
    const plasmaGlow = makeGlowMat('#FFD452', 2.2);
    const mirrorGoldMat = new THREE.MeshStandardMaterial({
      color: '#FFCA45',
      emissive: '#6E4200',
      emissiveIntensity: 0.35,
      metalness: 0.94,
      roughness: 0.12,
    });

    // Stage 0: Heavy dark-titanium hexagonal reactor foundation & pad
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.0, 10.6, 1.2, 6), darkNavyMat);
    pad.position.y = -0.4;
    s0.add(pad);

    const reactorPedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.4, 2.2, 6), slateMat);
    reactorPedestal.position.set(0, 1.1, -9.8);
    s0.add(reactorPedestal);

    // Stage 1: Dark-titanium central reactor tower & mirror collector booms
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, 9.2, 8), darkNavyMat);
    tower.position.set(0, 6.2, -9.8);
    s1.add(tower);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 5.2), titaniumMat);
      boom.position.set(Math.sin(a) * 3.8, 3.0, -9.8 + Math.cos(a) * 3.8);
      boom.rotation.y = a;
      s1.add(boom);
    }

    // Stage 2: 6 angled golden parabolic solar collector mirror petals catching the sun!
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petalPivot = new THREE.Group();
      petalPivot.position.set(Math.sin(a) * 5.8, 3.8, -9.8 + Math.cos(a) * 5.8);
      petalPivot.rotation.y = a;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.8, 0.24), darkNavyMat);
      frame.rotation.x = -0.58;
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.3, 0.12), mirrorGoldMat);
      mirror.rotation.x = -0.58;
      mirror.position.set(0, 0.08, 0.12);
      petalPivot.add(frame, mirror);
      s2.add(petalPivot);
    }

    // Stage 3: Brilliant plasma collector orb + orbiting containment ring + pad guide
    const plasmaOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 2), plasmaGlow);
    plasmaOrb.position.set(0, 12.6, -9.8);
    s3.add(plasmaOrb);
    beacons.push(plasmaOrb);

    const containRing = new THREE.Group();
    containRing.position.set(0, 12.6, -9.8);
    const c1 = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.16, 8, 28), goldMetalMat);
    const c2 = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.12, 8, 28), plasmaGlow);
    c2.rotation.x = Math.PI / 2;
    containRing.add(c1, c2);
    s3.add(containRing);
    rings.push(containRing);

    const padHalo = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.2, 8, 6), plasmaGlow);
    padHalo.rotation.x = Math.PI / 2;
    padHalo.position.y = 0.28;
    s3.add(padHalo);
  }

  // ===========================================================================
  // 6. TITAN — TITAN DEEP-SPACE CITADEL
  // ===========================================================================
  else {
    radius = 16.0;
    height = 17.5;
    const emeraldGlow = makeGlowMat(COLOR_EMERALD, 1.85);
    const cyanGlow = makeGlowMat(COLOR_CYAN, 1.75);

    // Stage 0: Deep-navy cryo-foundation pad & anchor pylons
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 11.0, 1.2, 12), darkNavyMat);
    pad.position.y = -0.4;
    s0.add(pad);

    const citadelBase = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.6, 2.0, 8), darkNavyMat);
    citadelBase.position.set(0, 0.9, -10.2);
    s0.add(citadelBase);

    // Stage 1: Sleek futuristic dark-navy & titanium cryo-spire shaft
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.2, 12.4, 8), darkNavyMat);
    spire.position.set(0, 7.6, -10.2);
    s1.add(spire);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.8, 1.6), titaniumMat);
      buttress.position.set(Math.sin(a) * 2.5, 4.8, -10.2 + Math.cos(a) * 2.5);
      buttress.rotation.y = a;
      buttress.rotation.x = -0.18;
      s1.add(buttress);
    }

    // Stage 2: 4 Glowing emerald cryogenic storage pods & observation crown
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(1.15, 2.2, 8, 14), slateMat);
      pod.position.set(Math.sin(a) * 4.4, 2.8, -10.2 + Math.cos(a) * 4.4);
      s2.add(pod);

      const podBand = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.14, 8, 18), emeraldGlow);
      podBand.rotation.x = Math.PI / 2;
      podBand.position.set(Math.sin(a) * 4.4, 2.8, -10.2 + Math.cos(a) * 4.4);
      s2.add(podBand);
    }

    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(2.0, 0), slateMat);
    crown.scale.set(1.0, 1.5, 1.0);
    crown.position.set(0, 14.4, -10.2);
    s2.add(crown);

    // Stage 3: Two counter-rotating glowing cyan-emerald warp rings & towering beacon spire!
    const warpOuter = new THREE.Group();
    warpOuter.position.set(0, 9.6, -10.2);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.24, 10, 36), cyanGlow);
    ring1.rotation.x = Math.PI * 0.42;
    warpOuter.add(ring1);
    s3.add(warpOuter);
    rings.push(warpOuter);

    const warpInner = new THREE.Group();
    warpInner.position.set(0, 9.6, -10.2);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.22, 10, 36), emeraldGlow);
    ring2.rotation.x = -Math.PI * 0.38;
    ring2.rotation.y = Math.PI * 0.25;
    warpInner.add(ring2);
    s3.add(warpInner);
    rings.push(warpInner);

    const topSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 2.8, 8), titaniumMat);
    topSpire.position.set(0, 16.4, -10.2);
    s3.add(topSpire);

    const topOrb = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), emeraldGlow);
    topOrb.position.set(0, 17.8, -10.2);
    s3.add(topOrb);
    beacons.push(topOrb);

    const padHalo = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.22, 8, 32), emeraldGlow);
    padHalo.rotation.x = Math.PI / 2;
    padHalo.position.y = 0.28;
    s3.add(padHalo);
  }

  // Optional vertical Orbital Sky Beacon Beam so built stations are visible from space & across craters
  let skyBeaconOuterMat: THREE.MeshBasicMaterial | null = null;
  let skyBeaconInnerMat: THREE.MeshBasicMaterial | null = null;
  if (options?.showSkyBeacon) {
    const beaconPalette: Record<PlanetId, string> = {
      earth: '#4EC5FF',
      moon: '#2CE6FF',
      mars: '#FF7A4D',
      venus: '#FFB84D',
      mercury: '#FFD972',
      titan: '#38E59B',
    };
    const beamColor = beaconPalette[planetId];
    const beamHeight = 96;
    skyBeaconOuterMat = new THREE.MeshBasicMaterial({
      color: beamColor,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    skyBeaconInnerMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 1.35, beamHeight, 12, 1, true),
      skyBeaconOuterMat
    );
    outerBeam.position.set(0, beamHeight * 0.5 + 1.0, 0);
    const innerBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.35, beamHeight, 8, 1, true),
      skyBeaconInnerMat
    );
    innerBeam.position.set(0, beamHeight * 0.5 + 1.0, 0);
    s3.add(outerBeam, innerBeam);
  }

  const stageGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [s0, s1, s2, s3];

  const setBuildProgress = (progress: number): void => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const intervals: Array<[number, number]> = [
      [0.0, 0.25],
      [0.25, 0.55],
      [0.55, 0.85],
      [0.85, 1.0],
    ];

    for (let i = 0; i < 4; i++) {
      const [start, end] = intervals[i];
      const raw = THREE.MathUtils.clamp((p - start) / Math.max(end - start, 0.001), 0, 1);
      const eased = easeOutBack(raw);
      const stg = stageGroups[i];
      stg.visible = raw > 0.004;
      if (stg.visible) {
        const xz = 0.45 + 0.55 * eased;
        stg.scale.set(xz, Math.max(0.04, eased), xz);
      }
    }
  };

  const update = (elapsedTime: number, dt: number): void => {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    for (let i = 0; i < dishes.length; i++) {
      dishes[i].rotation.y += (0.48 + i * 0.12) * safeDt;
    }
    for (let i = 0; i < rings.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      rings[i].rotation.y += dir * (0.72 + i * 0.22) * safeDt;
      if (planetId === 'titan') {
        rings[i].rotation.z += dir * 0.35 * safeDt;
      }
    }
    for (let i = 0; i < beacons.length; i++) {
      const pulse = 0.92 + 0.16 * Math.sin(elapsedTime * 4.2 + i * 1.1);
      beacons[i].scale.setScalar(pulse);
    }
    for (let i = 0; i < glowMats.length; i++) {
      glowMats[i].emissiveIntensity = 1.25 + 0.38 * Math.sin(elapsedTime * 3.1 + i * 0.9);
    }
    if (skyBeaconOuterMat && skyBeaconInnerMat) {
      const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 2.4);
      skyBeaconOuterMat.opacity = 0.1 + 0.07 * wave;
      skyBeaconInnerMat.opacity = 0.2 + 0.12 * wave;
    }
  };

  setBuildProgress(1.0);

  return {
    group,
    stageGroups,
    animatedParts: { dishes, rings, beacons, glowMats },
    radius,
    height,
    update,
    setBuildProgress,
    dispose: () => disposeTree(group),
  };
}
