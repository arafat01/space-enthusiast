import * as THREE from 'three';
import { getOutfitById, getSizeById, type OutfitAccessory, type PilotProfile } from '../data/outfits';
import type { EvaState, Vec3Tuple } from '../types/game';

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

      // Chunky rounded upper & lower duck bill protruding cleanly in front of lower visor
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

      // Cute 3-feather duckling tuft on helmet top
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

      // 6 bold glowing cyberpunk mohawk spikes arching along the helmet centerline
      for (let i = 0; i < 6; i++) {
        const t = i / 5;
        const ang = -0.58 + t * 1.48; // brow -> crown -> nape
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

      // Stylized tricorn hat brim (3-corner folded triangular silhouette)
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

      // Cute crisp white skull dot & crossbones emblem on front peak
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

      // Metallic crest ridge mount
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

      // Sweeping layered crimson feather plume arching majestically backward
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

      // Colorful glowing disco gem tiles orbiting ball equator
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

      // Droopy curved sleeping cap tapering gracefully down the back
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

      // Puffy pleated multi-lobe chef toque crown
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

      // Swept hot-pink feathered crest arching gracefully backward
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

      // Sleek flamingo visor wing flair on sides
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

      // Chunky frosted white yeti brow tuft along forehead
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

      // Iconic golden crescent moon kabuto crest (kuwagata) mounted proudly on brow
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

      // Swept dark kabuto side wing flaps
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

      // Twin swept-back tactical aero side fins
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

      // Dorsal stealth spine fin
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.36), stealthMat);
      spine.position.set(0, 0.43, -0.10);
      spine.rotation.x = -0.22;
      group.add(spine);
      return { group };
    }
  }
}

export class AstronautModel {
  public readonly group: THREE.Group;

  private readonly scaleRoot: THREE.Group;
  private readonly bodyRig: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly accessoryMount: THREE.Group;
  private readonly defaultAntennaGroup: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;

  // Dynamic PBR outfit materials (recolored zero-allocation on outfit switch)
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
    // Scale root anchored precisely at y = 0 (boot soles) so all 5 sizes stand flush on ground!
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
      roughness: 0.52,
      metalness: 0.38,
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
    this.visorMat = new THREE.MeshStandardMaterial({
      color: COLOR_GOLD,
      emissive: '#6B3D00',
      emissiveIntensity: 0.35,
      metalness: 0.9,
      roughness: 0.12,
    });

