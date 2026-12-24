import * as THREE from 'three';
import type { PlanetId } from '../types/game';

interface RoverPalette {
  bodyColor: string;
  bodyRoughness: number;
  bodyMetalness: number;
  trimColor: string;
  accentColor: string;
  eyeGlow: string;
}

const ROVER_PALETTES: Record<PlanetId, RoverPalette> = {
  earth: {
    bodyColor: '#E8A328',
    bodyRoughness: 0.52,
    bodyMetalness: 0.28,
    trimColor: '#4E5869',
    accentColor: '#FF5A26',
    eyeGlow: '#4CF2FF',
  },
  moon: {
    bodyColor: '#E5E9F0',
    bodyRoughness: 0.36,
    bodyMetalness: 0.22,
    trimColor: '#F4BE3B',
    accentColor: '#2CE6FF',
    eyeGlow: '#2CE6FF',
  },
  mars: {
    bodyColor: '#C85B38',
    bodyRoughness: 0.58,
    bodyMetalness: 0.25,
    trimColor: '#B88940',
    accentColor: '#FF8A4C',
    eyeGlow: '#FFE066',
  },
  venus: {
    bodyColor: '#A68854',
    bodyRoughness: 0.35,
    bodyMetalness: 0.68,
    trimColor: '#3A322C',
    accentColor: '#FFB838',
    eyeGlow: '#FFB838',
  },
  mercury: {
    bodyColor: '#E4C86A',
    bodyRoughness: 0.22,
    bodyMetalness: 0.88,
    trimColor: '#CBD5E1',
    accentColor: '#FFAA22',
    eyeGlow: '#FFF08A',
  },
  titan: {
    bodyColor: '#1E3254',
    bodyRoughness: 0.42,
    bodyMetalness: 0.48,
    trimColor: '#94A3B8',
    accentColor: '#38E59B',
    eyeGlow: '#38E59B',
  },
};

function createTriangularTrackMesh(mat: THREE.Material): THREE.Mesh {
  // Classic WALL-E rounded triangular tank-tread silhouette resting flush at y = 0.0
  const s = new THREE.Shape();
  s.moveTo(-0.34, 0.0);
  s.lineTo(0.36, 0.0);
  s.quadraticCurveTo(0.45, 0.02, 0.43, 0.13);
  s.lineTo(0.14, 0.40);
  s.quadraticCurveTo(0.05, 0.46, -0.06, 0.40);
  s.lineTo(-0.38, 0.14);
  s.quadraticCurveTo(-0.44, 0.04, -0.34, 0.0);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  // Extrude spans z = 0..0.16 -> rotate Y by PI/2 so length runs along +Z forward and thickness along X!
  geo.translate(0, 0, -0.08);
  geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}

/**
 * Adorable WALL-E style planet explorer robot (~1.35 m tall, treads flush at y = 0)
 * with articulated triangular tank treads, extendable neck, expressive blinking binocular
 * stereo eyes, gestural pincer arms, cyan surface scan cone, and 6 planet-specific accessories!
 */
export class RoverModel {
  public readonly group: THREE.Group;
  public readonly planetId: PlanetId;

  private readonly chassisGroup: THREE.Group;
  private readonly neckPivot: THREE.Group;
  private readonly headPivot: THREE.Group;
  private readonly leftEyeLens: THREE.Group;
  private readonly rightEyeLens: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;

  private readonly wheels: THREE.Object3D[] = [];
  private readonly scanBeamGroup: THREE.Group;
  private readonly scanBeamMat: THREE.MeshBasicMaterial;
  private readonly scanRing: THREE.Mesh;

  // Optional animated planet accessory (e.g. Mars spinning anemometer / drill, Earth sprouting sway)
  private readonly spinAccessory: THREE.Object3D | null = null;
  private readonly swayAccessory: THREE.Object3D | null = null;

  private wheelAngle = 0;

