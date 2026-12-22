import * as THREE from 'three';
import type { EvaState, Vec3Tuple } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_SLATE = '#1F2A44';
const COLOR_TITANIUM = '#9AA7BA';
const COLOR_GOLD = '#FFB020';
const COLOR_CYAN = '#2CE6FF';
const COLOR_MINT = '#38E59B';

export class AstronautModel {
  public readonly group: THREE.Group;

  private readonly bodyRig: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;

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

  constructor() {
    this.group = new THREE.Group();
    this.bodyRig = new THREE.Group();
    this.group.add(this.bodyRig);

    const ceramicMat = new THREE.MeshStandardMaterial({
      color: COLOR_CERAMIC,
      roughness: 0.38,
      metalness: 0.1,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.34,
      metalness: 0.12,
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
    const goldVisorMat = new THREE.MeshStandardMaterial({
      color: COLOR_GOLD,
      emissive: '#6B3D00',
      emissiveIntensity: 0.28,
      metalness: 0.9,
      roughness: 0.12,
    });

    // =========================================================================
    // 1. CHUNKY STYLIZED TORSO & CHEST LCU (y = 0.72 to 1.38)
    // =========================================================================
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.30, 0.28, 10, 18), ceramicMat);
    torso.scale.set(1.06, 1.0, 0.92);
    torso.position.y = 1.04;
    this.bodyRig.add(torso);

    // International-orange pressurized waist belt & collar ring
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.31, 0.12, 18), orangeMat);
    belt.position.y = 0.80;
    this.bodyRig.add(belt);

    const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.08), titaniumMat);
    beltBuckle.position.set(0, 0.80, 0.30);
    this.bodyRig.add(beltBuckle);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 10, 20), orangeMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.36;
    this.bodyRig.add(collar);

    // Chest LCU (Life Support Control Unit) mounted on front (+Z)
    const lcu = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.11), slateMat);
    lcu.position.set(0, 1.08, 0.29);
    this.bodyRig.add(lcu);

    const lcuTrim = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.12), titaniumMat);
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
    // 2. LARGE PIXAR-PROPORTION HELMET + GLOSSY REFLECTIVE GOLD VISOR
    // =========================================================================
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.66, 0);
    this.bodyRig.add(this.headGroup);

    const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.41, 28, 22), ceramicMat);
    this.headGroup.add(helmetShell);

    // Smooth metallic gold reflective visor dome embedded on front (+Z)
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 26, 20, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.24, Math.PI * 0.5),
      goldVisorMat
    );
    visor.rotation.y = Math.PI / 2;
    visor.position.set(0, 0.02, 0.085);
    this.headGroup.add(visor);

    // Dark titanium visor surround bezel
    const visorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 10, 24), slateMat);
    visorBezel.position.set(0, 0.01, 0.26);
    visorBezel.scale.set(1.06, 0.86, 1.0);
    this.headGroup.add(visorBezel);

    // Helmet top orange racing stripe & comms whip antenna
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.028, 8, 24, Math.PI * 0.62), orangeMat);
    stripe.rotation.y = Math.PI / 2;
    stripe.rotation.z = Math.PI * 0.19;
    this.headGroup.add(stripe);

    // Left ear pod + glowing cyan headlamp
    const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), titaniumMat);
    earL.rotation.z = Math.PI / 2;
    earL.position.set(-0.40, 0, 0);
    this.headGroup.add(earL);

    const earR = earL.clone();
    earR.position.set(0.40, 0, 0);
    this.headGroup.add(earR);

    const headlamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.06, 0.09, 12),
      slateMat
    );
    headlamp.rotation.x = Math.PI / 2;
    headlamp.position.set(-0.34, 0.16, 0.24);
    this.headGroup.add(headlamp);

    const headlampLens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), this.lcuCyanMat);
    headlampLens.position.set(-0.34, 0.16, 0.29);
    this.headGroup.add(headlampLens);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.36, 8), titaniumMat);
    antenna.position.set(0.38, 0.32, -0.06);
    antenna.rotation.z = -0.14;
    this.headGroup.add(antenna);

    const antennaTip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), orangeMat);
    antennaTip.position.set(0.405, 0.50, -0.06);
    this.headGroup.add(antennaTip);

    // =========================================================================
    // 3. TWIN-NOZZLE EVA BACKPACK JETPACK (-Z)
    // =========================================================================
    const packGroup = new THREE.Group();
    packGroup.position.set(0, 1.08, -0.34);
    this.bodyRig.add(packGroup);

    const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), ceramicMat);
    packGroup.add(packCore);

    const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.26), orangeMat);
    packStripe.position.y = 0.14;
    packGroup.add(packStripe);

    // Twin propellant tanks flanking backpack
    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.34, 8, 14), titaniumMat);
      tank.position.set(side * 0.24, -0.02, -0.02);
      packGroup.add(tank);

      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.075, 0.12, 12), slateMat);
      nozzle.position.set(side * 0.16, -0.32, -0.02);
      packGroup.add(nozzle);
    }

    const createJetPlume = (): THREE.Group => {
      const pGroup = new THREE.Group();
      const outerGeo = new THREE.ConeGeometry(0.11, 0.85, 12, 1, true);
      outerGeo.rotateX(Math.PI);
      outerGeo.translate(0, -0.42, 0);
      const outerMat = new THREE.MeshBasicMaterial({
        color: COLOR_GOLD,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);

      const innerGeo = new THREE.ConeGeometry(0.06, 0.55, 10);
      innerGeo.rotateX(Math.PI);
      innerGeo.translate(0, -0.27, 0);
      const innerMat = new THREE.MeshBasicMaterial({
        color: COLOR_CYAN,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const inner = new THREE.Mesh(innerGeo, innerMat);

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
    // 4. ARMS WITH INTERNATIONAL-ORANGE SHOULDER PADS + HANDHELD MINING SCANNER
    // =========================================================================
    const buildArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.37, 1.26, 0);

      // Chunky international-orange shoulder pauldron
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), orangeMat);
      pivot.add(shoulder);

      // Ceramic spacesuit sleeve
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.34, 8, 12), ceramicMat);
      sleeve.position.set(side * 0.04, -0.26, 0);
      sleeve.rotation.z = side * 0.1;
      pivot.add(sleeve);

      // Orange wrist cuff
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.024, 8, 14), orangeMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(side * 0.06, -0.46, 0);
      pivot.add(cuff);

      // Dark slate pressurized glove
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

    const scannerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), orangeMat);
    scannerStripe.position.set(0, 0.04, -0.02);
    scannerGroup.add(scannerStripe);

    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 8, 14), titaniumMat);
    emitterRing.position.z = 0.145;
    scannerGroup.add(emitterRing);

    this.scannerLensMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    const scannerLens = new THREE.Mesh(new THREE.CircleGeometry(0.048, 12), this.scannerLensMat);
    scannerLens.position.z = 0.15;
    scannerGroup.add(scannerLens);

    // Active volumetric-look cyan mining beam cone shooting forward (+Z) from scanner tip
    this.scannerBeamGroup = new THREE.Group();
    this.scannerBeamGroup.position.set(0, 0, 0.16);
    this.scannerBeamGroup.visible = false;
    scannerGroup.add(this.scannerBeamGroup);

    const beamLen = 3.2;
    const beamGeo = new THREE.ConeGeometry(0.68, beamLen, 18, 1, true);
    // Point apex at scanner (z=0), flared base outward at z = +beamLen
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

    // Inner bright laser core ray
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

    // Travelling pulse ring sliding along the scanner cone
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

      // Ceramic trouser leg
      const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.36, 8, 14), ceramicMat);
      legMesh.position.y = -0.28;
      pivot.add(legMesh);

      // Orange knee pad
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), orangeMat);
      knee.scale.set(1.0, 0.9, 0.65);
      knee.position.set(0, -0.32, 0.095);
      pivot.add(knee);

      // Chunky dark-slate magnetic space boot (bottom at local y = -0.72 -> world y = 0.0!)
      const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.18, 0.31), slateMat);
      bootBody.position.set(0, -0.60, 0.045);
      pivot.add(bootBody);

      // Orange tread sole plate resting flush at y = -0.72
      const bootSole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.34), orangeMat);
      bootSole.position.set(0, -0.69, 0.05);
      pivot.add(bootSole);

      return pivot;
    };

    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);
    this.bodyRig.add(this.leftLegPivot, this.rightLegPivot);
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
    // ref = Math.abs(up.z) < 0.92 ? (0, 0, -1) : (0, 1, 0)
    // east = cross(ref, up).normalize()
    // north = cross(up, east).normalize()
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
      // Shortest-angle yaw interpolation
      let delta = targetYaw - this.smoothYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.smoothYaw += delta * (1 - Math.exp(-safeDt * 14));
    }

    // forward = east * sin(headingYaw) + north * cos(headingYaw)
    // Astronaut visor/chest/scanner face +Z -> +forward; jetpack faces -Z -> -forward.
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
      // Smooth buoyant low-gravity jump / jetpack hover pose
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
      // Relaxed heroic idle breathing stance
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

    // Subtle curious Pixar head tilt
    this.headGroup.rotation.y = isMining ? 0.12 : Math.sin(elapsedTime * 0.9) * 0.08;
    this.headGroup.rotation.x = isMining ? 0.10 : 0;

    // 3. Jetpack Cyan-Gold Twin Plumes (smooth steady glow, zero jitter flicker)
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
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();

    this.group.traverse((obj) => {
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
}
