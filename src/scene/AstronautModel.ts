import * as THREE from 'three';
import { getOutfitById, getSizeById, type OutfitAccessory, type OutfitId, type PilotProfile } from '../data/outfits';
import type { EmoteId, EvaState, Vec3Tuple } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_SLATE = '#1F2A44';
const COLOR_TITANIUM = '#9AA7BA';
const COLOR_GOLD = '#FFB020';
const COLOR_CYAN = '#2CE6FF';
const COLOR_MINT = '#38E59B';

function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!geos.has(obj.geometry)) {
        geos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mList) {
        if (!mats.has(m)) {
          mats.add(m);
          m.dispose();
        }
      }
    }
  });
}

function makeTube(
  pts: THREE.Vector3[],
  radius: number,
  mat: THREE.Material,
  tubularSegments = 14,
  radialSegments = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
  return new THREE.Mesh(geo, mat);
}

interface BuiltAccessory {
  group: THREE.Group;
  spinTarget?: THREE.Object3D;
  bounceTargets?: THREE.Object3D[];
}

/**
 * Builds crisp, unmistakable low-poly Pixar-meets-Outer-Wilds 3D helmet accessories
 * mounted in `headGroup` local space (helmet sphere radius = 0.41, visor faces +Z).
 */
function buildHelmetAccessory(accessory: OutfitAccessory, suitHex: string, accentHex: string): BuiltAccessory {
  const group = new THREE.Group();

  if (accessory === 'none') {
    return { group };
  }

  switch (accessory) {
    case 'crown': {
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#FFD23F',
        emissive: '#6B4300',
        emissiveIntensity: 0.25,
        metalness: 0.88,
        roughness: 0.2,
      });
      const rubyMat = new THREE.MeshStandardMaterial({
        color: '#FF2D55',
        emissive: '#FF2D55',
        emissiveIntensity: 0.8,
        roughness: 0.15,
      });
      const gemCyanMat = new THREE.MeshStandardMaterial({
        color: COLOR_CYAN,
        emissive: COLOR_CYAN,
        emissiveIntensity: 0.85,
        roughness: 0.15,
      });

      const crown = new THREE.Group();
      crown.position.set(0, 0.37, 0);
      group.add(crown);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.14, 16, 1, true), goldMat);
      band.position.y = 0.06;
      crown.add(band);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.025, 8, 20), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.01;
      crown.add(rim);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const px = Math.sin(ang) * 0.225;
        const pz = Math.cos(ang) * 0.225;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 5), goldMat);
        spike.position.set(px, 0.20, pz);
        crown.add(spike);

        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), i % 2 === 0 ? rubyMat : gemCyanMat);
        orb.position.set(px * 1.03, 0.31, pz * 1.03);
        crown.add(orb);
      }
      return { group };
    }

    case 'banana_stem': {
      const stemMat = new THREE.MeshStandardMaterial({ color: '#6E4B26', roughness: 0.82 });
      const tipMat = new THREE.MeshStandardMaterial({ color: '#3E2A14', roughness: 0.88 });
      const leafMat = new THREE.MeshStandardMaterial({ color: '#58C446', roughness: 0.55 });

      const stem = makeTube(
        [
          new THREE.Vector3(0, 0.36, 0.02),
          new THREE.Vector3(0, 0.50, -0.02),
          new THREE.Vector3(0.03, 0.62, -0.10),
        ],
        0.048,
        stemMat,
        12,
        8
      );
      group.add(stem);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.04, 8), tipMat);
      cap.position.set(0.03, 0.63, -0.105);
      cap.rotation.x = -0.55;
      group.add(cap);

      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), leafMat);
      leaf.scale.set(1.45, 0.22, 0.65);
      leaf.position.set(0.14, 0.44, 0.02);
      leaf.rotation.set(0.15, -0.25, 0.35);
      group.add(leaf);
      return { group };
    }

    case 'duck_bill': {
      const billMat = new THREE.MeshStandardMaterial({
        color: '#FF8A18',
        roughness: 0.35,
        metalness: 0.05,
      });
      const tuftMat = new THREE.MeshStandardMaterial({
        color: '#FFE042',
        roughness: 0.6,
      });

      const upperBill = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), billMat);
      upperBill.scale.set(1.18, 0.42, 1.55);
      upperBill.position.set(0, -0.09, 0.45);
      upperBill.rotation.x = 0.08;
      group.add(upperBill);

      const lowerBill = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), billMat);
      lowerBill.scale.set(1.02, 0.30, 1.25);
      lowerBill.position.set(0, -0.16, 0.42);
      lowerBill.rotation.x = 0.14;
      group.add(lowerBill);

      for (const [tx, ty, tz, rz] of [
        [0, 0.44, 0.04, 0],
        [-0.07, 0.42, 0.01, 0.38],
        [0.07, 0.42, 0.01, -0.38],
      ]) {
        const feather = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 7), tuftMat);
        feather.position.set(tx, ty, tz);
        feather.rotation.z = rz;
        group.add(feather);
      }
      return { group };
    }

    case 'mohawk': {
      const magentaMat = new THREE.MeshStandardMaterial({
        color: '#FF2E97',
        emissive: '#FF2E97',
        emissiveIntensity: 1.15,
        roughness: 0.22,
        flatShading: true,
      });
      const cyanMat = new THREE.MeshStandardMaterial({
        color: COLOR_CYAN,
        emissive: COLOR_CYAN,
        emissiveIntensity: 1.15,
        roughness: 0.22,
        flatShading: true,
      });

      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const ang = -0.58 + t * 1.48;
        const finH = 0.22 + Math.sin(t * Math.PI) * 0.15;
        const fin = new THREE.Mesh(
          new THREE.ConeGeometry(0.068, finH, 4),
          i % 2 === 0 ? magentaMat : cyanMat
        );
        fin.scale.set(0.45, 1.0, 1.35);
        const r = 0.40 + finH * 0.42;
        fin.position.set(0, Math.cos(ang) * r, Math.sin(ang) * -r);
        fin.rotation.x = -ang;
        group.add(fin);
      }
      return { group };
    }

    case 'cat_ears': {
      const outerMat = new THREE.MeshStandardMaterial({
        color: suitHex,
        roughness: 0.42,
        metalness: 0.12,
        flatShading: true,
      });
      const innerMat = new THREE.MeshStandardMaterial({
        color: '#FF7EB6',
        emissive: '#6B1C42',
        emissiveIntensity: 0.25,
        roughness: 0.5,
      });

      for (const side of [-1, 1]) {
        const earGrp = new THREE.Group();
        earGrp.position.set(side * 0.24, 0.36, 0.03);
        earGrp.rotation.set(0.12, side * -0.18, side * -0.34);

        const outer = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.28, 3), outerMat);
        outer.rotation.y = Math.PI;
        earGrp.add(outer);

        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.18, 3), innerMat);
        inner.rotation.y = Math.PI;
        inner.position.set(0, -0.02, 0.048);
        earGrp.add(inner);

        group.add(earGrp);
      }
      return { group };
    }

    case 'frog_eyes': {
      const lidMat = new THREE.MeshStandardMaterial({ color: '#46B849', roughness: 0.48 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF9F4', roughness: 0.25 });
      const pupilMat = new THREE.MeshStandardMaterial({ color: '#0C111D', roughness: 0.12, metalness: 0.2 });

      for (const side of [-1, 1]) {
        const eyeGrp = new THREE.Group();
        eyeGrp.position.set(side * 0.18, 0.39, 0.14);

        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12), lidMat);
        eyeGrp.add(dome);

        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), whiteMat);
        eyeball.position.set(0, 0.01, 0.055);
        eyeGrp.add(eyeball);

        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), pupilMat);
        pupil.position.set(side * 0.015, 0.015, 0.142);
        eyeGrp.add(pupil);

        group.add(eyeGrp);
      }
      return { group };
    }

    case 'top_hat': {
      const hatMat = new THREE.MeshStandardMaterial({ color: '#141722', roughness: 0.24, metalness: 0.28 });
      const ribbonMat = new THREE.MeshStandardMaterial({ color: '#DC2638', roughness: 0.4 });
      const buckleMat = new THREE.MeshStandardMaterial({ color: COLOR_GOLD, metalness: 0.85, roughness: 0.2 });

      const hat = new THREE.Group();
      hat.position.set(0, 0.37, -0.02);
      hat.rotation.x = -0.08;
      group.add(hat);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.036, 22), hatMat);
      hat.add(brim);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.44, 20), hatMat);
      crown.position.y = 0.23;
      hat.add(crown);

      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.228, 0.09, 20), ribbonMat);
      ribbon.position.y = 0.065;
      hat.add(ribbon);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.03), buckleMat);
      buckle.position.set(0, 0.065, 0.235);
      hat.add(buckle);
      return { group };
    }

    case 'pirate_hat': {
      const leatherMat = new THREE.MeshStandardMaterial({ color: '#1C1821', roughness: 0.62, metalness: 0.14 });
      const goldTrimMat = new THREE.MeshStandardMaterial({ color: COLOR_GOLD, roughness: 0.3, metalness: 0.82 });
      const skullMat = new THREE.MeshBasicMaterial({ color: COLOR_CERAMIC });

      const hat = new THREE.Group();
      hat.position.set(0, 0.36, 0.01);
      hat.rotation.x = -0.05;
      group.add(hat);

      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.36, 0.16, 3), leatherMat);
      brim.rotation.y = Math.PI;
      brim.position.y = 0.08;
      hat.add(brim);

      const goldRim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.022, 6, 3), goldTrimMat);
      goldRim.rotation.x = Math.PI / 2;
      goldRim.rotation.z = Math.PI;
      goldRim.position.y = 0.16;
      hat.add(goldRim);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), leatherMat);
      dome.position.y = 0.05;
      hat.add(dome);

      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skullMat);
      skull.position.set(0, 0.13, 0.27);
      hat.add(skull);

      for (const rz of [0.7, -0.7]) {
        const bone = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.018), skullMat);
        bone.position.set(0, 0.08, 0.265);
        bone.rotation.z = rz;
        hat.add(bone);
      }
      return { group };
    }

    case 'knight_plume': {
      const goldMat = new THREE.MeshStandardMaterial({ color: '#F4BE3B', metalness: 0.85, roughness: 0.22 });
      const crimsonMat = new THREE.MeshStandardMaterial({
        color: '#D92434',
        emissive: '#4A0810',
        emissiveIntensity: 0.25,
        roughness: 0.52,
      });

      const ridge = makeTube(
        [
          new THREE.Vector3(0, 0.34, 0.25),
          new THREE.Vector3(0, 0.45, 0.02),
          new THREE.Vector3(0, 0.34, -0.26),
        ],
        0.04,
        goldMat,
        14,
        8
      );
      group.add(ridge);

      const plumePts = [
        new THREE.Vector3(0, 0.46, 0.20),
        new THREE.Vector3(0, 0.59, 0.0),
        new THREE.Vector3(0, 0.54, -0.26),
        new THREE.Vector3(0, 0.30, -0.45),
        new THREE.Vector3(0, 0.05, -0.52),
      ];
      const mainPlume = makeTube(plumePts, 0.085, crimsonMat, 18, 10);
      group.add(mainPlume);

      const goldTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), goldMat);
      goldTip.position.set(0, 0.04, -0.52);
      group.add(goldTip);
      return { group };
    }

    case 'disco_orb': {
      const stalkMat = new THREE.MeshStandardMaterial({ color: COLOR_TITANIUM, metalness: 0.88, roughness: 0.2 });
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.24, 8), stalkMat);
      stalk.position.set(0, 0.48, 0);
      group.add(stalk);

      const orbGroup = new THREE.Group();
      orbGroup.position.set(0, 0.66, 0);
      group.add(orbGroup);

      const mirrorMat = new THREE.MeshStandardMaterial({
        color: '#F0F6FF',
        emissive: '#385898',
        emissiveIntensity: 0.45,
        metalness: 0.96,
        roughness: 0.08,
        flatShading: true,
      });
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.165, 1), mirrorMat);
      orbGroup.add(orb);

      const gemColors = ['#FF3B9A', '#2CE6FF', '#FFD93D', '#38E59B', '#B06BFF', '#FF6A2A'];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const tileMat = new THREE.MeshBasicMaterial({ color: gemColors[i] });
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), tileMat);
        tile.position.set(Math.sin(ang) * 0.16, (i % 2 === 0 ? 1 : -1) * 0.04, Math.cos(ang) * 0.16);
        tile.rotation.y = ang;
        orbGroup.add(tile);
      }

      return { group, spinTarget: orbGroup };
    }

    case 'nightcap': {
      const clothMat = new THREE.MeshStandardMaterial({ color: '#7D8CF8', roughness: 0.78 });
      const cuffMat = new THREE.MeshStandardMaterial({ color: '#F7F5EE', roughness: 0.86 });
      const starMat = new THREE.MeshBasicMaterial({ color: '#FFE066' });

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 10, 22), cuffMat);
      cuff.rotation.x = Math.PI / 2 + 0.12;
      cuff.position.set(0, 0.28, -0.02);
      group.add(cuff);

      const capSegments: Array<[number, number, number, number]> = [
        [0, 0.38, -0.04, 0.27],
        [0.03, 0.48, -0.14, 0.21],
        [0.09, 0.50, -0.28, 0.15],
        [0.16, 0.42, -0.40, 0.10],
        [0.21, 0.28, -0.47, 0.065],
      ];
      for (const [cx, cy, cz, cr] of capSegments) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(cr, 12, 10), clothMat);
        seg.position.set(cx, cy, cz);
        group.add(seg);
      }

      const pom = new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 1), cuffMat);
      pom.position.set(0.24, 0.20, -0.50);
      group.add(pom);

      const miniStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), starMat);
      miniStar.position.set(-0.14, 0.42, 0.18);
      group.add(miniStar);
      return { group };
    }

    case 'chef_hat': {
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#FAF8F4', roughness: 0.72 });
      const trimMat = new THREE.MeshStandardMaterial({ color: '#E2DDD2', roughness: 0.78 });

      const toque = new THREE.Group();
      toque.position.set(0, 0.36, -0.02);
      group.add(toque);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.18, 18), trimMat);
      band.position.y = 0.08;
      toque.add(band);

      const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), whiteMat);
      centerPuff.position.set(0, 0.32, 0);
      toque.add(centerPuff);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), whiteMat);
        puff.position.set(Math.sin(ang) * 0.17, 0.29 + (i % 2) * 0.03, Math.cos(ang) * 0.17);
        toque.add(puff);
      }
      return { group };
    }

    case 'viking_horns': {
      const ivoryMat = new THREE.MeshStandardMaterial({ color: '#F3EAD4', roughness: 0.44, metalness: 0.06 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#586274', roughness: 0.38, metalness: 0.8 });

      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 14), ironMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(side * 0.37, 0.19, 0.02);
        group.add(ring);

        const horn = makeTube(
          [
            new THREE.Vector3(side * 0.36, 0.19, 0.02),
            new THREE.Vector3(side * 0.54, 0.27, 0.06),
            new THREE.Vector3(side * 0.62, 0.46, 0.10),
            new THREE.Vector3(side * 0.54, 0.64, 0.12),
          ],
          0.058,
          ivoryMat,
          14,
          8
        );
        group.add(horn);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.14, 8), ivoryMat);
        tip.position.set(side * 0.51, 0.68, 0.125);
        tip.rotation.z = side * 0.45;
        group.add(tip);
      }
      return { group };
    }

    case 'flamingo_crest': {
      const pinkMat = new THREE.MeshStandardMaterial({
        color: '#FF4F9E',
        emissive: '#5E0E35',
        emissiveIntensity: 0.28,
        roughness: 0.38,
      });
      const coralMat = new THREE.MeshStandardMaterial({ color: '#FF86BA', roughness: 0.45 });

      for (let i = 0; i < 4; i++) {
        const feather = makeTube(
          [
            new THREE.Vector3(0, 0.38, 0.18 - i * 0.09),
            new THREE.Vector3(0, 0.54 - i * 0.03, 0.02 - i * 0.12),
            new THREE.Vector3(0, 0.46 - i * 0.05, -0.26 - i * 0.09),
          ],
          0.045 - i * 0.005,
          i % 2 === 0 ? pinkMat : coralMat,
          12,
          8
        );
        group.add(feather);
      }

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 5), coralMat);
        wing.position.set(side * 0.42, 0.08, -0.05);
        wing.rotation.set(-Math.PI * 0.42, 0, side * -0.45);
        group.add(wing);
      }
      return { group };
    }

    case 'hazmat_filter': {
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#1A202E', roughness: 0.48, metalness: 0.45 });
      const hazardMat = new THREE.MeshStandardMaterial({ color: '#FFD020', roughness: 0.38, metalness: 0.15 });
      const metalMat = new THREE.MeshStandardMaterial({ color: COLOR_TITANIUM, roughness: 0.32, metalness: 0.8 });

      for (const side of [-1, 1]) {
        const canister = new THREE.Group();
        canister.position.set(side * 0.24, -0.14, 0.33);
        canister.rotation.set(0.28, side * 0.42, 0);

        const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.10, 0.14, 14), bodyMat);
        drum.rotation.x = Math.PI / 2;
        canister.add(drum);

        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.045, 14), hazardMat);
        band.rotation.x = Math.PI / 2;
        band.position.z = 0.02;
        canister.add(band);

        const grate = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 8, 14), metalMat);
        grate.position.z = 0.072;
        canister.add(grate);

        group.add(canister);
      }

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.08), bodyMat);
      bridge.position.set(0, -0.15, 0.38);
      group.add(bridge);
      return { group };
    }

    case 'yeti_horns': {
      const iceMat = new THREE.MeshStandardMaterial({
        color: '#9BE8FF',
        emissive: '#1C5B7A',
        emissiveIntensity: 0.32,
        roughness: 0.22,
        metalness: 0.25,
      });
      const furMat = new THREE.MeshStandardMaterial({ color: '#F6FAFF', roughness: 0.88, flatShading: true });

      for (const side of [-1, 1]) {
        const horn = makeTube(
          [
            new THREE.Vector3(side * 0.33, 0.22, 0.05),
            new THREE.Vector3(side * 0.50, 0.20, 0.12),
            new THREE.Vector3(side * 0.58, 0.34, 0.18),
            new THREE.Vector3(side * 0.50, 0.50, 0.22),
          ],
          0.072,
          iceMat,
          14,
          8
        );
        group.add(horn);
      }

      for (const [fx, fy, fz, fs] of [
        [0, 0.27, 0.34, 0.11],
        [-0.13, 0.25, 0.32, 0.095],
        [0.13, 0.25, 0.32, 0.095],
      ]) {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(fs, 0), furMat);
        tuft.scale.set(1.2, 0.75, 0.8);
        tuft.position.set(fx, fy, fz);
        group.add(tuft);
      }
      return { group };
    }

    case 'samurai_crest': {
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#FFB822',
        emissive: '#5A3600',
        emissiveIntensity: 0.28,
        metalness: 0.9,
        roughness: 0.18,
      });
      const redSunMat = new THREE.MeshStandardMaterial({
        color: '#E02838',
        emissive: '#780E18',
        emissiveIntensity: 0.35,
        roughness: 0.3,
      });
      const kabutoMat = new THREE.MeshStandardMaterial({ color: '#1B2234', roughness: 0.35, metalness: 0.65 });

      const crestGroup = new THREE.Group();
      crestGroup.position.set(0, 0.34, 0.30);
      crestGroup.rotation.x = -0.18;
      group.add(crestGroup);

      const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.036, 8, 22, Math.PI * 1.18), goldMat);
      crescent.rotation.z = Math.PI * 0.91;
      crescent.position.y = 0.22;
      crestGroup.add(crescent);

      const sunOrb = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 16), redSunMat);
      sunOrb.rotation.x = Math.PI / 2;
      sunOrb.position.set(0, 0.02, 0.02);
      crestGroup.add(sunOrb);

      for (const side of [-1, 1]) {
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.24), kabutoMat);
        flap.position.set(side * 0.41, -0.05, -0.06);
        flap.rotation.z = side * -0.28;
        group.add(flap);
      }
      return { group };
    }

    case 'alien_antennae': {
      const stalkMat = new THREE.MeshStandardMaterial({ color: '#3AD84E', roughness: 0.42 });
      const orbMat = new THREE.MeshStandardMaterial({
        color: '#A8FF3E',
        emissive: '#72FF26',
        emissiveIntensity: 1.25,
        roughness: 0.18,
      });

      const bounceTargets: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.16, 0.37, 0.04);

        const stalk = makeTube(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(side * 0.08, 0.16, 0.02),
            new THREE.Vector3(side * 0.16, 0.30, 0.05),
          ],
          0.024,
          stalkMat,
          10,
          7
        );
        pivot.add(stalk);

        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), orbMat);
        orb.position.set(side * 0.16, 0.32, 0.05);
        pivot.add(orb);

        group.add(pivot);
        bounceTargets.push(pivot);
      }
      return { group, bounceTargets };
    }

    case 'stealth_fins': {
      const stealthMat = new THREE.MeshStandardMaterial({
        color: '#161E2E',
        roughness: 0.32,
        metalness: 0.78,
        flatShading: true,
      });
      const edgeMat = new THREE.MeshBasicMaterial({ color: accentHex || COLOR_CYAN });

      for (const side of [-1, 1]) {
        const finGrp = new THREE.Group();
        finGrp.position.set(side * 0.36, 0.16, -0.06);
        finGrp.rotation.set(-0.35, side * 0.14, side * -0.42);

        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.22), stealthMat);
        fin.position.set(0, 0.12, -0.06);
        finGrp.add(fin);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.028), edgeMat);
        trim.position.set(0, 0.12, 0.048);
        finGrp.add(trim);

        group.add(finGrp);
      }

      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.36), stealthMat);
      spine.position.set(0, 0.43, -0.10);
      spine.rotation.x = -0.22;
      group.add(spine);
      return { group };
    }
  }
}