  constructor(planetId: PlanetId) {
    this.planetId = planetId;
    this.group = new THREE.Group();

    const pal = ROVER_PALETTES[planetId];

    const bodyMat = new THREE.MeshStandardMaterial({
      color: pal.bodyColor,
      roughness: pal.bodyRoughness,
      metalness: pal.bodyMetalness,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: pal.trimColor,
      roughness: 0.42,
      metalness: 0.58,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: pal.accentColor,
      roughness: 0.36,
      metalness: 0.25,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: '#202838',
      roughness: 0.62,
      metalness: 0.52,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: '#181C24',
      roughness: 0.88,
      metalness: 0.08,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.22,
      metalness: 0.9,
    });
    const eyeGlowMat = new THREE.MeshBasicMaterial({ color: pal.eyeGlow });

    // =========================================================================
    // 1. TWIN TRIANGULAR ARTICULATED TANK TREADS (bottom sits flush at y = 0.0)
    // =========================================================================
    const wheelGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.19, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.BoxGeometry(0.205, 0.04, 0.14);

    for (const side of [-1, 1]) {
      const trackGrp = new THREE.Group();
      trackGrp.position.set(side * 0.42, 0.025, 0);
      this.group.add(trackGrp);

      const track = createTriangularTrackMesh(rubberMat);
      trackGrp.add(track);

      // Metallic side frame guard
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.52), trimMat);
      guard.position.set(side * 0.09, 0.15, 0.0);
      trackGrp.add(guard);

