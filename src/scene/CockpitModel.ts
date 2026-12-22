import * as THREE from 'three';
import type { BrakingZone, RadarTelemetry, ShipPhysicsState } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_DASH_SLATE = '#151D33';
const COLOR_TITANIUM = '#8B98AE';
const COLOR_CYAN = '#2CE6FF';
const COLOR_GOLD = '#FFB020';
const COLOR_MINT = '#38E59B';
const COLOR_DANGER = '#FF3355';

const ZONE_COLORS: Record<BrakingZone, THREE.Color> = {
  CRUISE: new THREE.Color(COLOR_CYAN),
  PREPARE: new THREE.Color(COLOR_GOLD),
  BRAKE_NOW: new THREE.Color(COLOR_ORANGE),
  OVERSHOOT: new THREE.Color(COLOR_DANGER),
  APPROACH_SAFE: new THREE.Color(COLOR_MINT),
};

function makeDashPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D context for cockpit dash texture');
  }

  // Matte dark-slate Retro-NASA instrument console base
  ctx.fillStyle = COLOR_DASH_SLATE;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle recessed panel borders
  ctx.strokeStyle = '#2A3758';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 300, 220);
  ctx.strokeRect(344, 18, 336, 220);
  ctx.strokeRect(706, 18, 300, 220);

  // Left bank: analog circular Retro-NASA attitude & pressure gauges
  const drawDial = (cx: number, cy: number, r: number, accent: string, label: string) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0B1020';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#4B5B7C';
    ctx.stroke();

    // Tick marks
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 11), cy + Math.sin(a) * (r - 11));
      ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.strokeStyle = i > 8 ? COLOR_ORANGE : '#88A2C8';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Glowing needle
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + r * 0.56, cy - r * 0.42);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = COLOR_CERAMIC;
    ctx.fill();

    ctx.fillStyle = '#9BB0D4';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r + 18);
    ctx.restore();
  };

  drawDial(95, 118, 46, COLOR_CYAN, 'PROP PSI');
  drawDial(228, 118, 46, COLOR_GOLD, 'GYRO SAS');

  // Center console stencil & caution hazard trim
  ctx.fillStyle = '#0D1324';
  ctx.fillRect(364, 38, 296, 178);
  ctx.fillStyle = '#2CE6FF';
  ctx.font = 'bold 16px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SPACE ENTHUSIAST HOLO-GLOBE', 512, 206);

  // Right bank: toggle switch bank & telemetry screen
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(728, 38, 256, 86);
  ctx.strokeStyle = COLOR_CYAN;
  ctx.lineWidth = 2;
  ctx.strokeRect(728, 38, 256, 86);

  // Waveform lines on right CRT screen
  ctx.beginPath();
  ctx.moveTo(740, 82);
  for (let x = 0; x <= 232; x += 8) {
    const y = 82 + Math.sin(x * 0.08) * 18 + Math.cos(x * 0.21) * 7;
    ctx.lineTo(740 + x, y);
  }
  ctx.strokeStyle = COLOR_MINT;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Tactile switch grid below CRT
  for (let i = 0; i < 6; i++) {
    const sx = 744 + i * 42;
    ctx.fillStyle = '#2A3654';
    ctx.fillRect(sx, 148, 24, 48);
    ctx.fillStyle = i % 3 === 0 ? COLOR_ORANGE : COLOR_CERAMIC;
    ctx.fillRect(sx + 5, 155 + (i % 2) * 14, 14, 16);
  }

  // Retro international-orange caution stripes at outer edges
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 0, 1024, 9);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class CockpitModel {
  public readonly group: THREE.Group;

  private readonly dashTexture: THREE.CanvasTexture;
  private readonly throttlePivot: THREE.Group;
  private readonly stickPivot: THREE.Group;

  // Holographic 3D Glass-Globe Radar Pedestal
  private readonly holoArrowPivot: THREE.Group;
  private readonly holoArrowMat: THREE.MeshStandardMaterial;
  private readonly holoRingMat: THREE.MeshBasicMaterial;
  private readonly holoWireMat: THREE.MeshBasicMaterial;
  private readonly holoRetroMarker: THREE.Mesh;
  private readonly holoGlobeSpin: THREE.Group;
  private readonly holoLight: THREE.PointLight;

  // Physical glowing status lamps on dashboard brow
  private readonly lampEngineMat: THREE.MeshStandardMaterial;
  private readonly lampHeatMat: THREE.MeshStandardMaterial;
  private readonly lampBrakeMat: THREE.MeshStandardMaterial;
  private readonly lampChuteMat: THREE.MeshStandardMaterial;
  private readonly lampGearMat: THREE.MeshStandardMaterial;
  private readonly fuelBarMesh: THREE.Mesh;
  private readonly fuelBarMat: THREE.MeshBasicMaterial;

  // Reusable scratch math objects
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpAxisX = new THREE.Vector3(1, 0, 0);
  private readonly tmpColor = new THREE.Color();

  constructor() {
    this.group = new THREE.Group();
    this.dashTexture = makeDashPanelTexture();

    const ceramicMat = new THREE.MeshStandardMaterial({
      color: COLOR_CERAMIC,
      roughness: 0.42,
      metalness: 0.14,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: COLOR_DASH_SLATE,
      roughness: 0.56,
      metalness: 0.32,
    });
    const dashFaceMat = new THREE.MeshStandardMaterial({
      map: this.dashTexture,
      roughness: 0.5,
      metalness: 0.25,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: COLOR_TITANIUM,
      roughness: 0.34,
      metalness: 0.78,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.36,
      metalness: 0.12,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#0D1324',
      roughness: 0.62,
      metalness: 0.4,
    });

    // =========================================================================
    // 1. CURVED RETRO-NASA CANOPY FRAME STRUTS & OVERHEAD GRAB HANDLES
    // =========================================================================
    // Wide panoramic arch leaving the entire front-center sightline crystal clear!
    const createCurvedStrut = (pts: THREE.Vector3[], radius: number, mat: THREE.Material): THREE.Mesh => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 24, radius, 10, false);
      return new THREE.Mesh(geo, mat);
    };

    // Left & Right sweeping A-pillars framing the wide canopy
    for (const side of [-1, 1]) {
      const aPillar = createCurvedStrut(
        [
          new THREE.Vector3(side * 0.98, -0.58, -0.68),
          new THREE.Vector3(side * 1.12, -0.05, -0.92),
          new THREE.Vector3(side * 0.96, 0.54, -0.78),
          new THREE.Vector3(side * 0.56, 0.78, -0.42),
          new THREE.Vector3(side * 0.44, 0.84, 0.22),
        ],
        0.044,
        ceramicMat
      );
      this.group.add(aPillar);

      // Sleek inner titanium trim rail alongside A-pillar
      const innerRail = createCurvedStrut(
        [
          new THREE.Vector3(side * 0.94, -0.52, -0.66),
          new THREE.Vector3(side * 1.07, -0.05, -0.88),
          new THREE.Vector3(side * 0.91, 0.52, -0.74),
        ],
        0.018,
        titaniumMat
      );
      this.group.add(innerRail);

      // Lower side window sill bolster
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 1.15), slateMat);
      sill.position.set(side * 1.04, -0.62, -0.25);
      sill.rotation.z = side * 0.14;
      this.group.add(sill);

      // Overhead tactile Retro-NASA international-orange grab handle
      const grabHandle = createCurvedStrut(
        [
          new THREE.Vector3(side * 0.58, 0.72, -0.56),
          new THREE.Vector3(side * 0.50, 0.65, -0.48),
          new THREE.Vector3(side * 0.34, 0.67, -0.46),
          new THREE.Vector3(side * 0.28, 0.76, -0.52),
        ],
        0.022,
        orangeMat
      );
      this.group.add(grabHandle);
    }

    // Overhead curved brow arch connecting left & right A-pillars high above viewport
    const topArch = createCurvedStrut(
      [
        new THREE.Vector3(-0.96, 0.54, -0.78),
        new THREE.Vector3(-0.48, 0.78, -0.78),
        new THREE.Vector3(0.0, 0.84, -0.76),
        new THREE.Vector3(0.48, 0.78, -0.78),
        new THREE.Vector3(0.96, 0.54, -0.78),
      ],
      0.048,
      ceramicMat
    );
    this.group.add(topArch);

    // Subtle orange centerline canopy alignment pip on top arch
    const topPip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.09), orangeMat);
    topPip.position.set(0, 0.80, -0.76);
    this.group.add(topPip);

    // Ultra-subtle curved tinted glass canopy dome (glint only, completely unobstructed)
    const canopyGlassGeo = new THREE.SphereGeometry(1.38, 28, 18, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.18, Math.PI * 0.56);
    const canopyGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#7CE4FF',
      transparent: true,
      opacity: 0.045,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const canopyGlass = new THREE.Mesh(canopyGlassGeo, canopyGlassMat);
    canopyGlass.rotation.y = Math.PI;
    canopyGlass.position.set(0, 0.02, 0.12);
    this.group.add(canopyGlass);

    // =========================================================================
    // 2. TACTILE ANGLED DARK-SLATE LOWER DASHBOARD (#151D33)
    // =========================================================================
    const dashGroup = new THREE.Group();
    dashGroup.position.set(0, -0.58, -0.92);
    this.group.add(dashGroup);

    // Main angled instrument deck
    const mainDash = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.34, 0.46), slateMat);
    mainDash.rotation.x = -0.34;
    dashGroup.add(mainDash);

    // Illuminated front instrument panel plate
    const facePlate = new THREE.Mesh(new THREE.PlaneGeometry(1.80, 0.30), dashFaceMat);
    facePlate.position.set(0, 0.02, 0.236);
    facePlate.rotation.x = -0.34;
    dashGroup.add(facePlate);

    // Top glare-shield brow with beveled ceramic-white front lip
    const glareShield = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.055, 0.54), darkTrimMat);
    glareShield.position.set(0, 0.175, -0.02);
    dashGroup.add(glareShield);

    const browTrim = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.022, 0.04), ceramicMat);
    browTrim.position.set(0, 0.195, 0.24);
    dashGroup.add(browTrim);

    // Recessed fuel gauge strip along brow center-left
    const fuelBg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.02), darkTrimMat);
    fuelBg.position.set(-0.46, 0.21, 0.19);
    dashGroup.add(fuelBg);

    this.fuelBarMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    const fuelBarGeo = new THREE.BoxGeometry(0.30, 0.016, 0.024);
    fuelBarGeo.translate(0.15, 0, 0); // anchor on left edge so scale.x shrinks rightward
    this.fuelBarMesh = new THREE.Mesh(fuelBarGeo, this.fuelBarMat);
    this.fuelBarMesh.position.set(-0.61, 0.21, 0.194);
    dashGroup.add(this.fuelBarMesh);

    // 5 Glowing physical status lamps mounted cleanly on the right-side brow
    const createStatusLamp = (x: number, colorHex: string): THREE.MeshStandardMaterial => {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.15,
        roughness: 0.25,
        metalness: 0.1,
      });
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.025, 12), titaniumMat);
      housing.position.set(x, 0.21, 0.17);
      housing.rotation.x = 0.45;
      dashGroup.add(housing);

      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), mat);
      lens.position.set(x, 0.218, 0.178);
      dashGroup.add(lens);
      return mat;
    };

    this.lampEngineMat = createStatusLamp(0.28, COLOR_ORANGE);
    this.lampHeatMat = createStatusLamp(0.37, COLOR_DANGER);
    this.lampBrakeMat = createStatusLamp(0.46, COLOR_CYAN);
    this.lampChuteMat = createStatusLamp(0.55, COLOR_GOLD);
    this.lampGearMat = createStatusLamp(0.64, COLOR_MINT);

    // =========================================================================
    // 3. MOVING LEFT-SIDE PHYSICAL THROTTLE LEVER
    // =========================================================================
    const throttleBase = new THREE.Group();
    throttleBase.position.set(-0.66, -0.52, -0.64);
    this.group.add(throttleBase);

    const quadrant = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.34), darkTrimMat);
    throttleBase.add(quadrant);

    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.26), titaniumMat);
    slot.position.y = 0.082;
    throttleBase.add(slot);

    this.throttlePivot = new THREE.Group();
    this.throttlePivot.position.set(0, 0.02, 0);
    throttleBase.add(this.throttlePivot);

    const throttleArm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.22, 10), titaniumMat);
    throttleArm.position.y = 0.11;
    this.throttlePivot.add(throttleArm);

    // Tactile international-orange horizontal T-grip handle
    const throttleGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 14), orangeMat);
    throttleGrip.rotation.z = Math.PI / 2;
    throttleGrip.position.y = 0.22;
    this.throttlePivot.add(throttleGrip);

    const gripEndL = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 8), ceramicMat);
    gripEndL.position.set(-0.08, 0.22, 0);
    const gripEndR = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 8), ceramicMat);
    gripEndR.position.set(0.08, 0.22, 0);
    this.throttlePivot.add(gripEndL, gripEndR);

    // Right-side tactile flight stick (subtle tilt with ship angularVelocity)
    const stickBase = new THREE.Group();
    stickBase.position.set(0.66, -0.54, -0.64);
    this.group.add(stickBase);

    const stickBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.10, 14), darkTrimMat);
    stickBase.add(stickBoot);

    this.stickPivot = new THREE.Group();
    this.stickPivot.position.y = 0.04;
    stickBase.add(this.stickPivot);

    const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 10), titaniumMat);
    stickShaft.position.y = 0.09;
    this.stickPivot.add(stickShaft);

    const stickHead = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), slateMat);
    stickHead.position.y = 0.19;
    this.stickPivot.add(stickHead);

    const triggerBtn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.022), orangeMat);
    triggerBtn.position.set(0, 0.21, 0.03);
    this.stickPivot.add(triggerBtn);

    // =========================================================================
    // 4. 3D HOLOGRAPHIC GLASS-GLOBE RADAR PEDESTAL (CENTER-DASH)
    // =========================================================================
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, -0.37, -0.84);
    this.group.add(pedestalGroup);

    // Machined titanium & slate circular pedestal mount
    const pedFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.06, 24), slateMat);
    pedFoot.position.y = -0.155;
    pedestalGroup.add(pedFoot);

    const pedCollar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.016, 10, 24), titaniumMat);
    pedCollar.rotation.x = Math.PI / 2;
    pedCollar.position.y = -0.125;
    pedestalGroup.add(pedCollar);

    // Glowing cyan holo-emitter ring at pedestal throat
    this.holoRingMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.009, 8, 24), this.holoRingMat);
    emitterRing.rotation.x = Math.PI / 2;
    emitterRing.position.y = -0.115;
    pedestalGroup.add(emitterRing);

    // Translucent glass sphere encasing the hologram
    const globeRadius = 0.145;
    const glassGlobeMat = new THREE.MeshPhysicalMaterial({
      color: '#5BEAFF',
      transparent: true,
      opacity: 0.14,
      roughness: 0.08,
      metalness: 0.1,
      depthWrite: false,
    });
    const glassGlobe = new THREE.Mesh(new THREE.SphereGeometry(globeRadius, 24, 18), glassGlobeMat);
    pedestalGroup.add(glassGlobe);

    // Rotating inner wireframe cyan cage + equatorial ring
    this.holoGlobeSpin = new THREE.Group();
    pedestalGroup.add(this.holoGlobeSpin);

    this.holoWireMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const wireSphere = new THREE.Mesh(new THREE.SphereGeometry(globeRadius * 0.96, 14, 10), this.holoWireMat);
    this.holoGlobeSpin.add(wireSphere);

    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(globeRadius * 1.03, 0.0055, 8, 36), this.holoRingMat);
    eqRing.rotation.x = Math.PI / 2;
    pedestalGroup.add(eqRing);

    // Subtle vertical cross-ring marking nose axis (-Z)
    const meridianRing = new THREE.Mesh(new THREE.TorusGeometry(globeRadius * 0.98, 0.003, 6, 32), this.holoRingMat);
    meridianRing.rotation.y = Math.PI / 2;
    pedestalGroup.add(meridianRing);

    // Actual 3D Glowing Target Direction Arrow rotating live inside the glass globe!
    // Built aligned along +Y so setFromUnitVectors((0,1,0), dir) points it cleanly!
    this.holoArrowPivot = new THREE.Group();
    pedestalGroup.add(this.holoArrowPivot);

    this.holoArrowMat = new THREE.MeshStandardMaterial({
      color: COLOR_CYAN,
      emissive: COLOR_CYAN,
      emissiveIntensity: 1.85,
      roughness: 0.2,
      metalness: 0.15,
    });

    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.115, 12), this.holoArrowMat);
    arrowShaft.position.y = 0.015;
    this.holoArrowPivot.add(arrowShaft);

    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.068, 14), this.holoArrowMat);
    arrowHead.position.y = 0.095;
    this.holoArrowPivot.add(arrowHead);

    const arrowTail = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16), this.holoArrowMat);
    arrowTail.rotation.x = Math.PI / 2;
    arrowTail.position.y = -0.042;
    this.holoArrowPivot.add(arrowTail);

    // Subtle miniature retrograde diamond marker orbiting inner globe along localRetroDir
    const retroMat = new THREE.MeshBasicMaterial({
      color: COLOR_GOLD,
      transparent: true,
      opacity: 0.88,
    });
    this.holoRetroMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), retroMat);
    pedestalGroup.add(this.holoRetroMarker);

    // Soft cockpit instrument bounce light so dashboard & lever always look crisp in deep shadow
    this.holoLight = new THREE.PointLight(COLOR_CYAN, 0.9, 2.8, 1.4);
    this.holoLight.position.set(0, -0.22, -0.68);
    this.group.add(this.holoLight);

    const cabinFill = new THREE.PointLight('#D8E6FF', 0.45, 3.2, 1.6);
    cabinFill.position.set(0, 0.42, -0.2);
    this.group.add(cabinFill);
  }

  public update(ship: ShipPhysicsState, radar: RadarTelemetry, elapsedTime: number): void {
    // 1. Physical left-side throttle lever tilts smoothly forward as throttle increases (0..1)
    // At throttle=0: angled back (+0.52 rad); at throttle=1: pushed forward (-0.52 rad)
    this.throttlePivot.rotation.x = THREE.MathUtils.lerp(0.52, -0.52, THREE.MathUtils.clamp(ship.throttle, 0, 1));

    // 2. Subtle right-hand flight stick movement responding to angular velocity
    this.stickPivot.rotation.x = THREE.MathUtils.clamp(ship.angularVelocity.x * 0.28, -0.32, 0.32);
    this.stickPivot.rotation.z = THREE.MathUtils.clamp(-ship.angularVelocity.z * 0.28, -0.32, 0.32);

    // 3. Dashboard fuel bar
    const fuelFrac = ship.maxCoreFuel > 0 ? THREE.MathUtils.clamp(ship.coreFuel / ship.maxCoreFuel, 0, 1) : 0;
    this.fuelBarMesh.scale.x = Math.max(0.001, fuelFrac);
    if (fuelFrac < 0.2) {
      this.fuelBarMat.color.set(COLOR_DANGER);
    } else if (fuelFrac < 0.45) {
      this.fuelBarMat.color.set(COLOR_GOLD);
    } else {
      this.fuelBarMat.color.set(COLOR_CYAN);
    }

    // 4. Physical status lamps
    const engineLit = ship.throttle > 0.02 || (ship.boostersAttached && ship.boostersIgnited && ship.boosterFuel > 0);
    this.lampEngineMat.emissiveIntensity = engineLit ? 1.8 : 0.12;

    const heatHot = ship.temperature > 650;
    this.lampHeatMat.emissiveIntensity = heatHot
      ? 1.4 + 1.1 * Math.sin(elapsedTime * 14.0)
      : ship.temperature > 500
        ? 0.65
        : 0.1;

    this.lampBrakeMat.emissiveIntensity = ship.brakingActive || ship.retroThrustersActive ? 2.1 : 0.12;
    this.lampChuteMat.emissiveIntensity =
      ship.chuteState === 'OPEN' ? 1.8 : ship.chuteState === 'DEPLOYING' ? 1.1 + 0.8 * Math.sin(elapsedTime * 10) : 0.1;
    this.lampGearMat.emissiveIntensity = ship.legsDeployed ? 1.85 : 0.1;

    // 5. 3D Holographic Glass-Globe Radar Pedestal
    this.holoGlobeSpin.rotation.y = elapsedTime * 0.35;

    const hasTarget = radar.targetId !== null;
    this.holoArrowPivot.visible = hasTarget;

    const zoneColor = ZONE_COLORS[radar.zone] ?? ZONE_COLORS.CRUISE;
    const isUrgent = radar.zone === 'BRAKE_NOW' || radar.zone === 'OVERSHOOT';
    const pulse = isUrgent ? 0.65 + 0.55 * Math.sin(elapsedTime * (radar.zone === 'OVERSHOOT' ? 14.0 : 8.5)) : 1.0;

    this.tmpColor.copy(zoneColor);
    this.holoArrowMat.color.copy(this.tmpColor);
    this.holoArrowMat.emissive.copy(this.tmpColor);
    this.holoArrowMat.emissiveIntensity = 1.65 * pulse;
    this.holoRingMat.color.copy(this.tmpColor);
    this.holoWireMat.color.copy(this.tmpColor);
    this.holoLight.color.copy(this.tmpColor);
    this.holoLight.intensity = 0.85 * (0.85 + 0.25 * pulse);

    if (hasTarget) {
      // Map ship-local target direction (+X right, +Y nose, +Z dorsal)
      // into cockpit-local coordinates (+X right, +Y up, -Z forward):
      // cockpitDir = (localTargetDir.x, localTargetDir.z, -localTargetDir.y)
      this.tmpDir.set(radar.localTargetDir.x, radar.localTargetDir.z, -radar.localTargetDir.y);
      const lenSq = this.tmpDir.lengthSq();
      if (lenSq > 1e-6) {
        this.tmpDir.divideScalar(Math.sqrt(lenSq));
        // Handle exact anti-parallel (-Y) edge case cleanly
        if (this.tmpDir.y < -0.9999) {
          this.holoArrowPivot.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
        } else {
          this.holoArrowPivot.quaternion.setFromUnitVectors(this.tmpUp, this.tmpDir);
        }
      }
    }

    // Position inner retrograde diamond marker when moving in space
    const retroLenSq =
      radar.localRetroDir.x * radar.localRetroDir.x +
      radar.localRetroDir.y * radar.localRetroDir.y +
      radar.localRetroDir.z * radar.localRetroDir.z;
    if (retroLenSq > 0.01 && ship.speed > 5) {
      this.holoRetroMarker.visible = true;
      this.tmpDir
        .set(radar.localRetroDir.x, radar.localRetroDir.z, -radar.localRetroDir.y)
        .normalize()
        .multiplyScalar(0.118);
      this.holoRetroMarker.position.copy(this.tmpDir);
      this.holoRetroMarker.rotation.y = elapsedTime * 2.4;
    } else {
      this.holoRetroMarker.visible = false;
    }
  }

  public dispose(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });

    this.dashTexture.dispose();
  }
}