interface FireworkSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
}

export class AstronautModel {
  public readonly group: THREE.Group;

  private readonly scaleRoot: THREE.Group;
  private readonly bodyRig: THREE.Group;
  private readonly torsoGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly accessoryMount: THREE.Group;
  private readonly defaultAntennaGroup: THREE.Group;

  // Expressive Pixar face inside semi-translucent visor
  private readonly faceSkinMat: THREE.MeshStandardMaterial;
  private readonly leftEye: THREE.Group;
  private readonly rightEye: THREE.Group;
  private readonly leftBrow: THREE.Mesh;
  private readonly rightBrow: THREE.Mesh;

  // Articulated 2-segment arms & right peace-sign fingers
  private readonly leftUpperArm: THREE.Group;
  private readonly leftForearm: THREE.Group;
  private readonly rightUpperArm: THREE.Group;
  private readonly rightForearm: THREE.Group;
  private readonly rightHandGroup: THREE.Group;
  private readonly rightCurledFingers: THREE.Group;
  private readonly rightPeaceIndex: THREE.Mesh;
  private readonly rightPeaceMiddle: THREE.Mesh;
  private readonly scannerGroup: THREE.Group;

  // Articulated 2-segment legs & boots
  private readonly leftThigh: THREE.Group;
  private readonly leftShin: THREE.Group;
  private readonly leftBoot: THREE.Group;
  private readonly rightThigh: THREE.Group;
  private readonly rightShin: THREE.Group;
  private readonly rightBoot: THREE.Group;