    // =========================================================================
    // 1. CHUNKY STYLIZED TORSO & CHEST LCU (y = 0.72 to 1.38)
    // =========================================================================
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.28, 10, 18), this.suitMat);
    torso.scale.set(1.06, 1.0, 0.92);
    torso.position.y = 1.04;
    this.bodyRig.add(torso);

    // Pressurized waist belt & collar ring (trimColor)
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.31, 0.12, 18), this.trimMat);
    belt.position.y = 0.80;
    this.bodyRig.add(belt);

    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), titaniumMat);
    beltBuckle.position.set(0, 0.80, 0.30);
    this.bodyRig.add(beltBuckle);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 10, 20), this.trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.36;
    this.bodyRig.add(collar);

    // Chest LCU (Life Support Control Unit) mounted on front (+Z)
    const lcu = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.11), slateMat);
    lcu.position.set(0, 1.08, 0.29);
    this.bodyRig.add(lcu);

    const lcuTrim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.12), this.accentMat);
    lcuTrim.position.set(0, 1.18, 0.29);
    this.bodyRig.add(lcuTrim);

    this.lcuCyanMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    this.lcuMintMat = new THREE.MeshBasicMaterial({ color: COLOR_MINT });

    const ledCyan1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), this.lcuCyanMat);
    ledCyan1.position.set(-0.075, 1.11, 0.345);
    const ledMint1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), this.lcuMintMat);
    ledMint1.position.set(0.005, 1.11, 0.345);
    const ledCyan2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), this.lcuCyanMat);
    ledCyan2.position.set(0.08, 1.11, 0.345);
    const lcuScreen = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.055, 0.015), this.lcuMintMat);
    lcuScreen.position.set(0, 1.03, 0.345);
    this.bodyRig.add(ledCyan1, ledMint1, ledCyan2, lcuScreen);

    // =========================================================================
    // 2. LARGE PIXAR-PROPORTION HELMET + GLOSSY REFLECTIVE VISOR + ACCESSORY MOUNT
    // =========================================================================
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.66, 0);
    this.bodyRig.add(this.headGroup);

    const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.41, 28, 22), this.suitMat);
    this.headGroup.add(helmetShell);

    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 26, 20, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.24, Math.PI * 0.5),
      this.visorMat
    );
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.02, 0.085);
    this.headGroup.add(visor);

    const visorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 10, 24), slateMat);
    visorBezel.position.set(0, 0.01, 0.26);
    visorBezel.scale.set(1.06, 0.86, 1.0);
    this.headGroup.add(visorBezel);

    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.028, 8, 24, Math.PI * 0.62), this.accentMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.rotation.z = Math.PI * 0.19;
    this.headGroup.add(stripe);

    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), titaniumMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.40, 0, 0);
    this.headGroup.add(earL);

    const earR = earL.clone();
    earR.position.set(0.40, 0, 0);
    this.headGroup.add(earR);

    const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.09, 12), slateMat);
    headlamp.rotation.x = Math.PI / 2;
    headlamp.position.set(-0.34, 0.16, 0.24);
    this.headGroup.add(headlamp);

    const headlampLens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), this.lcuCyanMat);
    headlampLens.position.set(-0.34, 0.16, 0.29);
    this.headGroup.add(headlampLens);

    // Default comms whip antenna (hidden cleanly when a bespoke helmet accessory is active)
    this.defaultAntennaGroup = new THREE.Group();
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.36, 8), titaniumMat);
    antenna.position.set(0.38, 0.32, -0.06);
    antenna.rotation.z = -0.14;
    this.defaultAntennaGroup.add(antenna);

    const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), this.accentMat);
    antennaTip.position.set(0.405, 0.50, -0.06);
    this.defaultAntennaGroup.add(antennaTip);
    this.headGroup.add(this.defaultAntennaGroup);

    // Bespoke 3D helmet accessory mount
    this.accessoryMount = new THREE.Group();
    this.headGroup.add(this.accessoryMount);

    // =========================================================================
    // 3. TWIN-NOZZLE EVA BACKPACK JETPACK (-Z)
    // =========================================================================
    const packGroup = new THREE.Group();
    packGroup.position.set(0, 1.08, -0.34);
    this.bodyRig.add(packGroup);

    const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), this.suitMat);
    packGroup.add(packCore);

    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.26), this.accentMat);
    packStripe.position.y = 0.14;
    packGroup.add(packStripe);

    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.34, 8, 14), this.jetpackMat);
      tank.position.set(side * 0.24, -0.02, -0.02);
      packGroup.add(tank);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.12, 12), slateMat);
      nozzle.position.set(side * 0.16, -0.32, -0.02);
      packGroup.add(nozzle);
    }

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
    this.jetPlumeLeft.position.set(-0.16, -0.37, -0.02);
    packGroup.add(this.jetPlumeLeft);

    this.jetPlumeRight = createJetPlume();
    this.jetPlumeRight.position.set(0.16, -0.37, -0.02);
    packGroup.add(this.jetPlumeRight);

    this.jetLight = new THREE.PointLight(COLOR_CYAN, 0, 9, 1.8);
    this.jetLight.position.set(0, -0.65, -0.1);
    packGroup.add(this.jetLight);

    // =========================================================================
    // 4. ARMS WITH ACCENT SHOULDER PADS + HANDHELD MINING SCANNER
    // =========================================================================
    const buildArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.37, 1.26, 0);

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), this.accentMat);
      pivot.add(shoulder);

      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.34, 8, 12), this.suitMat);
      sleeve.position.set(side * 0.04, -0.26, 0);
      sleeve.rotation.z = side * 0.1;
      pivot.add(sleeve);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.024, 8, 14), this.trimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.06, -0.46, 0);
      pivot.add(cuff);

      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), slateMat);
      glove.position.set(side * 0.06, -0.54, 0.02);
      pivot.add(glove);

      return pivot;
    };

    this.leftArmPivot = buildArm(-1);
    this.rightArmPivot = buildArm(1);
    this.bodyRig.add(this.leftArmPivot, this.rightArmPivot);

    // Handheld Retro-NASA Mining Scanner in right hand
    const scannerGroup = new THREE.Group();
    scannerGroup.position.set(0.07, -0.56, 0.14);
    this.rightArmPivot.add(scannerGroup);

    const scannerBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.28), slateMat);
    scannerGroup.add(scannerBody);

    const scannerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), this.accentMat);
    scannerStripe.position.set(0, 0.04, -0.02);
    scannerGroup.add(scannerStripe);

    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 14), titaniumMat);
    emitterRing.position.z = 0.145;
    scannerGroup.add(emitterRing);

    this.scannerLensMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    const scannerLens = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), this.scannerLensMat);
    scannerLens.position.z = 0.15;
    scannerGroup.add(scannerLens);

    this.scannerBeamGroup = new THREE.Group();
    this.scannerBeamGroup.position.set(0, 0, 0.16);
    this.scannerBeamGroup.visible = false;
    scannerGroup.add(this.scannerBeamGroup);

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
    const beamCone = new THREE.Mesh(beamGeo, this.scannerBeamMat);
    this.scannerBeamGroup.add(beamCone);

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
    // 5. ARTICULATED LEGS & CHUNKY MAGNETIC BOOTS (soles touch y = 0.0)
    // =========================================================================
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.165, 0.72, 0);

      const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 8, 14), this.suitMat);
      legMesh.position.y = -0.28;
      pivot.add(legMesh);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), this.accentMat);
      knee.scale.set(1.0, 0.9, 0.65);
      knee.position.set(0, -0.32, 0.095);
      pivot.add(knee);

      const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.31), slateMat);
      bootBody.position.set(0, -0.60, 0.045);
      pivot.add(bootBody);

      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.34), this.accentMat);
      bootSole.position.set(0, -0.69, 0.05);
      pivot.add(bootSole);

      return pivot;
    };

    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);
    this.bodyRig.add(this.leftLegPivot, this.rightLegPivot);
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

  /**
   * Applies outfit colors, jetpack flame tint, bespoke 3D helmet accessory, and
   * character size scaling (cached by `outfitId:sizeId` so zero hot-loop work!).
   */
  public applyPilotProfile(pilot: PilotProfile): void {
    const key = `${pilot.outfitId}:${pilot.sizeId}`;
    if (key === this.appliedProfileKey) return;
    this.appliedProfileKey = key;

    const outfit = getOutfitById(pilot.outfitId);
    const sizeSpec = getSizeById(pilot.sizeId);

    // 1. Dynamically recolor all PBR suit materials
    this.suitMat.color.set(outfit.suitColor);
    this.accentMat.color.set(outfit.accentColor);
    this.trimMat.color.set(outfit.trimColor);
    this.visorMat.color.set(outfit.visorColor);
    this.visorMat.emissive.set(outfit.visorEmissive);
    this.jetpackMat.color.set(outfit.jetpackColor);

    this.jetFlameOuterMat.color.set(outfit.flameColor);
    this.tmpColor.set(outfit.flameColor).lerp(new THREE.Color('#FFFFFF'), 0.58);
    this.jetFlameInnerMat.color.copy(this.tmpColor);
    this.jetLight.color.set(outfit.flameColor);

    // 2. Swap 3D helmet accessory cleanly (disposing previous accessory GPU resources)
    this.clearAccessory();
    const built = buildHelmetAccessory(outfit.accessory, outfit.suitColor, outfit.accentColor);
    if (built.group.children.length > 0) {
      this.accessoryMount.add(built.group);
      this.accessorySpinTarget = built.spinTarget ?? null;
      this.accessoryBounceTargets = built.bounceTargets ?? [];
    }
    this.defaultAntennaGroup.visible = outfit.accessory === 'none';

    // 3. Apply character size scaling around boot sole pivot (y = 0) + chibi/giant head scale
    this.currentScaleY = sizeSpec.scaleY;
    this.scaleRoot.scale.set(sizeSpec.scaleXZ, sizeSpec.scaleY, sizeSpec.scaleXZ);
    this.headGroup.scale.setScalar(sizeSpec.headScale);
    // Keep helmet seated snugly on collar ring (y = 1.36) for any headScale!
    this.headGroup.position.y = 1.36 + 0.30 * sizeSpec.headScale;
  }

  public getCharacterHeight(): number {
    return 2.2 * this.currentScaleY;
  }

  /**
   * Writes the astronaut's current world-space forward (+Z) unit vector into `out`.
   */
  public getWorldForward(out: THREE.Vector3): THREE.Vector3 {
    return out.set(0, 0, 1).applyQuaternion(this.group.quaternion).normalize();
  }

  public update(eva: EvaState, planetPos: Vec3Tuple, dt: number, elapsedTime: number): void {
    this.group.visible = eva.active;
    if (!eva.active) return;

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    // 1. Position at eva.position and align +Y cleanly to spherical planet surface normal
    this.tmpPos.set(eva.position.x, eva.position.y, eva.position.z);
    this.tmpPlanetPos.set(planetPos.x, planetPos.y, planetPos.z);
    this.tmpNormal.copy(this.tmpPos).sub(this.tmpPlanetPos);

    if (this.tmpNormal.lengthSq() > 1e-6) {
      this.tmpNormal.normalize();
    } else {
      this.tmpNormal.set(0, 1, 0);
    }

    this.group.position.copy(this.tmpPos);

    // Canonical spherical tangent basis (shared identically with SolarSystemRenderer & EVA physics):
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

    // 2. Smooth Walk / Low-G Hop / Mining Pose Animation (zero frame-snap on jump transitions)
    const isMining = eva.miningNodeId !== null;
    const isWalking = eva.walking && eva.grounded;
    const poseLerp = 1 - Math.exp(-safeDt * 11);

    if (isWalking) {
      this.walkPhase += safeDt * 8.6;
      const swing = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.cos(this.walkPhase)) * 0.075;

      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, swing * 0.68, poseLerp);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -swing * 0.68, poseLerp);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -swing * 0.56, poseLerp);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.08, poseLerp);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
        this.rightArmPivot.rotation.x,
        isMining ? -1.35 : swing * 0.42,
        poseLerp
      );
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.08, poseLerp);
      this.bodyRig.position.y = THREE.MathUtils.lerp(this.bodyRig.position.y, bounce, poseLerp);
      this.bodyRig.rotation.z = THREE.MathUtils.lerp(this.bodyRig.rotation.z, swing * 0.04, poseLerp);
      this.bodyRig.rotation.x = THREE.MathUtils.lerp(this.bodyRig.rotation.x, 0.06, poseLerp);
    } else if (!eva.grounded) {
      const hover = Math.sin(elapsedTime * 3.4) * 0.06;
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0.26 + hover, poseLerp);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -0.18 - hover, poseLerp);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.32, poseLerp);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.24, poseLerp);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
        this.rightArmPivot.rotation.x,
        isMining ? -1.35 : -0.24,
        poseLerp
      );
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.20, poseLerp);
      this.bodyRig.position.y = THREE.MathUtils.lerp(this.bodyRig.position.y, 0.03, poseLerp);
      this.bodyRig.rotation.x = THREE.MathUtils.lerp(
        this.bodyRig.rotation.x,
        eva.jetpackFiring ? 0.12 : 0.04,
        poseLerp
      );
      this.bodyRig.rotation.z = THREE.MathUtils.lerp(this.bodyRig.rotation.z, 0, poseLerp);
    } else {
      const breath = Math.sin(elapsedTime * 2.4);
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, poseLerp);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, poseLerp);
      this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, breath * 0.04, poseLerp);
      this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.08, poseLerp);
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
        this.rightArmPivot.rotation.x,
        isMining ? -1.42 : -0.12 + breath * 0.04,
        poseLerp
      );
      this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.08, poseLerp);
      this.bodyRig.position.y = THREE.MathUtils.lerp(this.bodyRig.position.y, Math.max(0, breath * 0.015), poseLerp);
      this.bodyRig.rotation.x = THREE.MathUtils.lerp(this.bodyRig.rotation.x, 0, poseLerp);
      this.bodyRig.rotation.z = THREE.MathUtils.lerp(this.bodyRig.rotation.z, 0, poseLerp);
    }

    // Subtle curious Pixar head tilt + animated helmet accessories
    this.headGroup.rotation.y = isMining ? 0.12 : Math.sin(elapsedTime * 0.9) * 0.08;
    this.headGroup.rotation.x = isMining ? 0.10 : 0;

    if (this.accessorySpinTarget) {
      this.accessorySpinTarget.rotation.y = elapsedTime * 2.1;
    }
    if (this.accessoryBounceTargets.length > 0) {
      const wobble = isWalking ? 0.18 : 0.07;
      for (let i = 0; i < this.accessoryBounceTargets.length; i++) {
        this.accessoryBounceTargets[i].rotation.x = Math.sin(elapsedTime * 6.5 + i * 1.4) * wobble;
        this.accessoryBounceTargets[i].rotation.z = Math.cos(elapsedTime * 5.2 + i * 1.1) * wobble * 0.7;
      }
    }

    // 3. Jetpack Twin Plumes (tinted to outfit flameColor, smooth glow)
    const jetOn = eva.jetpackFiring;
    this.jetPlumeLeft.visible = jetOn;
    this.jetPlumeRight.visible = jetOn;
    if (jetOn) {
      const fL = 0.92 + 0.12 * Math.sin(elapsedTime * 18.0);
      const fR = 0.92 + 0.12 * Math.cos(elapsedTime * 19.0 + 1.1);
      this.jetPlumeLeft.scale.set(1.0, fL, 1.0);
      this.jetPlumeRight.scale.set(1.0, fR, 1.0);
      this.jetLight.intensity = 2.6;
    } else {
      this.jetLight.intensity = 0;
    }

    // 4. Handheld Mining Scanner Active Cyan Beam Cone
    this.scannerBeamGroup.visible = isMining;
    if (isMining) {
      this.scannerBeamMat.opacity = 0.28 + 0.14 * Math.sin(elapsedTime * 22.0);
      const progress = (elapsedTime * 1.9) % 1;
      const ringZ = 0.2 + progress * 2.8;
      const ringScale = 0.25 + progress * 2.15;
      this.scannerRing.position.z = ringZ;
      this.scannerRing.scale.set(ringScale, ringScale, 1);
      this.scannerLensMat.color.set('#B4FAFF');
    } else {
      this.scannerLensMat.color.set(COLOR_CYAN);
    }

    // Pulse LCU chest lights gently
    const lcuGlow = 0.72 + 0.28 * Math.sin(elapsedTime * 3.8);
    this.lcuMintMat.color.setRGB(0.22 * lcuGlow, 0.90 * lcuGlow, 0.61 * lcuGlow);
  }

  public dispose(): void {
    this.clearAccessory();
    disposeObjectTree(this.group);
  }
}