      // 3 visible rotating bogie/sprocket wheels inside each triangular tread
      const wheelPositions: Array<[number, number]> = [
        [0.10, 0.30],   // front drive wheel
        [0.10, -0.28],  // rear bogie wheel
        [0.32, 0.04],   // upper apex sprocket
      ];
      for (const [wy, wz] of wheelPositions) {
        const wPivot = new THREE.Group();
        wPivot.position.set(0, wy, wz);
        const wMesh = new THREE.Mesh(wheelGeo, darkMetalMat);
        const hub = new THREE.Mesh(hubGeo, chromeMat);
        wPivot.add(wMesh, hub);
        trackGrp.add(wPivot);
        this.wheels.push(wPivot);
      }
    }

    // Axle bridge connecting left & right treads
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 10), darkMetalMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.24, 0);
    this.group.add(axle);

    // =========================================================================
    // 2. WEATHERED BOXY WALL-E CUBE CHASSIS (y = 0.24 to 0.82)
    // =========================================================================
    this.chassisGroup = new THREE.Group();
    this.chassisGroup.position.set(0, 0.52, 0);
    this.group.add(this.chassisGroup);

    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.54, 0.60), bodyMat);
    this.chassisGroup.add(cube);

    // Beveled dark frame rails along top & bottom edges
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.64), trimMat);
    topFrame.position.y = 0.265;
    const botFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.055, 0.64), darkMetalMat);
    botFrame.position.y = -0.255;
    this.chassisGroup.add(topFrame, botFrame);

    // Front compactor door panel + glowing solar battery bars
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.04), darkMetalMat);
    frontPanel.position.set(0, -0.02, 0.30);
    this.chassisGroup.add(frontPanel);

    const doorPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.03), bodyMat);
    doorPlate.position.set(0, -0.08, 0.315);
    this.chassisGroup.add(doorPlate);

    // Glowing solar battery charge bars on upper front chest
    const barMatOn = new THREE.MeshBasicMaterial({ color: '#FFE066' });
    const barMatFull = new THREE.MeshBasicMaterial({ color: '#38E59B' });
    for (let b = 0; b < 5; b++) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.052, 0.068, 0.018),
        b < 4 ? barMatOn : barMatFull
      );
      bar.position.set(-0.14 + b * 0.07, 0.11, 0.322);
      this.chassisGroup.add(bar);
    }

    // Side panel hinge clasps & rear utility pack
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.44), darkMetalMat);
      rail.position.set(side * 0.33, 0.08, 0.02);
      this.chassisGroup.add(rail);
    }

    const rearPack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.14), trimMat);
    rearPack.position.set(0, 0.02, -0.34);
    this.chassisGroup.add(rearPack);

    // =========================================================================
    // 3. SLENDER EXTENDABLE NECK + EXPRESSIVE BINOCULAR STEREO EYES
    // =========================================================================
    this.neckPivot = new THREE.Group();
    this.neckPivot.position.set(0, 0.28, 0.02);
    this.chassisGroup.add(this.neckPivot);

    const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 12), darkMetalMat);
    neckCollar.position.y = 0.04;
    this.neckPivot.add(neckCollar);

    const neckStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.34, 10), chromeMat);
    neckStalk.position.set(0, 0.22, -0.02);
    neckStalk.rotation.x = 0.16;
    this.neckPivot.add(neckStalk);

    const hydraulic = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.26, 8), accentMat);
    hydraulic.position.set(0, 0.20, -0.08);
    hydraulic.rotation.x = 0.12;
    this.neckPivot.add(hydraulic);

    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.40, 0.03);
    this.neckPivot.add(this.headPivot);

    // Central eye bridge bar
    const eyeBridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.14), darkMetalMat);
    this.headPivot.add(eyeBridge);

    // Signature WALL-E binocular stereo eyes (angled slightly inward for expressive soul!)
    const buildBinocularEye = (side: -1 | 1): THREE.Group => {
      const housing = new THREE.Group();
      housing.position.set(side * 0.165, 0.01, 0.04);
      // Slight downward outer-edge tilt gives WALL-E's iconic gentle curious brow!
      housing.rotation.z = side * -0.14;

      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.138, 0.24, 16), chromeMat);
      shell.rotation.x = Math.PI / 2;
      shell.scale.set(1.08, 1.0, 0.92);
      housing.add(shell);

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 18), darkMetalMat);
      bezel.position.z = 0.12;
      bezel.scale.set(1.06, 0.92, 1.0);
      housing.add(bezel);

      // Inner animated lens group (scales vertically to blink!)
      const lensGrp = new THREE.Group();
      lensGrp.position.z = 0.125;
      housing.add(lensGrp);

      const darkGlass = new THREE.Mesh(
        new THREE.CircleGeometry(0.105, 16),
        new THREE.MeshStandardMaterial({ color: '#0B101C', roughness: 0.08, metalness: 0.45 })
      );
      lensGrp.add(darkGlass);

      const iris = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.018, 8, 18), eyeGlowMat);
      iris.position.z = 0.005;
      lensGrp.add(iris);

      const glint1 = new THREE.Mesh(
        new THREE.CircleGeometry(0.024, 10),
        new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
      );
      glint1.position.set(0.032, 0.034, 0.01);
      const glint2 = new THREE.Mesh(
        new THREE.CircleGeometry(0.012, 8),
        new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
      );
      glint2.position.set(-0.028, -0.024, 0.01);
      lensGrp.add(glint1, glint2);

      this.headPivot.add(housing);
      return lensGrp;
    };

    this.leftEyeLens = buildBinocularEye(-1);
    this.rightEyeLens = buildBinocularEye(1);

    // Translucent glowing cyan holographic scan cone projecting downward from eyes onto surface!
    this.scanBeamGroup = new THREE.Group();
    this.scanBeamGroup.position.set(0, -0.04, 0.18);
    this.scanBeamGroup.visible = false;
    this.headPivot.add(this.scanBeamGroup);

    const coneLen = 1.65;
    const coneGeo = new THREE.ConeGeometry(0.68, coneLen, 20, 1, true);
    coneGeo.translate(0, -coneLen * 0.5, 0);
    this.scanBeamMat = new THREE.MeshBasicMaterial({
      color: pal.eyeGlow,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const scanCone = new THREE.Mesh(coneGeo, this.scanBeamMat);
    scanCone.rotation.x = 0.52;
    this.scanBeamGroup.add(scanCone);

    this.scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.028, 8, 24),
      new THREE.MeshBasicMaterial({
        color: pal.eyeGlow,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.scanRing.rotation.x = Math.PI / 2;
    this.scanRing.position.set(0, -1.16, 0.78);
    this.scanBeamGroup.add(this.scanRing);

    // =========================================================================
    // 4. TWIN ARTICULATED SIDE ARMS WITH TINY 2-FINGER PINCER CLAWS
    // =========================================================================
    const buildRoverArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.36, 0.09, 0.12);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.28), trimMat);
      upper.position.set(0, 0, 0.13);
      pivot.add(upper);

      const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.08, 10), darkMetalMat);
      wrist.rotation.z = Math.PI / 2;
      wrist.position.set(0, 0, 0.29);
      pivot.add(wrist);

      // Cute 2-finger pincer claw
      for (const fSide of [-1, 1]) {
        const pincer = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.075, 0.13), chromeMat);
        pincer.position.set(fSide * 0.036, 0, 0.37);
        pincer.rotation.y = fSide * -0.18;
        pivot.add(pincer);
      }

      this.chassisGroup.add(pivot);
      return pivot;
    };

    this.leftArmPivot = buildRoverArm(-1);
    this.rightArmPivot = buildRoverArm(1);

    // =========================================================================
    // 5. 6 PLANET-SPECIFIC CUSTOM WALL-E ACCESSORIES
    // =========================================================================
    if (planetId === 'earth') {
      // SPROUT: Potted green seedling plant with 2 leafy sprouts on roof + mini solar panel!
      const potGroup = new THREE.Group();
      potGroup.position.set(-0.18, 0.30, -0.14);
      this.chassisGroup.add(potGroup);

      const terraMat = new THREE.MeshStandardMaterial({ color: '#C4623B', roughness: 0.78 });
      const soilMat = new THREE.MeshStandardMaterial({ color: '#3B281B', roughness: 0.92 });
      const leafMat = new THREE.MeshStandardMaterial({
        color: '#46D45E',
        emissive: '#145222',
        emissiveIntensity: 0.25,
        roughness: 0.45,
      });

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.068, 0.13, 12), terraMat);
      pot.position.y = 0.065;
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 10), soilMat);
      soil.position.y = 0.125;
      potGroup.add(pot, soil);

      const sproutPivot = new THREE.Group();
      sproutPivot.position.y = 0.13;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.18, 6), leafMat);
      stem.position.y = 0.09;
      sproutPivot.add(stem);

      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), leafMat);
        leaf.scale.set(1.5, 0.28, 0.72);
        leaf.position.set(side * 0.075, 0.175, 0);
        leaf.rotation.z = side * 0.42;
        sproutPivot.add(leaf);
      }
      potGroup.add(sproutPivot);
      this.swayAccessory = sproutPivot;

      // Mini angled solar panel on opposite roof corner
      const solar = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.02, 0.18),
        new THREE.MeshStandardMaterial({ color: '#1E40AF', metalness: 0.75, roughness: 0.2 })
      );
      solar.position.set(0.18, 0.34, -0.15);
      solar.rotation.x = -0.35;
      this.chassisGroup.add(solar);
    } else if (planetId === 'moon') {
      // CRATER: Crinkled gold-foil thermal trim + front regolith sample scoop!
      const foilMat = new THREE.MeshStandardMaterial({
        color: '#F4BE3B',
        roughness: 0.34,
        metalness: 0.9,
        flatShading: true,
      });
      const foilBand = new THREE.Mesh(new THREE.BoxGeometry(0.67, 0.09, 0.63), foilMat);
      foilBand.position.y = -0.18;
      this.chassisGroup.add(foilBand);

      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.16), chromeMat);
      scoop.position.set(0, -0.24, 0.41);
      scoop.rotation.x = 0.35;
      this.chassisGroup.add(scoop);
    } else if (planetId === 'mars') {
      // RUSTY: Brass dust goggles framing binocular eyes + spinning 3-cup anemometer + right-arm core drill!
      const brassMat = new THREE.MeshStandardMaterial({ color: '#D4A046', roughness: 0.28, metalness: 0.84 });
      for (const side of [-1, 1]) {
        const goggle = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.024, 8, 18), brassMat);
        goggle.position.set(side * 0.165, 0.01, 0.155);
        goggle.rotation.z = side * -0.14;
        this.headPivot.add(goggle);
      }

      // Spinning 3-cup weather anemometer mounted on back roof
      const anemMast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.32, 8), chromeMat);
      anemMast.position.set(0.18, 0.44, -0.22);
      this.chassisGroup.add(anemMast);

      const spinner = new THREE.Group();
      spinner.position.set(0.18, 0.60, -0.22);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), chromeMat);
        arm.rotation.z = Math.PI / 2;
        arm.rotation.y = a;
        arm.position.set(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07);
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6, 0, Math.PI), brassMat);
        cup.position.set(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14);
        cup.rotation.y = a;
        spinner.add(arm, cup);
      }
      this.chassisGroup.add(spinner);
      this.spinAccessory = spinner;

      // Mini rotary core drill on right arm
      const drill = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 8), chromeMat);
      drill.rotation.x = Math.PI / 2;
      drill.position.set(0, -0.02, 0.44);
      this.rightArmPivot.add(drill);
    } else if (planetId === 'venus') {
      // CINDER: Heavy armored titanium/brass heat-shield dome canopy over head + rear cooling fins!
      const shieldMat = new THREE.MeshStandardMaterial({ color: '#D4A24E', roughness: 0.28, metalness: 0.82 });
      const canopy = new THREE.Mesh(
        new THREE.SphereGeometry(0.36, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
        shieldMat
      );
      canopy.scale.set(1.18, 0.72, 1.0);
      canopy.position.set(0, 0.16, 0.02);
      this.headPivot.add(canopy);

      for (let f = -2; f <= 2; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.16), shieldMat);
        fin.position.set(f * 0.11, 0.04, -0.44);
        this.chassisGroup.add(fin);
      }
    } else if (planetId === 'mercury') {
      // HELIOS: Tilted golden parabolic solar parasol umbrella mounted over head!
      const parasolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.65, 8), chromeMat);
      parasolPole.position.set(-0.20, 0.56, -0.18);
      parasolPole.rotation.z = -0.15;
      this.chassisGroup.add(parasolPole);

      const goldMirrorMat = new THREE.MeshStandardMaterial({
        color: '#FFD24D',
        emissive: '#6E4200',
        emissiveIntensity: 0.3,
        metalness: 0.95,
        roughness: 0.12,
        side: THREE.DoubleSide,
      });
      const umbrella = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
        goldMirrorMat
      );
      umbrella.position.set(-0.08, 0.90, -0.10);
      umbrella.rotation.set(0.24, 0, -0.18);
      this.chassisGroup.add(umbrella);
    } else {
      // FROSTY (Titan): Curved front snow-plow + glowing emerald liquid-methane sample cylinder on back!
      const plow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.16, 16, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
        chromeMat
      );
      plow.position.set(0, -0.22, 0.24);
      plow.rotation.y = Math.PI;
      this.chassisGroup.add(plow);

      const methaneMat = new THREE.MeshStandardMaterial({
        color: '#38E59B',
        emissive: '#10B981',
        emissiveIntensity: 1.5,
        roughness: 0.15,
        transparent: true,
        opacity: 0.88,
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 14), methaneMat);
      cyl.position.set(0, 0.16, -0.44);
      const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 14), darkMetalMat);
      capTop.position.set(0, 0.37, -0.44);
      const capBot = capTop.clone();
      capBot.position.y = -0.05;
      this.chassisGroup.add(cyl, capTop, capBot);
    }
  }

  public update(
    dt: number,
    elapsedTime: number,
    isScanning: boolean,
    moveSpeed: number,
    excitedGreeting = false
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const lerpF = 1 - Math.exp(-safeDt * 10);

    // 1. Rotate triangular tank tread wheels when rolling
    if (moveSpeed > 0.05) {
      this.wheelAngle += moveSpeed * safeDt * 4.5;
      for (let i = 0; i < this.wheels.length; i++) {
        this.wheels[i].rotation.x = this.wheelAngle;
      }
    }

    // 2. Cute chassis bounce (happy hop when greeting boss, gentle roll bob when moving)
    const rollBob = excitedGreeting
      ? Math.abs(Math.sin(elapsedTime * 7.2)) * 0.055
      : moveSpeed > 0.05
        ? Math.sin(elapsedTime * 11.0) * 0.018
        : Math.sin(elapsedTime * 2.5) * 0.008;
    this.chassisGroup.position.y = THREE.MathUtils.lerp(this.chassisGroup.position.y, 0.52 + rollBob, lerpF);

    // 3. Expressive articulated neck & binocular head look-around
    const targetNeckY = excitedGreeting ? 0.42 : isScanning ? 0.38 : 0.28;
    this.neckPivot.position.y = THREE.MathUtils.lerp(this.neckPivot.position.y, targetNeckY, lerpF);

    const headYaw = excitedGreeting
      ? Math.sin(elapsedTime * 2.4) * 0.16
      : isScanning
        ? Math.sin(elapsedTime * 1.9) * 0.46
        : Math.sin(elapsedTime * 0.9) * 0.18;
    const headPitch = excitedGreeting
      ? -0.22 + Math.sin(elapsedTime * 4.5) * 0.06
      : isScanning
        ? 0.24 + Math.sin(elapsedTime * 3.1) * 0.08
        : Math.sin(elapsedTime * 1.4) * 0.06;
    const headTilt = excitedGreeting
      ? Math.sin(elapsedTime * 3.6) * 0.18
      : isScanning
        ? Math.cos(elapsedTime * 1.5) * 0.12
        : Math.sin(elapsedTime * 1.1) * 0.05;

    this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, headYaw, lerpF);
    this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, headPitch, lerpF);
    this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, headTilt, lerpF);

    // 4. Periodic expressive WALL-E eye blinks (happy faster blinks when greeting!)
    const blinkPeriod = excitedGreeting ? 1.55 : 3.4;
    const blinkPhase = elapsedTime % blinkPeriod;
    const blinkThreshold = blinkPeriod - 0.14;
    const eyeScaleY =
      blinkPhase > blinkThreshold
        ? Math.max(0.1, Math.abs(blinkPhase - (blinkPeriod - 0.07)) / 0.07)
        : 1.0;
    this.leftEyeLens.scale.y = eyeScaleY;
    this.rightEyeLens.scale.y = eyeScaleY;

    // 5. Little pincer arms wave cheerfully on excitedGreeting, gesture when scanning, or tuck forward when rolling
    const lArmTargetX = excitedGreeting
      ? -1.25 + Math.sin(elapsedTime * 11.5) * 0.42
      : isScanning
        ? -0.45 + Math.sin(elapsedTime * 6.5) * 0.22
        : 0.08;
    const rArmTargetX = excitedGreeting
      ? -1.25 + Math.sin(elapsedTime * 11.5 + Math.PI * 0.7) * 0.42
      : isScanning
        ? -0.45 + Math.cos(elapsedTime * 6.5) * 0.22
        : 0.08;
    const lArmTargetZ = excitedGreeting ? -0.35 + Math.sin(elapsedTime * 11.5) * 0.22 : 0;
    const rArmTargetZ = excitedGreeting ? 0.35 - Math.sin(elapsedTime * 11.5) * 0.22 : 0;

    this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, lArmTargetX, lerpF);
    this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, rArmTargetX, lerpF);
    this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, lArmTargetZ, lerpF);
    this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, rArmTargetZ, lerpF);

    // 6. Glowing cyan holographic ground scan cone (suppressed during friendly greeting)
    const showScan = isScanning && !excitedGreeting;
    this.scanBeamGroup.visible = showScan;
    if (showScan) {
      this.scanBeamMat.opacity = 0.22 + 0.12 * Math.sin(elapsedTime * 12.0);
      const pulse = 0.82 + 0.24 * Math.sin(elapsedTime * 4.5);
      this.scanRing.scale.set(pulse, pulse, 1);
      this.scanRing.rotation.z = elapsedTime * 2.2;
    }

    // 7. Planet-specific accessory animations (Mars anemometer spin, Earth seedling sway)
    if (this.spinAccessory) {
      this.spinAccessory.rotation.y += safeDt * (excitedGreeting ? 7.5 : 4.2);
    }
    if (this.swayAccessory) {
      this.swayAccessory.rotation.z = Math.sin(elapsedTime * (excitedGreeting ? 6.0 : 2.8)) * 0.14;
    }
  }

  public dispose(): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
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
}