  // Dynamic PBR outfit materials
  private readonly suitMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly visorMat: THREE.MeshStandardMaterial;
  private readonly jetpackMat: THREE.MeshStandardMaterial;
  private readonly jetFlameOuterMat: THREE.MeshBasicMaterial;
  private readonly jetFlameInnerMat: THREE.MeshBasicMaterial;

  // Jetpack flames
  private readonly jetPlumeLeft: THREE.Group;
  private readonly jetPlumeRight: THREE.Group;
  private readonly jetLight: THREE.PointLight;

  // Handheld mining scanner + active cyan beam cone
  private readonly scannerBeamGroup: THREE.Group;
  private readonly scannerBeamMat: THREE.MeshBasicMaterial;
  private readonly scannerRing: THREE.Mesh;
  private readonly scannerLensMat: THREE.MeshBasicMaterial;

  // Chest LCU status lights
  private readonly lcuCyanMat: THREE.MeshBasicMaterial;
  private readonly lcuMintMat: THREE.MeshBasicMaterial;
  private readonly lcuAmberMat: THREE.MeshBasicMaterial;

  // Emote 3D VFX (Peace/Moonwalk sparkles + Flex Jetpack Fireworks!)
  private readonly emoteSparkleGroup: THREE.Group;
  private readonly emoteSparkles: THREE.Mesh[] = [];
  private readonly fireworkGroup: THREE.Group;
  private readonly fireworkSparks: FireworkSpark[] = [];

  // Active outfit / size profile cache & animated accessory refs
  private appliedProfileKey = '';
  private currentScaleY = 1.0;
  private accessorySpinTarget: THREE.Object3D | null = null;
  private accessoryBounceTargets: THREE.Object3D[] = [];

  // Animation & spherical alignment state
  private walkPhase = 0;
  private smoothYaw = 0;
  private hasInitYaw = false;

  // Reusable scratch math objects
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpPlanetPos = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpRef = new THREE.Vector3();
  private readonly tmpEast = new THREE.Vector3();
  private readonly tmpNorth = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpBasisX = new THREE.Vector3();
  private readonly tmpBasisMat = new THREE.Matrix4();
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.group = new THREE.Group();
    // Scale root anchored precisely at y = 0 (boot tread soles) so all 5 sizes stand flush on ground!
    this.scaleRoot = new THREE.Group();
    this.group.add(this.scaleRoot);

    this.bodyRig = new THREE.Group();
    this.scaleRoot.add(this.bodyRig);

    this.suitMat = new THREE.MeshStandardMaterial({
      color: COLOR_CERAMIC,
      roughness: 0.38,
      metalness: 0.1,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.34,
      metalness: 0.12,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.36,
      metalness: 0.18,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: COLOR_SLATE,
      roughness: 0.54,
      metalness: 0.35,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#131824',
      roughness: 0.85,
      metalness: 0.08,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: COLOR_TITANIUM,
      roughness: 0.3,
      metalness: 0.82,
    });
    this.jetpackMat = new THREE.MeshStandardMaterial({
      color: COLOR_TITANIUM,
      roughness: 0.32,
      metalness: 0.65,
    });
    // Semi-translucent tinted reflective curved visor revealing expressive face inside!
    this.visorMat = new THREE.MeshStandardMaterial({
      color: COLOR_GOLD,
      emissive: '#6B3D00',
      emissiveIntensity: 0.32,
      metalness: 0.82,
      roughness: 0.12,
      transparent: true,
      opacity: 0.58,
    });
    this.faceSkinMat = new THREE.MeshStandardMaterial({
      color: '#F5C7A5',
      roughness: 0.62,
      metalness: 0.02,
    });

    // =========================================================================
    // 1. SCULPTED, ORGANIC CONTOURED TORSO & WAIST UTILITY BELT (y = 0.72..1.38)
    // =========================================================================
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 0.76;
    this.bodyRig.add(this.torsoGroup);

    // Tapered athletic torso silhouette via LatheGeometry (hips -> waist -> ribcage -> shoulders)
    const torsoPts = [
      new THREE.Vector2(0.01, -0.06),
      new THREE.Vector2(0.24, -0.02),
      new THREE.Vector2(0.255, 0.08),
      new THREE.Vector2(0.24, 0.18),
      new THREE.Vector2(0.295, 0.36),
      new THREE.Vector2(0.315, 0.49),
      new THREE.Vector2(0.265, 0.58),
      new THREE.Vector2(0.18, 0.62),
      new THREE.Vector2(0.01, 0.63),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 24), this.suitMat);
    torsoMesh.scale.set(1.12, 1.0, 0.86);
    this.torsoGroup.add(torsoMesh);

    // Sculpted armored chestplate contour across upper chest
    const chestPlate = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), this.suitMat);
    chestPlate.scale.set(1.14, 0.74, 0.68);
    chestPlate.position.set(0, 0.40, 0.10);
    this.torsoGroup.add(chestPlate);

    // Collarbone neck ring with metallic latch bolts
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.05, 10, 22), this.trimMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = 0.60;
    this.torsoGroup.add(collarRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8), titaniumMat);
      bolt.position.set(Math.cos(a) * 0.255, 0.62, Math.sin(a) * 0.255);
      this.torsoGroup.add(bolt);
    }

    // Contoured waist belt with utility pouches & metallic buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.295, 0.11, 22), this.trimMat);
    belt.scale.set(1.1, 1.0, 0.88);
    belt.position.y = 0.05;
    this.torsoGroup.add(belt);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.075), titaniumMat);
    buckle.position.set(0, 0.05, 0.255);
    this.torsoGroup.add(buckle);

    for (const side of [-1, 1]) {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.09), slateMat);
      pouch.position.set(side * 0.27, 0.04, 0.08);
      pouch.rotation.y = side * 0.4;
      this.torsoGroup.add(pouch);

      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.045, 0.096), this.accentMat);
      flap.position.set(side * 0.27, 0.09, 0.08);
      flap.rotation.y = side * 0.4;
      this.torsoGroup.add(flap);
    }

    // Angled Chest Life-Support Panel (LCU) with glowing micro-LEDs & O2 gauge
    const lcuGroup = new THREE.Group();
    lcuGroup.position.set(0, 0.34, 0.265);
    lcuGroup.rotation.x = -0.14;
    this.torsoGroup.add(lcuGroup);

    const lcuBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.11), slateMat);
    lcuGroup.add(lcuBox);

    const lcuCap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.032, 0.12), this.accentMat);
    lcuCap.position.y = 0.11;
    lcuGroup.add(lcuCap);

    this.lcuCyanMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    this.lcuMintMat = new THREE.MeshBasicMaterial({ color: COLOR_MINT });
    this.lcuAmberMat = new THREE.MeshBasicMaterial({ color: COLOR_GOLD });

    const led1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.036, 0.02), this.lcuCyanMat);
    led1.position.set(-0.08, 0.04, 0.056);
    const led2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.036, 0.02), this.lcuMintMat);
    led2.position.set(-0.015, 0.04, 0.056);
    const led3 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.036, 0.02), this.lcuAmberMat);
    led3.position.set(0.05, 0.04, 0.056);
    const o2Dial = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 12), titaniumMat);
    o2Dial.rotation.x = Math.PI / 2;
    o2Dial.position.set(0.095, -0.045, 0.056);
    const o2Face = new THREE.Mesh(new THREE.CircleGeometry(0.028, 12), this.lcuCyanMat);
    o2Face.position.set(0.095, -0.045, 0.068);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.058, 0.015), this.lcuMintMat);
    screen.position.set(-0.04, -0.045, 0.056);
    lcuGroup.add(led1, led2, led3, o2Dial, o2Face, screen);

    // =========================================================================
    // 2. EXPRESSIVE PIXAR HEAD INSIDE SEMI-TRANSLUCENT VISOR + HELMET SHELL
    // =========================================================================
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.90, 0); // local to torsoGroup (0.76 + 0.90 = 1.66)
    this.torsoGroup.add(this.headGroup);

    // Stylized inner Pixar astronaut head visible right through the semi-translucent visor!
    const innerHead = new THREE.Group();
    innerHead.position.set(0, -0.02, 0.04);
    this.headGroup.add(innerHead);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.245, 20, 16), this.faceSkinMat);
    skull.scale.set(0.96, 1.04, 0.96);
    innerHead.add(skull);

    // Subtle cute nose bump & rosy cheek blush
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), this.faceSkinMat);
    nose.position.set(0, -0.015, 0.235);
    innerHead.add(nose);

    const blushMat = new THREE.MeshBasicMaterial({ color: '#F28B82', transparent: true, opacity: 0.42 });
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.042, 10), blushMat);
      cheek.position.set(side * 0.115, -0.05, 0.205);
      cheek.rotation.y = side * 0.45;
      innerHead.add(cheek);
    }

    // Expressive dark eyes with crisp white specular catchlights (animated natural blinking!)
    const eyeDarkMat = new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.1, metalness: 0.15 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const browMat = new THREE.MeshStandardMaterial({ color: '#3D2A20', roughness: 0.7 });

    const createEye = (side: -1 | 1): THREE.Group => {
      const eGrp = new THREE.Group();
      eGrp.position.set(side * 0.088, 0.035, 0.215);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), eyeDarkMat);
      pupil.scale.set(0.95, 1.15, 0.75);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), catchlightMat);
      glint.position.set(0.012, 0.016, 0.026);
      eGrp.add(pupil, glint);
      return eGrp;
    };

    this.leftEye = createEye(-1);
    this.rightEye = createEye(1);
    innerHead.add(this.leftEye, this.rightEye);

    const browGeo = new THREE.CapsuleGeometry(0.012, 0.055, 6, 8);
    browGeo.rotateZ(Math.PI / 2);
    this.leftBrow = new THREE.Mesh(browGeo, browMat);
    this.leftBrow.position.set(-0.088, 0.105, 0.215);
    this.leftBrow.rotation.z = 0.08;
    this.rightBrow = new THREE.Mesh(browGeo, browMat);
    this.rightBrow.position.set(0.088, 0.105, 0.215);
    this.rightBrow.rotation.z = -0.08;
    innerHead.add(this.leftBrow, this.rightBrow);

    // Friendly curved smile arc
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.012, 6, 14, Math.PI * 0.78),
      new THREE.MeshBasicMaterial({ color: '#6E2E26' })
    );
    smile.rotation.z = Math.PI * 1.11;
    smile.position.set(0, -0.068, 0.222);
    innerHead.add(smile);

    // Outer contoured helmet shell (open cleanly across visor viewport so face shines through!)
    const helmetRear = new THREE.Mesh(
      new THREE.SphereGeometry(0.41, 28, 22, -Math.PI * 0.1, Math.PI * 2, 0, Math.PI),
      this.suitMat
    );
    // Use an open-front shell by building rear+crown hemisphere + chin guard instead of a closed solid sphere!
    // Wait: SphereGeometry phi starts at +X. Let's carve the front +Z viewport cleanly:
    // +Z is phi = Math.PI / 2! So keeping phiStart = Math.PI * 0.85, phiLength = Math.PI * 1.3 leaves the entire front visor open!
    helmetRear.geometry.dispose();
    helmetRear.geometry = new THREE.SphereGeometry(0.41, 28, 22, Math.PI * 0.86, Math.PI * 1.28, 0.0, Math.PI);
    this.headGroup.add(helmetRear);

    // Top helmet crown cap & chin guard framing the viewport cleanly
    const helmetCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.412, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.34),
      this.suitMat
    );
    this.headGroup.add(helmetCrown);

    const helmetChin = new THREE.Mesh(
      new THREE.SphereGeometry(0.412, 26, 12, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28),
      this.suitMat
    );
    this.headGroup.add(helmetChin);

    // Dark interior helmet liner behind the face
    const linerMat = new THREE.MeshStandardMaterial({ color: '#182032', roughness: 0.85, side: THREE.BackSide });
    const liner = new THREE.Mesh(new THREE.SphereGeometry(0.385, 18, 14), linerMat);
    this.headGroup.add(liner);

    // Semi-translucent reflective curved visor dome
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.395, 26, 20, -Math.PI * 0.40, Math.PI * 0.80, Math.PI * 0.26, Math.PI * 0.48),
      this.visorMat
    );
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.01, 0.035);
    this.headGroup.add(visor);

    // Glossy titanium/slate visor surround bezel
    const visorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 10, 26), slateMat);
    visorBezel.position.set(0, 0.01, 0.245);
    visorBezel.scale.set(1.06, 0.86, 1.0);
    this.headGroup.add(visorBezel);

    // Helmet racing stripe
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.025, 8, 24, Math.PI * 0.62), this.accentMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.rotation.z = Math.PI * 0.19;
    this.headGroup.add(stripe);

    // Sculpted ear comms pods + headlamp
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.085, 14), titaniumMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.405, 0, 0);
    const earR = earL.clone();
    earR.position.set(0.405, 0, 0);
    this.headGroup.add(earL, earR);

    const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 12), slateMat);
    headlamp.rotation.x = Math.PI / 2;
    headlamp.position.set(-0.34, 0.16, 0.24);
    const headlampLens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 12), this.lcuCyanMat);
    headlampLens.position.set(-0.34, 0.16, 0.29);
    this.headGroup.add(headlamp, headlampLens);

    // Default comms whip antenna (hidden when bespoke helmet accessory is equipped)
    this.defaultAntennaGroup = new THREE.Group();
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.36, 8), titaniumMat);
    antenna.position.set(0.38, 0.32, -0.06);
    antenna.rotation.z = -0.14;
    const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this.accentMat);
    antennaTip.position.set(0.405, 0.50, -0.06);
    this.defaultAntennaGroup.add(antenna, antennaTip);
    this.headGroup.add(this.defaultAntennaGroup);

    // Bespoke 3D helmet accessory mount
    this.accessoryMount = new THREE.Group();
    this.headGroup.add(this.accessoryMount);

    // =========================================================================
    // 3. CONTOURED EVA BACKPACK + TWIN O2 CANISTERS + CURVED AIR HOSE (-Z)
    // =========================================================================
    const packGroup = new THREE.Group();
    packGroup.position.set(0, 0.34, -0.32);
    this.torsoGroup.add(packGroup);

    const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.22), this.suitMat);
    packGroup.add(packCore);

    const packTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.09, 12), slateMat);
    packTopCap.scale.set(1.08, 1.0, 0.55);
    packTopCap.position.y = 0.29;
    packGroup.add(packTopCap);

    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.24), this.accentMat);
    packStripe.position.y = 0.14;
    packGroup.add(packStripe);

    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.34, 8, 14), this.jetpackMat);
      tank.position.set(side * 0.23, -0.01, -0.02);
      packGroup.add(tank);

      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.07, 10), titaniumMat);
      valve.position.set(side * 0.23, 0.26, -0.02);
      packGroup.add(valve);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.074, 0.12, 12), slateMat);
      nozzle.position.set(side * 0.15, -0.32, -0.02);
      packGroup.add(nozzle);
    }

    // Curved ribbed oxygen air hose connecting backpack over right shoulder into chest LCU!
    const airHose = makeTube(
      [
        new THREE.Vector3(-0.22, 0.24, -0.02),
        new THREE.Vector3(-0.30, 0.32, 0.14),
        new THREE.Vector3(-0.26, 0.22, 0.38),
        new THREE.Vector3(-0.14, 0.04, 0.55),
      ],
      0.026,
      rubberMat,
      16,
      8
    );
    packGroup.add(airHose);

    this.jetFlameOuterMat = new THREE.MeshBasicMaterial({
      color: COLOR_GOLD,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.jetFlameInnerMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const createJetPlume = (): THREE.Group => {
      const pGroup = new THREE.Group();
      const outerGeo = new THREE.ConeGeometry(0.11, 0.85, 12, 1, true);
      outerGeo.rotateX(Math.PI);
      outerGeo.translate(0, -0.42, 0);
      const outer = new THREE.Mesh(outerGeo, this.jetFlameOuterMat);

      const innerGeo = new THREE.ConeGeometry(0.06, 0.55, 10);
      innerGeo.rotateX(Math.PI);
      innerGeo.translate(0, -0.27, 0);
      const inner = new THREE.Mesh(innerGeo, this.jetFlameInnerMat);

      pGroup.add(outer, inner);
      pGroup.visible = false;
      return pGroup;
    };

    this.jetPlumeLeft = createJetPlume();
    this.jetPlumeLeft.position.set(-0.15, -0.37, -0.02);
    packGroup.add(this.jetPlumeLeft);

    this.jetPlumeRight = createJetPlume();
    this.jetPlumeRight.position.set(0.15, -0.37, -0.02);
    packGroup.add(this.jetPlumeRight);

    this.jetLight = new THREE.PointLight(COLOR_CYAN, 0, 9, 1.8);
    this.jetLight.position.set(0, -0.65, -0.1);
    packGroup.add(this.jetLight);

    // =========================================================================
    // 4. ARTICULATED 2-SEGMENT ARMS + WRIST COMPUTER + RIGHT PEACE-SIGN HAND
    // =========================================================================
    const buildArticulatedArm = (side: -1 | 1) => {
      const upperArm = new THREE.Group();
      upperArm.position.set(side * 0.36, 0.49, 0);

      // Curved contoured shoulder pauldron
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 12), this.accentMat);
      pauldron.scale.set(1.05, 0.92, 1.0);
      upperArm.add(pauldron);

      // Tapered upper sleeve
      const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.25, 14), this.suitMat);
      upperSleeve.position.set(side * 0.025, -0.15, 0);
      upperSleeve.rotation.z = side * 0.08;
      upperArm.add(upperSleeve);

      // Rounded elbow joint + forearm pivot
      const forearm = new THREE.Group();
      forearm.position.set(side * 0.04, -0.28, 0);
      upperArm.add(forearm);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), slateMat);
      forearm.add(elbowJoint);

      const lowerSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.22, 14), this.suitMat);
      lowerSleeve.position.set(0, -0.12, 0);
      forearm.add(lowerSleeve);

      // Wrist cuff + forearm wrist-computer with glowing cyan screen
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.022, 8, 14), this.trimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -0.22, 0);
      forearm.add(cuff);

      const wristComp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.06), slateMat);
      wristComp.position.set(side * 0.068, -0.15, 0.02);
      const wristScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.06), this.lcuCyanMat);
      wristScreen.position.set(side * 0.095, -0.15, 0.02);
      wristScreen.rotation.y = side * (Math.PI / 2);
      forearm.add(wristComp, wristScreen);

      // Sculpted gloved hand with palm, thumb & fingers
      const hand = new THREE.Group();
      hand.position.set(0, -0.28, 0.01);
      forearm.add(hand);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.105, 0.062), slateMat);
      hand.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 6, 8), slateMat);
      thumb.position.set(-side * 0.056, -0.005, 0.028);
      thumb.rotation.z = side * 0.65;
      hand.add(thumb);

      const curledFingers = new THREE.Group();
      for (let f = 0; f < 3; f++) {
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.04, 6, 8), slateMat);
        finger.position.set((f - 1) * 0.028, -0.062, 0.012);
        finger.rotation.x = 0.35;
        curledFingers.add(finger);
      }
      hand.add(curledFingers);

      return { upperArm, forearm, hand, curledFingers };
    };

    const leftArm = buildArticulatedArm(-1);
    const rightArm = buildArticulatedArm(1);
    this.leftUpperArm = leftArm.upperArm;
    this.leftForearm = leftArm.forearm;
    this.rightUpperArm = rightArm.upperArm;
    this.rightForearm = rightArm.forearm;
    this.rightHandGroup = rightArm.hand;
    this.rightCurledFingers = rightArm.curledFingers;
    this.torsoGroup.add(this.leftUpperArm, this.rightUpperArm);

    // Individual Peace-Sign V-Fingers on right hand (extended clearly during Emote `1`!)
    const peaceFingerGeo = new THREE.CapsuleGeometry(0.020, 0.095, 6, 8);
    peaceFingerGeo.translate(0, -0.055, 0);
    this.rightPeaceIndex = new THREE.Mesh(peaceFingerGeo, slateMat);
    this.rightPeaceIndex.position.set(-0.022, -0.042, 0.005);
    this.rightPeaceIndex.rotation.z = -0.32;
    this.rightPeaceIndex.visible = false;

    this.rightPeaceMiddle = new THREE.Mesh(peaceFingerGeo, slateMat);
    this.rightPeaceMiddle.position.set(0.022, -0.042, 0.005);
    this.rightPeaceMiddle.rotation.z = 0.32;
    this.rightPeaceMiddle.visible = false;
    this.rightHandGroup.add(this.rightPeaceIndex, this.rightPeaceMiddle);

    // Handheld Retro-NASA Mining Scanner mounted in right hand (hidden during emotes!)
    this.scannerGroup = new THREE.Group();
    this.scannerGroup.position.set(0.02, -0.05, 0.14);
    this.rightHandGroup.add(this.scannerGroup);

    const scannerBody = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.26), slateMat);
    const scannerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.12), this.accentMat);
    scannerStripe.position.set(0, 0.038, -0.02);
    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 8, 14), titaniumMat);
    emitterRing.position.z = 0.135;
    this.scannerLensMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    const scannerLens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), this.scannerLensMat);
    scannerLens.position.z = 0.14;
    this.scannerGroup.add(scannerBody, scannerStripe, emitterRing, scannerLens);

    this.scannerBeamGroup = new THREE.Group();
    this.scannerBeamGroup.position.set(0, 0, 0.15);
    this.scannerBeamGroup.visible = false;
    this.scannerGroup.add(this.scannerBeamGroup);

    const beamLen = 3.2;
    const beamGeo = new THREE.ConeGeometry(0.68, beamLen, 18, 1, true);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, beamLen * 0.5);

    this.scannerBeamMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.scannerBeamGroup.add(new THREE.Mesh(beamGeo, this.scannerBeamMat));

    const coreGeo = new THREE.CylinderGeometry(0.022, 0.045, beamLen, 10);
    coreGeo.rotateX(Math.PI / 2);
    coreGeo.translate(0, 0, beamLen * 0.5);
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#B8FBFF',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scannerBeamGroup.add(new THREE.Mesh(coreGeo, coreMat));

    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.scannerRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 8, 20), pulseRingMat);
    this.scannerBeamGroup.add(this.scannerRing);

    // =========================================================================
    // 5. ARTICULATED 2-SEGMENT LEGS + RIBBED ANKLES + TREAD BOOTS (soles at y = 0)
    // =========================================================================
    const buildArticulatedLeg = (side: -1 | 1) => {
      // Hip pivot at y = 0.76
      const thigh = new THREE.Group();
      thigh.position.set(side * 0.155, 0.76, 0);

      const thighMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.34, 14), this.suitMat);
      thighMesh.position.y = -0.17;
      thigh.add(thighMesh);

      // Knee pivot at local y = -0.34 (world y = 0.42)
      const shin = new THREE.Group();
      shin.position.set(0, -0.34, 0);
      thigh.add(shin);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.094, 12, 10), slateMat);
      shin.add(kneeJoint);

      const kneePad = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), this.accentMat);
      kneePad.scale.set(0.95, 0.92, 0.56);
      kneePad.position.set(0, 0.0, 0.078);
      shin.add(kneePad);

      const shinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.25, 14), this.suitMat);
      shinMesh.position.y = -0.14;
      shin.add(shinMesh);

      // Ribbed ankle cuff
      const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 8, 14), this.trimMat);
      ankleCuff.rotation.x = Math.PI / 2;
      ankleCuff.position.y = -0.25;
      shin.add(ankleCuff);

      // Articulated Boot pivot at local y = -0.28 (world y = 0.14; tread bottom at local -0.14 => world y = 0.0!)
      const boot = new THREE.Group();
      boot.position.set(0, -0.28, 0);
      shin.add(boot);

      const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.12, 0.27), slateMat);
      bootUpper.position.set(0, -0.025, 0.04);
      boot.add(bootUpper);

      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), slateMat);
      toeCap.scale.set(1.0, 0.65, 1.05);
      toeCap.position.set(0, -0.04, 0.15);
      boot.add(toeCap);

      const midSole = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.034, 0.32), this.accentMat);
      midSole.position.set(0, -0.098, 0.055);
      boot.add(midSole);

      // Layered dark-rubber tread sole resting precisely flush at y = -0.14 (world y = 0.00!)
      const rubberTread = new THREE.Mesh(new THREE.BoxGeometry(0.208, 0.03, 0.33), rubberMat);
      rubberTread.position.set(0, -0.125, 0.055);
      boot.add(rubberTread);

      return { thigh, shin, boot };
    };

    const leftLeg = buildArticulatedLeg(-1);
    const rightLeg = buildArticulatedLeg(1);
    this.leftThigh = leftLeg.thigh;
    this.leftShin = leftLeg.shin;
    this.leftBoot = leftLeg.boot;
    this.rightThigh = rightLeg.thigh;
    this.rightShin = rightLeg.shin;
    this.rightBoot = rightLeg.boot;
    this.bodyRig.add(this.leftThigh, this.rightThigh);

    // =========================================================================
    // 6. EMOTE 3D VFX POOLS (PEACE/MOONWALK SPARKLES + FLEX JETPACK FIREWORKS)
    // =========================================================================
    this.emoteSparkleGroup = new THREE.Group();
    this.emoteSparkleGroup.visible = false;
    this.bodyRig.add(this.emoteSparkleGroup);

    const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < 8; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? COLOR_GOLD : COLOR_CYAN,
        transparent: true,
        opacity: 0.92,
      });
      const star = new THREE.Mesh(sparkleGeo, sMat);
      this.emoteSparkleGroup.add(star);
      this.emoteSparkles.push(star);
    }

    this.fireworkGroup = new THREE.Group();
    this.fireworkGroup.visible = false;
    this.bodyRig.add(this.fireworkGroup);

    const fwGeo = new THREE.SphereGeometry(0.068, 8, 6);
    const fwColors = ['#FF3B7F', '#2CE6FF', '#FFD93D', '#38E59B', '#B06BFF', '#FF6A2A'];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: fwColors[i % fwColors.length],
        transparent: true,
        opacity: 1,
      });
      const spark = new THREE.Mesh(fwGeo, mat);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 18);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const speed = 1.65 + (i % 3) * 0.45;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.abs(Math.cos(phi)) * speed + 1.1,
        Math.sin(phi) * Math.sin(theta) * speed - 0.35
      );
      this.fireworkGroup.add(spark);
      this.fireworkSparks.push({ mesh: spark, vel });
    }
  }

  private clearAccessory(): void {
    while (this.accessoryMount.children.length > 0) {
      const child = this.accessoryMount.children[0];
      this.accessoryMount.remove(child);
      disposeObjectTree(child);
    }
    this.accessorySpinTarget = null;
    this.accessoryBounceTargets = [];
  }

  private getFaceTintForOutfit(outfitId: OutfitId): string {
    if (outfitId === 'alien_tourist' || outfitId === 'martian_frog') return '#7CE868';
    if (outfitId === 'cyberpunk_2099') return '#9BE4FF';
    if (outfitId === 'arctic_yeti') return '#D4F0FF';
    return '#F5C7A5';
  }

  /**
   * Applies outfit colors, jetpack flame tint, expressive face tint, bespoke 3D helmet accessory,
   * and character size scaling (cached by `outfitId:sizeId` so zero hot-loop work!).
   */
  public applyPilotProfile(pilot: PilotProfile): void {
    const key = `${pilot.outfitId}:${pilot.sizeId}`;
    if (key === this.appliedProfileKey) return;
    this.appliedProfileKey = key;

    const outfit = getOutfitById(pilot.outfitId);
    const sizeSpec = getSizeById(pilot.sizeId);

    this.suitMat.color.set(outfit.suitColor);
    this.accentMat.color.set(outfit.accentColor);
    this.trimMat.color.set(outfit.trimColor);
    this.visorMat.color.set(outfit.visorColor);
    this.visorMat.emissive.set(outfit.visorEmissive);
    this.jetpackMat.color.set(outfit.jetpackColor);
    this.faceSkinMat.color.set(this.getFaceTintForOutfit(outfit.id));

    this.jetFlameOuterMat.color.set(outfit.flameColor);
    this.tmpColor.set(outfit.flameColor).lerp(new THREE.Color('#FFFFFF'), 0.58);
    this.jetFlameInnerMat.color.copy(this.tmpColor);
    this.jetLight.color.set(outfit.flameColor);

    this.clearAccessory();
    const built = buildHelmetAccessory(outfit.accessory, outfit.suitColor, outfit.accentColor);
    if (built.group.children.length > 0) {
      this.accessoryMount.add(built.group);
      this.accessorySpinTarget = built.spinTarget ?? null;
      this.accessoryBounceTargets = built.bounceTargets ?? [];
    }
    this.defaultAntennaGroup.visible = outfit.accessory === 'none';

    // Scale smoothly around boot soles pivot (y = 0) + headScale seated snugly on collar ring!
    this.currentScaleY = sizeSpec.scaleY;
    this.scaleRoot.scale.set(sizeSpec.scaleXZ, sizeSpec.scaleY, sizeSpec.scaleXZ);
    this.headGroup.scale.setScalar(sizeSpec.headScale);
    this.headGroup.position.y = 0.60 + 0.30 * sizeSpec.headScale;
  }

  public getCharacterHeight(): number {
    return 2.2 * this.currentScaleY;
  }

  public getWorldForward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
  }

  /**
   * Shared core character animator driving walk, jump, mining, blinking, accessories,
   * and all 5 expressive emotes (`peace`, `dance`, `wave`, `moonwalk`, `flex`).
   */
  private animateBody(
    dt: number,
    elapsedTime: number,
    isWalking: boolean,
    isGrounded: boolean,
    isMining: boolean,
    jetpackOn: boolean,
    activeEmote: EmoteId | null,
    emoteElapsed: number
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const lerpF = 1 - Math.exp(-safeDt * 12);
    const lerp = THREE.MathUtils.lerp;

    // Natural eye blinking (~every 3.6s) + expressive eyebrow raise
    const blinkCycle = elapsedTime % 3.6;
    const eyeScaleY = blinkCycle > 3.46 ? Math.max(0.12, Math.abs(blinkCycle - 3.53) / 0.07) : 1.0;
    this.leftEye.scale.y = eyeScaleY;
    this.rightEye.scale.y = eyeScaleY;

    const browRaise = activeEmote === 'peace' || activeEmote === 'wave' || activeEmote === 'flex' ? 0.022 : 0;
    this.leftBrow.position.y = lerp(this.leftBrow.position.y, 0.105 + browRaise, lerpF);
    this.rightBrow.position.y = lerp(this.rightBrow.position.y, 0.105 + browRaise, lerpF);

    // Default VFX & hand state
    let showPeaceFingers = false;
    let forceJetpack = jetpackOn;
    this.emoteSparkleGroup.visible = false;
    this.fireworkGroup.visible = false;
    this.scannerGroup.visible = activeEmote === null;

    // Target pose variables
    let bodyY = 0;
    let bodyRotX = 0;
    let bodyRotZ = 0;
    let torsoRotY = 0;
    let torsoRotX = 0;
    let torsoRotZ = 0;
    let headRotX = 0;
    let headRotY = Math.sin(elapsedTime * 0.9) * 0.07;
    let headRotZ = 0;

    let lArmX = 0;
    let lArmZ = -0.10;
    let lForeX = -0.16;
    let lForeZ = 0;
    let rArmX = -0.10;
    let rArmZ = 0.10;
    let rForeX = -0.18;
    let rForeZ = 0;
    let rHandRotY = 0;
    let rHandRotX = 0;

    let lThighX = 0;
    let lThighZ = 0;
    let lShinX = 0;
    let lBootX = 0;
    let rThighX = 0;
    let rThighZ = 0;
    let rShinX = 0;
    let rBootX = 0;

    // =========================================================================
    // EMOTES 1–5
    // =========================================================================
    if (activeEmote === 'peace') {
      // 1: Peace Sign — right arm raised forward, sculpted V-fingers popped out, hip pose, star glints!
      const bounce = Math.abs(Math.sin(emoteElapsed * 4.2)) * 0.05;
      showPeaceFingers = true;
      bodyY = bounce;
      torsoRotY = -0.18;
      torsoRotZ = 0.08;
      headRotZ = 0.22;
      headRotY = 0.12;
      headRotX = -0.05;

      // Right arm up & angled forward presenting clear V-sign!
      rArmX = -1.65;
      rArmZ = 0.35;
      rForeX = -0.95;
      rForeZ = -0.18;
      rHandRotY = 0.35;
      rHandRotX = -0.45;

      // Left hand resting jauntily on hip
      lArmX = 0.18;
      lArmZ = -0.55;
      lForeX = -0.85;
      lForeZ = 0.55;

      // Happy gentle knee dip
      lThighX = -0.12;
      lShinX = 0.22;
      rThighX = -0.06;
      rShinX = 0.12;

      // Floating golden/cyan star-glint sparkles around raised right hand
      this.emoteSparkleGroup.visible = true;
      for (let i = 0; i < this.emoteSparkles.length; i++) {
        const ang = emoteElapsed * 2.8 + (i / this.emoteSparkles.length) * Math.PI * 2;
        const rad = 0.22 + (i % 3) * 0.08;
        const s = 0.65 + 0.45 * Math.sin(emoteElapsed * 8 + i * 1.3);
        this.emoteSparkles[i].position.set(
          0.42 + Math.cos(ang) * rad,
          1.52 + Math.sin(ang * 1.3) * 0.18,
          0.32 + Math.sin(ang) * rad * 0.6
        );
        this.emoteSparkles[i].rotation.y = emoteElapsed * 3.5 + i;
        this.emoteSparkles[i].scale.setScalar(s);
      }
    } else if (activeEmote === 'dance') {
      // 2: Groovy 125 BPM Disco Dance (2.083 beats/sec -> omega = 13.09 rad/s)
      const beat = emoteElapsed * 13.09;
      const half = beat * 0.5;
      const groove = Math.sin(half);
      const dip = Math.abs(Math.sin(beat));

      bodyY = dip * 0.095;
      torsoRotY = groove * 0.34;
      torsoRotZ = -groove * 0.14;
      headRotZ = groove * 0.18;
      headRotX = Math.sin(beat) * 0.12;

      // Alternating disco pumping arms & elbows!
      lArmX = -0.85 + groove * 0.85;
      lArmZ = -0.45 - Math.max(0, groove) * 0.55;
      lForeX = -1.15 + Math.cos(half) * 0.35;

      rArmX = -0.85 - groove * 0.85;
      rArmZ = 0.45 + Math.max(0, -groove) * 0.55;
      rForeX = -1.15 - Math.cos(half) * 0.35;

      // Alternating rhythmic knee dips
      lThighX = -0.26 * dip - Math.max(0, groove) * 0.2;
      lShinX = 0.48 * dip + Math.max(0, groove) * 0.25;
      rThighX = -0.26 * dip - Math.max(0, -groove) * 0.2;
      rShinX = 0.48 * dip + Math.max(0, -groove) * 0.25;
    } else if (activeEmote === 'wave') {
      // 3: Enthusiastic High Overhead Right-Arm Wave + Friendly Hop
      const waveOsc = Math.sin(emoteElapsed * 10.5);
      bodyY = Math.abs(Math.sin(emoteElapsed * 4.8)) * 0.065;
      torsoRotZ = -0.10 + waveOsc * 0.04;
      torsoRotY = -0.12;
      headRotZ = -0.12;
      headRotY = 0.14;

      rArmX = -2.45;
      rArmZ = 0.58 + waveOsc * 0.16;
      rForeX = -0.25;
      rForeZ = -0.35 + waveOsc * 0.48;

      lArmX = 0.08;
      lArmZ = -0.22;
      lForeX = -0.28;
    } else if (activeEmote === 'moonwalk') {
      // 4: Smooth Michael Jackson Moonwalk Slide + Boot Stardust!
      const cyc = emoteElapsed * 5.2;
      const step = Math.sin(cyc);
      const liftL = Math.max(0, step);
      const liftR = Math.max(0, -step);

      bodyRotX = -0.11; // cool slight lean back
      torsoRotY = step * 0.18;
      headRotX = 0.14;
      headRotZ = -0.14;
      bodyY = 0.02 + Math.abs(Math.cos(cyc)) * 0.03;

      // Alternating crisp heel-pop (bent knee, toe tip down) & flat backward glide!
      lThighX = -0.32 * liftL + 0.36 * liftR;
      lShinX = 0.65 * liftL + 0.08 * liftR;
      lBootX = 0.48 * liftL - 0.12 * liftR;

      rThighX = -0.32 * liftR + 0.36 * liftL;
      rShinX = 0.65 * liftR + 0.08 * liftL;
      rBootX = 0.48 * liftR - 0.12 * liftL;

      // Smooth stylish opposite arm glide
      lArmX = -0.45 * step - 0.12;
      lForeX = -0.42;
      rArmX = 0.45 * step - 0.12;
      rForeX = -0.42;

      // Glowing cyan/gold lunar stardust puffing off sliding boots!
      this.emoteSparkleGroup.visible = true;
      for (let i = 0; i < this.emoteSparkles.length; i++) {
        const life = (emoteElapsed * 1.9 + i * 0.125) % 1;
        const side = i % 2 === 0 ? -0.17 : 0.17;
        this.emoteSparkles[i].position.set(
          side + Math.sin(i * 2.1) * 0.12,
          0.06 + life * 0.34,
          0.12 + life * 0.72
        );
        this.emoteSparkles[i].rotation.y = emoteElapsed * 4 + i;
        this.emoteSparkles[i].scale.setScalar((1 - life) * 0.95);
      }
    } else if (activeEmote === 'flex') {
      // 5: Superhero Double-Bicep Flex (0–1.5s) -> Triumphant Jetpack Hover Hop + Fireworks (1.5–3.6s)!
      if (emoteElapsed < 1.5) {
        const build = THREE.MathUtils.smoothstep(emoteElapsed, 0, 0.35);
        const quiver = Math.sin(emoteElapsed * 24) * 0.025 * build;
        torsoRotX = -0.12 * build; // chest puffed proud
        headRotX = -0.10 * build;

        // Classic double-bicep bodybuilder pose
        lArmX = -0.15;
        lArmZ = -1.42 * build;
        lForeX = -0.2;
        lForeZ = 1.65 * build + quiver;

        rArmX = -0.15;
        rArmZ = 1.42 * build;
        rForeX = -0.2;
        rForeZ = -1.65 * build - quiver;

        // Wide heroic power stance
        lThighZ = -0.16 * build;
        rThighZ = 0.16 * build;
        lThighX = -0.12 * build;
        lShinX = 0.22 * build;
        rThighX = -0.12 * build;
        rShinX = 0.22 * build;
      } else {
        // Phase 2: Triumphant jetpack hover hop + 18-spark colorful 3D firework burst!
        const t = Math.min(2.1, emoteElapsed - 1.5);
        const hopArc = Math.sin(Math.min(1, t / 1.9) * Math.PI);
        forceJetpack = t < 1.55;
        bodyY = hopArc * 0.58;
        torsoRotX = -0.14;
        headRotX = -0.15;

        // Victory fists punched skyward!
        lArmX = -2.65;
        lArmZ = -0.38;
        lForeX = -0.25;
        rArmX = -2.65;
        rArmZ = 0.38;
        rForeX = -0.25;

        lThighX = 0.22;
        lShinX = 0.32;
        rThighX = -0.14;
        rShinX = 0.22;

        // Animate 18 colorful firework sparks arcing outward with gravity from backpack!
        this.fireworkGroup.visible = t < 2.05;
        if (this.fireworkGroup.visible) {
          const fade = THREE.MathUtils.clamp(1 - t / 2.0, 0, 1);
          for (let i = 0; i < this.fireworkSparks.length; i++) {
            const sp = this.fireworkSparks[i];
            sp.mesh.position.set(
              sp.vel.x * t,
              1.18 + sp.vel.y * t - 1.45 * t * t,
              -0.36 + sp.vel.z * t
            );
            sp.mesh.scale.setScalar(Math.max(0.05, fade * 1.25));
            (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
          }
        }
      }
    }
    // =========================================================================
    // STANDARD LOCOMOTION (WALK / JUMP / IDLE / MINING)
    // =========================================================================
    else if (isWalking) {
      this.walkPhase += safeDt * 8.6;
      const swing = Math.sin(this.walkPhase);
      const liftL = Math.max(0, Math.cos(this.walkPhase));
      const liftR = Math.max(0, -Math.cos(this.walkPhase));

      bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.065;
      bodyRotX = 0.05;
      torsoRotY = -swing * 0.14;
      torsoRotZ = swing * 0.04;

      lThighX = swing * 0.56;
      lShinX = liftL * 0.52 + Math.max(0, -swing) * 0.22;
      rThighX = -swing * 0.56;
      rShinX = liftR * 0.52 + Math.max(0, swing) * 0.22;

      lArmX = -swing * 0.52;
      lForeX = -0.28 - Math.max(0, -swing) * 0.25;
      rArmX = isMining ? -1.18 : swing * 0.42;
      rForeX = isMining ? -0.35 : -0.28 - Math.max(0, swing) * 0.22;
    } else if (!isGrounded) {
      const hover = Math.sin(elapsedTime * 3.4) * 0.06;
      bodyY = 0.03;
      bodyRotX = jetpackOn ? 0.12 : 0.04;
      lThighX = 0.20 + hover;
      lShinX = 0.34;
      rThighX = -0.14 - hover;
      rShinX = 0.24;
      lArmX = -0.30;
      lArmZ = -0.26;
      lForeX = -0.32;
      rArmX = isMining ? -1.18 : -0.22;
      rArmZ = 0.22;
      rForeX = -0.30;
    } else {
      const breath = Math.sin(elapsedTime * 2.3);
      bodyY = Math.max(0, breath * 0.012);
      lArmX = breath * 0.035;
      lArmZ = -0.10;
      lForeX = -0.16;
      rArmX = isMining ? -1.22 : -0.08 + breath * 0.035;
      rArmZ = 0.10;
      rForeX = isMining ? -0.32 : -0.18;
      if (isMining) {
        headRotY = 0.12;
        headRotX = 0.10;
      }
    }

    // Apply smooth interpolated transforms to articulated skeleton
    this.bodyRig.position.y = lerp(this.bodyRig.position.y, bodyY, lerpF);
    this.bodyRig.rotation.x = lerp(this.bodyRig.rotation.x, bodyRotX, lerpF);
    this.bodyRig.rotation.z = lerp(this.bodyRig.rotation.z, bodyRotZ, lerpF);

    this.torsoGroup.rotation.x = lerp(this.torsoGroup.rotation.x, torsoRotX, lerpF);
    this.torsoGroup.rotation.y = lerp(this.torsoGroup.rotation.y, torsoRotY, lerpF);
    this.torsoGroup.rotation.z = lerp(this.torsoGroup.rotation.z, torsoRotZ, lerpF);

    this.headGroup.rotation.x = lerp(this.headGroup.rotation.x, headRotX, lerpF);
    this.headGroup.rotation.y = lerp(this.headGroup.rotation.y, headRotY, lerpF);
    this.headGroup.rotation.z = lerp(this.headGroup.rotation.z, headRotZ, lerpF);

    this.leftUpperArm.rotation.x = lerp(this.leftUpperArm.rotation.x, lArmX, lerpF);
    this.leftUpperArm.rotation.z = lerp(this.leftUpperArm.rotation.z, lArmZ, lerpF);
    this.leftForearm.rotation.x = lerp(this.leftForearm.rotation.x, lForeX, lerpF);
    this.leftForearm.rotation.z = lerp(this.leftForearm.rotation.z, lForeZ, lerpF);

    this.rightUpperArm.rotation.x = lerp(this.rightUpperArm.rotation.x, rArmX, lerpF);
    this.rightUpperArm.rotation.z = lerp(this.rightUpperArm.rotation.z, rArmZ, lerpF);
    this.rightForearm.rotation.x = lerp(this.rightForearm.rotation.x, rForeX, lerpF);
    this.rightForearm.rotation.z = lerp(this.rightForearm.rotation.z, rForeZ, lerpF);
    this.rightHandGroup.rotation.y = lerp(this.rightHandGroup.rotation.y, rHandRotY, lerpF);
    this.rightHandGroup.rotation.x = lerp(this.rightHandGroup.rotation.x, rHandRotX, lerpF);

    this.rightCurledFingers.visible = !showPeaceFingers;
    this.rightPeaceIndex.visible = showPeaceFingers;
    this.rightPeaceMiddle.visible = showPeaceFingers;

    this.leftThigh.rotation.x = lerp(this.leftThigh.rotation.x, lThighX, lerpF);
    this.leftThigh.rotation.z = lerp(this.leftThigh.rotation.z, lThighZ, lerpF);
    this.leftShin.rotation.x = lerp(this.leftShin.rotation.x, lShinX, lerpF);
    this.leftBoot.rotation.x = lerp(this.leftBoot.rotation.x, lBootX, lerpF);

    this.rightThigh.rotation.x = lerp(this.rightThigh.rotation.x, rThighX, lerpF);
    this.rightThigh.rotation.z = lerp(this.rightThigh.rotation.z, rThighZ, lerpF);
    this.rightShin.rotation.x = lerp(this.rightShin.rotation.x, rShinX, lerpF);
    this.rightBoot.rotation.x = lerp(this.rightBoot.rotation.x, rBootX, lerpF);

    // Animated helmet accessories (disco orb spin & alien antennae bounce)
    if (this.accessorySpinTarget) {
      this.accessorySpinTarget.rotation.y = elapsedTime * 2.1;
    }
    if (this.accessoryBounceTargets.length > 0) {
      const wobble = isWalking || activeEmote === 'dance' ? 0.20 : 0.07;
      for (let i = 0; i < this.accessoryBounceTargets.length; i++) {
        this.accessoryBounceTargets[i].rotation.x = Math.sin(elapsedTime * 6.5 + i * 1.4) * wobble;
        this.accessoryBounceTargets[i].rotation.z = Math.cos(elapsedTime * 5.2 + i * 1.1) * wobble * 0.7;
      }
    }

    // Jetpack plumes (tinted to outfit flameColor)
    this.jetPlumeLeft.visible = forceJetpack;
    this.jetPlumeRight.visible = forceJetpack;
    if (forceJetpack) {
      const fL = 0.92 + 0.12 * Math.sin(elapsedTime * 18.0);
      const fR = 0.92 + 0.12 * Math.cos(elapsedTime * 19.0 + 1.1);
      this.jetPlumeLeft.scale.set(1.0, fL, 1.0);
      this.jetPlumeRight.scale.set(1.0, fR, 1.0);
      this.jetLight.intensity = 2.6;
    } else {
      this.jetLight.intensity = 0;
    }

    // Handheld mining scanner active cyan beam cone
    this.scannerBeamGroup.visible = isMining && activeEmote === null;
    if (this.scannerBeamGroup.visible) {
      this.scannerBeamMat.opacity = 0.28 + 0.14 * Math.sin(elapsedTime * 22.0);
      const progress = (elapsedTime * 1.9) % 1;
      this.scannerRing.position.z = 0.2 + progress * 2.8;
      this.scannerRing.scale.set(0.25 + progress * 2.15, 0.25 + progress * 2.15, 1);
      this.scannerLensMat.color.set('#B4FAFF');
    } else {
      this.scannerLensMat.color.set(COLOR_CYAN);
    }

    // Gentle pulse on chest LCU status LEDs
    const lcuGlow = 0.72 + 0.28 * Math.sin(elapsedTime * 3.8);
    this.lcuMintMat.color.setRGB(0.22 * lcuGlow, 0.90 * lcuGlow, 0.61 * lcuGlow);
  }

  /**
   * Convenience animator for the Pilot Locker 3D preview viewport — drives breathing,
   * natural eye blinks, accessory motion, and live `1`–`5` emotes without needing `EvaState`.
   */
  public setPreviewPose(
    dt: number,
    elapsedTime: number,
    emote?: { id: EmoteId | null; elapsed: number }
  ): void {
    this.group.visible = true;
    this.animateBody(
      dt,
      elapsedTime,
      false,
      true,
      false,
      false,
      emote?.id ?? null,
      emote?.elapsed ?? 0
    );
  }

  public update(
    eva: EvaState,
    planetPos: Vec3Tuple,
    dt: number,
    elapsedTime: number,
    emoteOverride?: { emote: EmoteId | null; elapsed: number }
  ): void {
    this.group.visible = eva.active;
    if (!eva.active) return;

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    // 1. Align upright to spherical planet surface normal & canonical east/north tangent basis
    this.tmpPos.set(eva.position.x, eva.position.y, eva.position.z);
    this.tmpPlanetPos.set(planetPos.x, planetPos.y, planetPos.z);
    this.tmpNormal.copy(this.tmpPos).sub(this.tmpPlanetPos);

    if (this.tmpNormal.lengthSq() > 1e-6) {
      this.tmpNormal.normalize();
    } else {
      this.tmpNormal.set(0, 1, 0);
    }

    this.group.position.copy(this.tmpPos);

    if (Math.abs(this.tmpNormal.z) < 0.92) {
      this.tmpRef.set(0, 0, -1);
    } else {
      this.tmpRef.set(0, 1, 0);
    }
    this.tmpEast.crossVectors(this.tmpRef, this.tmpNormal).normalize();
    this.tmpNorth.crossVectors(this.tmpNormal, this.tmpEast).normalize();

    const targetYaw = eva.headingYaw;
    if (!this.hasInitYaw) {
      this.smoothYaw = targetYaw;
      this.hasInitYaw = true;
    } else {
      let delta = targetYaw - this.smoothYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.smoothYaw += delta * (1 - Math.exp(-safeDt * 14));
    }

    this.tmpForward
      .copy(this.tmpEast)
      .multiplyScalar(Math.sin(this.smoothYaw))
      .addScaledVector(this.tmpNorth, Math.cos(this.smoothYaw))
      .normalize();
    this.tmpBasisX.crossVectors(this.tmpNormal, this.tmpForward).normalize();
    this.tmpBasisMat.makeBasis(this.tmpBasisX, this.tmpNormal, this.tmpForward);
    this.group.quaternion.setFromRotationMatrix(this.tmpBasisMat);

    // 2. Drive sculpted skeleton, face, accessories & active emote
    const activeEmote = emoteOverride ? emoteOverride.emote : (eva.activeEmote ?? null);
    const emoteElapsed = emoteOverride ? emoteOverride.elapsed : (eva.emoteElapsed ?? 0);

    this.animateBody(
      safeDt,
      elapsedTime,
      eva.walking && eva.grounded,
      eva.grounded,
      eva.miningNodeId !== null,
      eva.jetpackFiring,
      activeEmote,
      emoteElapsed
    );
  }

  public dispose(): void {
    this.clearAccessory();
    disposeObjectTree(this.group);
  }
}
