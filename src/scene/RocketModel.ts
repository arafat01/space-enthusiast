import * as THREE from 'three';
import type { DetachedPart, ShipPhysicsState } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_NAVY = '#0B1020';
const COLOR_SLATE = '#222B3F';
const COLOR_TITANIUM = '#9BA7BA';
const COLOR_CYAN = '#2CE6FF';
const COLOR_GOLD = '#FFB020';

// Shared procedural texture cache so detached parts reuse GPU textures cleanly
interface SharedRocketTextures {
  coreHull: THREE.CanvasTexture;
  coreBump: THREE.CanvasTexture;
  boosterHull: THREE.CanvasTexture;
  fairingHull: THREE.CanvasTexture;
  capsuleHull: THREE.CanvasTexture;
  chuteCanopy: THREE.CanvasTexture;
}

let cachedTextures: SharedRocketTextures | null = null;
let textureRefCount = 0;

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context for procedural rocket texture');
  }
  return [canvas, ctx];
}

function makeCoreHullTextures(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const w = 1024;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);
  const [bCanvas, bCtx] = createCanvas(w, h);

  // Ceramic-white base
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical warm-ceramic shading variation
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#FAF8F3');
  grad.addColorStop(0.5, '#F2EEE5');
  grad.addColorStop(1, '#E5DFD3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Neutral gray bump base
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Subtle ceramic panel blocks (tactile quilted tiles)
  const cols = 12;
  const rows = 14;
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = ((r * 7 + c * 13) % 5) * 2 - 4;
      ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade * 0.012})` : `rgba(30,40,65,${-shade * 0.008})`;
      ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  // International-orange Retro-NASA upper & lower livery bands
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, h * 0.12, w, h * 0.095);
  ctx.fillRect(0, h * 0.77, w, h * 0.065);

  // Crisp navy accent stripes bordering orange bands
  ctx.fillStyle = COLOR_NAVY;
  ctx.fillRect(0, h * 0.22, w, h * 0.018);
  ctx.fillRect(0, h * 0.745, w, h * 0.015);

  // Classic Saturn-V roll-pattern checkerboard band near base
  const checkY = h * 0.855;
  const checkH = h * 0.07;
  const checkCols = 8;
  const checkW = w / checkCols;
  for (let i = 0; i < checkCols; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#151D33' : COLOR_CERAMIC;
    ctx.fillRect(i * checkW, checkY, checkW, checkH);
  }

  // Vertical titanium instrumentation stripes
  ctx.fillStyle = '#8894A8';
  ctx.fillRect(w * 0.24, h * 0.05, w * 0.025, h * 0.88);
  ctx.fillRect(w * 0.74, h * 0.05, w * 0.025, h * 0.88);

  // Crisp "SPACE ENTHUSIAST" mission stencil printed on front (+Z) & back (-Z)
  ctx.save();
  ctx.fillStyle = '#18223A';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPACE', w * 0.5, h * 0.45);
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(w * 0.36, h * 0.49, w * 0.28, 6);
  ctx.fillStyle = '#18223A';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('ENTHUSIAST', w * 0.5, h * 0.54);
  ctx.restore();

  // Panel seam lines & rivets on both albedo and bump maps
  ctx.strokeStyle = 'rgba(26, 35, 58, 0.24)';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 3;

  for (let r = 1; r < rows; r++) {
    const y = r * rh;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y);
    bCtx.stroke();
  }

  for (let c = 0; c < cols; c++) {
    const x = c * cw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();

    // Rivet dots along seams
    for (let r = 0; r < rows; r++) {
      const y = r * rh + rh * 0.5;
      ctx.fillStyle = 'rgba(40, 50, 75, 0.3)';
      ctx.beginPath();
      ctx.arc(x + 8, y, 2.2, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = '#B8B8B8';
      bCtx.beginPath();
      bCtx.arc(x + 8, y, 2.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;

  return { map, bump };
}

function makeBoosterTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 0, 512, 512);

  // Orange SRB upper & lower rings
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 48, 512, 62);
  ctx.fillRect(0, 405, 512, 46);

  // Dark segmented solid motor casing rings
  ctx.fillStyle = '#2A3347';
  for (let y = 140; y <= 360; y += 72) {
    ctx.fillRect(0, y, 512, 9);
  }

  // Vertical panel seams
  ctx.strokeStyle = 'rgba(20, 28, 46, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Hazard stripe near nozzle skirt
  ctx.fillStyle = '#182034';
  ctx.fillRect(0, 462, 512, 34);
  ctx.fillStyle = COLOR_GOLD;
  for (let x = 0; x < 512; x += 48) {
    ctx.fillRect(x, 468, 22, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeFairingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 0, 512, 512);

  // Bold orange nose tip & mid chevron stripe
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 0, 512, 110);
  ctx.fillRect(0, 390, 512, 42);

  // Crisp dark navy pinstripe
  ctx.fillStyle = COLOR_NAVY;
  ctx.fillRect(0, 114, 512, 12);
  ctx.fillRect(0, 376, 512, 10);

  // Subtle panel lines
  ctx.strokeStyle = 'rgba(22, 30, 52, 0.22)';
  ctx.lineWidth = 2;
  for (let y = 160; y < 512; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  // Mission badge diamond
  ctx.save();
  ctx.translate(256, 252);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = COLOR_NAVY;
  ctx.fillRect(-26, -26, 52, 52);
  ctx.fillStyle = COLOR_CYAN;
  ctx.fillRect(-14, -14, 28, 28);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeCapsuleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 0, 512, 512);

  // Thermal protection dark slate tiles near lower capsule rim
  ctx.fillStyle = '#252E42';
  ctx.fillRect(0, 420, 512, 92);
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 392, 512, 28);

  // Upper orange docking ring band
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 42, 512, 34);

  // Subtle quilted thermal blanket lines
  ctx.strokeStyle = 'rgba(30, 42, 68, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 42.66) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 80; y < 420; y += 68) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function makeChuteCanopyTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 512);
  const gores = 16;
  const goreW = 1024 / gores;

  for (let i = 0; i < gores; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLOR_ORANGE : COLOR_CERAMIC;
    ctx.fillRect(i * goreW, 0, goreW + 1, 512);
  }

  // Concentric stitched reinforcement bands
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 452, 1024, 24);
  ctx.fillStyle = '#D94317';
  ctx.fillRect(0, 476, 1024, 36);

  // Crisp stitched gore seams
  ctx.strokeStyle = 'rgba(18, 24, 42, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= gores; i++) {
    ctx.beginPath();
    ctx.moveTo(i * goreW, 0);
    ctx.lineTo(i * goreW, 512);
    ctx.stroke();
  }
  for (let y = 110; y < 460; y += 110) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function acquireSharedTextures(): SharedRocketTextures {
  if (!cachedTextures) {
    const core = makeCoreHullTextures();
    cachedTextures = {
      coreHull: core.map,
      coreBump: core.bump,
      boosterHull: makeBoosterTexture(),
      fairingHull: makeFairingTexture(),
      capsuleHull: makeCapsuleTexture(),
      chuteCanopy: makeChuteCanopyTexture(),
    };
  }
  textureRefCount++;
  return cachedTextures;
}

function releaseSharedTextures(): void {
  textureRefCount = Math.max(0, textureRefCount - 1);
  if (textureRefCount === 0 && cachedTextures) {
    cachedTextures.coreHull.dispose();
    cachedTextures.coreBump.dispose();
    cachedTextures.boosterHull.dispose();
    cachedTextures.fairingHull.dispose();
    cachedTextures.capsuleHull.dispose();
    cachedTextures.chuteCanopy.dispose();
    cachedTextures = null;
  }
}

function createBoosterGeometryGroup(side: -1 | 1, textures: SharedRocketTextures): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.boosterHull,
    roughness: 0.42,
    metalness: 0.14,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: COLOR_ORANGE,
    roughness: 0.36,
    metalness: 0.12,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: COLOR_TITANIUM,
    roughness: 0.32,
    metalness: 0.78,
  });
  const nozzleMat = new THREE.MeshStandardMaterial({
    color: '#262C38',
    roughness: 0.38,
    metalness: 0.85,
  });

  // Main cylindrical casing (length 4.1, centered at y = 0 -> spans -2.05 to +2.05)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 4.1, 20), bodyMat);
  group.add(body);

  // Orange pointed ogive nosecone
  const nosePts = [
    new THREE.Vector2(0.001, 2.95),
    new THREE.Vector2(0.08, 2.72),
    new THREE.Vector2(0.2, 2.45),
    new THREE.Vector2(0.31, 2.2),
    new THREE.Vector2(0.35, 2.04),
  ];
  const nose = new THREE.Mesh(new THREE.LatheGeometry(nosePts, 20), orangeMat);
  group.add(nose);

  // Titanium nose tip spike
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 12), titaniumMat);
  tip.position.y = 3.0;
  group.add(tip);

  // Titanium collar bands
  const collarTop = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.032, 10, 20), titaniumMat);
  collarTop.rotation.x = Math.PI / 2;
  collarTop.position.y = 1.98;
  group.add(collarTop);

  const collarBot = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 10, 20), titaniumMat);
  collarBot.rotation.x = Math.PI / 2;
  collarBot.position.y = -1.96;
  group.add(collarBot);

  // Flared SRB nozzle bell
  const nozzlePts = [
    new THREE.Vector2(0.18, -2.02),
    new THREE.Vector2(0.16, -2.14),
    new THREE.Vector2(0.28, -2.42),
    new THREE.Vector2(0.33, -2.58),
  ];
  const nozzle = new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 20), nozzleMat);
  group.add(nozzle);

  // Aerodynamic outward tail fin with orange leading tip
  const finShape = new THREE.Shape();
  finShape.moveTo(0, -1.95);
  finShape.lineTo(0.62, -2.28);
  finShape.lineTo(0.62, -1.78);
  finShape.lineTo(0, -1.05);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  finGeo.translate(0, 0, -0.035);

  const fin = new THREE.Mesh(finGeo, orangeMat);
  if (side < 0) {
    fin.rotation.y = Math.PI;
    fin.position.x = -0.34;
  } else {
    fin.position.x = 0.34;
  }
  group.add(fin);

  // Two heavy attachment strut brackets facing inward toward core fuselage
  const strutGeo = new THREE.BoxGeometry(0.46, 0.14, 0.14);
  const strutTop = new THREE.Mesh(strutGeo, titaniumMat);
  strutTop.position.set(-side * 0.42, 1.32, 0);
  group.add(strutTop);

  const strutBot = new THREE.Mesh(strutGeo, titaniumMat);
  strutBot.position.set(-side * 0.42, -1.38, 0);
  group.add(strutBot);

  return group;
}

function createFairingHalfGroup(side: -1 | 1, textures: SharedRocketTextures): THREE.Group {
  const group = new THREE.Group();

  // Fairing profile spans local y = -1.55 to +1.50 (total length 3.05; mounted at y = +3.1 -> +1.55 to +4.60)
  const outerPts = [
    new THREE.Vector2(0.75, -1.55),
    new THREE.Vector2(0.79, -1.30),
    new THREE.Vector2(0.81, -0.55),
    new THREE.Vector2(0.76, 0.12),
    new THREE.Vector2(0.60, 0.68),
    new THREE.Vector2(0.36, 1.12),
    new THREE.Vector2(0.14, 1.38),
    new THREE.Vector2(0.005, 1.50),
  ];

  // side = -1 => left (-X) half, side = +1 => right (+X) half
  // In Three.js LatheGeometry: x = r * sin(phi), z = r * cos(phi)
  // phi in [0, PI] has sin(phi) >= 0 => +X half (right)
  // phi in [PI, 2*PI] has sin(phi) <= 0 => -X half (left)
  const phiStart = side > 0 ? 0 : Math.PI;
  const shellGeo = new THREE.LatheGeometry(outerPts, 24, phiStart, Math.PI);

  const outerMat = new THREE.MeshStandardMaterial({
    map: textures.fairingHull,
    roughness: 0.36,
    metalness: 0.12,
    side: THREE.FrontSide,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#1D2538',
    roughness: 0.68,
    metalness: 0.25,
    side: THREE.BackSide,
  });

  const outerMesh = new THREE.Mesh(shellGeo, outerMat);
  const innerMesh = new THREE.Mesh(shellGeo, innerMat);
  group.add(outerMesh);
  group.add(innerMesh);

  // Titanium split-seam latch rib along z = ±r
  const seamMat = new THREE.MeshStandardMaterial({
    color: COLOR_TITANIUM,
    roughness: 0.32,
    metalness: 0.78,
  });
  const latchGeo = new THREE.BoxGeometry(0.06, 0.16, 0.08);
  for (const zSign of [-1, 1]) {
    for (const yPos of [-1.1, -0.25, 0.45]) {
      const r = yPos > 0.3 ? 0.66 : 0.80;
      const latch = new THREE.Mesh(latchGeo, seamMat);
      latch.position.set(side * 0.03, yPos, zSign * r);
      group.add(latch);
    }
  }

  return group;
}

/**
 * Creates a standalone 3D mesh for a jettisoned booster or fairing half so it can visibly tumble away in space.
 */
export function createDetachedPartMesh(kind: DetachedPart['kind']): THREE.Group {
  const textures = acquireSharedTextures();
  let group: THREE.Group;

  switch (kind) {
    case 'booster_left':
      group = createBoosterGeometryGroup(-1, textures);
      break;
    case 'booster_right':
      group = createBoosterGeometryGroup(1, textures);
      break;
    case 'fairing_left':
      group = createFairingHalfGroup(-1, textures);
      break;
    case 'fairing_right':
      group = createFairingHalfGroup(1, textures);
      break;
  }

  group.userData.usesSharedRocketTextures = true;
  return group;
}

/**
 * Cleanly disposes a detached part mesh created via `createDetachedPartMesh`.
 */
export function disposeDetachedPartMesh(group: THREE.Group): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  group.traverse((obj) => {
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

  if (group.userData.usesSharedRocketTextures) {
    releaseSharedTextures();
  }
}

interface PlumeRig {
  group: THREE.Group;
  outerMesh: THREE.Mesh;
  midMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  outerMat: THREE.ShaderMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

function createVolumetricPlume(
  baseRadius: number,
  length: number,
  outerHex: string,
  midHex: string,
  coreHex: string
): PlumeRig {
  const group = new THREE.Group();

  // Teardrop lathe profile extending downward from y = 0 to y = -length
  const outerPts = [
    new THREE.Vector2(0.001, -length),
    new THREE.Vector2(baseRadius * 0.42, -length * 0.72),
    new THREE.Vector2(baseRadius * 0.88, -length * 0.36),
    new THREE.Vector2(baseRadius * 1.04, -length * 0.14),
    new THREE.Vector2(baseRadius * 0.72, 0),
  ];
  const outerGeo = new THREE.LatheGeometry(outerPts, 20);

  const outerMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uOuterColor: { value: new THREE.Color(outerHex) },
      uMidColor: { value: new THREE.Color(midHex) },
      uLength: { value: length },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying float vRatio;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uLength;
      void main() {
        vRatio = clamp(-position.y / max(uLength, 0.001), 0.0, 1.0);
        vec3 pos = position;
        float ripple = sin(vRatio * 14.0 - uTime * 36.0) * 0.06 * vRatio;
        pos.x *= 1.0 + ripple;
        pos.z *= 1.0 - ripple * 0.7;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      varying float vRatio;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uOuterColor;
      uniform vec3 uMidColor;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.65);
        float pulse = 0.84 + 0.16 * sin(vRatio * 20.0 - uTime * 48.0);
        float tipFade = smoothstep(1.0, 0.12, vRatio);
        float rootFade = smoothstep(0.0, 0.08, vRatio);
        vec3 col = mix(uMidColor, uOuterColor, smoothstep(0.1, 0.8, vRatio));
        float alpha = edge * tipFade * rootFade * pulse * uIntensity * 0.85;
        gl_FragColor = vec4(col * 1.45, alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  group.add(outerMesh);

  // Mid bright golden flame cone
  const midGeo = new THREE.ConeGeometry(baseRadius * 0.62, length * 0.68, 16, 1, true);
  midGeo.rotateX(Math.PI);
  midGeo.translate(0, -length * 0.34, 0);
  const midMat = new THREE.MeshBasicMaterial({
    color: midHex,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const midMesh = new THREE.Mesh(midGeo, midMat);
  group.add(midMesh);

  // Hot incandescent inner diamond core
  const coreGeo = new THREE.ConeGeometry(baseRadius * 0.34, length * 0.42, 14);
  coreGeo.rotateX(Math.PI);
  coreGeo.translate(0, -length * 0.21, 0);
  const coreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreMesh);

  group.visible = false;
  return { group, outerMesh, midMesh, coreMesh, outerMat, coreMat };
}

interface LandingLegRig {
  pivot: THREE.Group;
  pistonUpper: THREE.Mesh;
  footPad: THREE.Group;
}

export class RocketModel {
  public readonly group: THREE.Group;

  private readonly exteriorGroup: THREE.Group;
  private readonly textures: SharedRocketTextures;

  private readonly boosterLeft: THREE.Group;
  private readonly boosterRight: THREE.Group;
  private readonly fairingLeft: THREE.Group;
  private readonly fairingRight: THREE.Group;

  private readonly mainPlume: PlumeRig;
  private readonly srbPlumeLeft: PlumeRig;
  private readonly srbPlumeRight: PlumeRig;
  private readonly engineLight: THREE.PointLight;
  private readonly throatGlowMat: THREE.MeshBasicMaterial;

  private readonly retroPlumes: THREE.Mesh[] = [];
  private readonly retroMat: THREE.MeshBasicMaterial;

  private readonly heatShell: THREE.Mesh;
  private readonly heatMat: THREE.ShaderMaterial;

  private readonly legs: LandingLegRig[] = [];
  private legDeployAnim = 1.0;

  private readonly chuteRoot: THREE.Group;
  private readonly chuteCanopyGroup: THREE.Group;
  private readonly shroudLines: THREE.Mesh[] = [];
  private readonly chuteRiserY = 3.72;

  constructor() {
    this.group = new THREE.Group();
    this.exteriorGroup = new THREE.Group();
    this.group.add(this.exteriorGroup);

    this.textures = acquireSharedTextures();

    const ceramicMat = new THREE.MeshStandardMaterial({
      color: COLOR_CERAMIC,
      roughness: 0.38,
      metalness: 0.1,
    });
    const coreHullMat = new THREE.MeshStandardMaterial({
      map: this.textures.coreHull,
      bumpMap: this.textures.coreBump,
      bumpScale: 0.025,
      roughness: 0.4,
      metalness: 0.14,
    });
    const capsuleMat = new THREE.MeshStandardMaterial({
      map: this.textures.capsuleHull,
      roughness: 0.38,
      metalness: 0.14,
    });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.34,
      metalness: 0.12,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: COLOR_SLATE,
      roughness: 0.48,
      metalness: 0.55,
    });
    const titaniumMat = new THREE.MeshStandardMaterial({
      color: COLOR_TITANIUM,
      roughness: 0.3,
      metalness: 0.82,
    });
    const nozzleMat = new THREE.MeshStandardMaterial({
      color: '#252B37',
      roughness: 0.34,
      metalness: 0.88,
    });

    // =========================================================================
    // 1. CORE FUSELAGE & ENGINE SECTION (y = -3.75 to +1.75)
    // =========================================================================
    const mainTank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.74, 3.45, 28), coreHullMat);
    mainTank.position.y = -0.35; // spans -2.075 to +1.375
    this.exteriorGroup.add(mainTank);

    // Lower beveled propulsion skirt (-2.90 to -2.05)
    const skirtPts = [
      new THREE.Vector2(0.56, -2.92),
      new THREE.Vector2(0.70, -2.68),
      new THREE.Vector2(0.76, -2.10),
      new THREE.Vector2(0.74, -2.04),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 28), slateMat);
    this.exteriorGroup.add(skirt);

    // Lower titanium structural ring
    const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 12, 28), titaniumMat);
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = -2.08;
    this.exteriorGroup.add(lowerRing);

    // External propellant feed pipes running along +/-Z
    for (const zSign of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.2, 10), titaniumMat);
      pipe.position.set(0.18 * zSign, -0.42, zSign * 0.75);
      this.exteriorGroup.add(pipe);
    }

    // Main engine nozzle bell (-3.75 to -2.85)
    const bellPts = [
      new THREE.Vector2(0.26, -2.84),
      new THREE.Vector2(0.24, -2.98),
      new THREE.Vector2(0.42, -3.38),
      new THREE.Vector2(0.54, -3.74),
      new THREE.Vector2(0.50, -3.74),
      new THREE.Vector2(0.38, -3.38),
      new THREE.Vector2(0.20, -2.98),
    ];
    const nozzleBell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 28), nozzleMat);
    this.exteriorGroup.add(nozzleBell);

    // Cooling band rings on nozzle bell
    for (const [ny, nr] of [
      [-3.18, 0.35],
      [-3.45, 0.46],
      [-3.69, 0.54],
    ]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(nr, 0.018, 8, 24), titaniumMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = ny;
      this.exteriorGroup.add(band);
    }

    // Glowing inner combustion chamber throat
    this.throatGlowMat = new THREE.MeshBasicMaterial({
      color: '#FFCC66',
      transparent: true,
      opacity: 0.15,
    });
    const throatDisk = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18), this.throatGlowMat);
    throatDisk.rotation.x = Math.PI / 2;
    throatDisk.position.y = -3.02;
    this.exteriorGroup.add(throatDisk);

    // Interstage adapter collar (+1.36 to +1.76)
    const interstage = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.74, 0.42, 24), slateMat);
    interstage.position.y = 1.56;
    this.exteriorGroup.add(interstage);

    const sepRing = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.038, 10, 24), titaniumMat);
    sepRing.rotation.x = Math.PI / 2;
    sepRing.position.y = 1.76;
    this.exteriorGroup.add(sepRing);

    // Telemetry cyan indicator beacons on interstage
    const ledMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.05), ledMat);
      led.position.set(Math.cos(ang) * 0.73, 1.56, Math.sin(ang) * 0.73);
      led.rotation.y = -ang;
      this.exteriorGroup.add(led);
    }

    // =========================================================================
    // 2. UPPER CREW CAPSULE (y = +1.76 to +3.85)
    // =========================================================================
    const capsulePts = [
      new THREE.Vector2(0.71, 1.76),
      new THREE.Vector2(0.72, 1.98),
      new THREE.Vector2(0.60, 2.75),
      new THREE.Vector2(0.44, 3.45),
      new THREE.Vector2(0.36, 3.68),
      new THREE.Vector2(0.26, 3.80),
      new THREE.Vector2(0.001, 3.84),
    ];
    const capsule = new THREE.Mesh(new THREE.LatheGeometry(capsulePts, 28), capsuleMat);
    this.exteriorGroup.add(capsule);

    // Parachute compartment metallic cap
    const chuteCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.18, 20), titaniumMat);
    chuteCap.position.y = 3.74;
    this.exteriorGroup.add(chuteCap);

    // Glowing cyan capsule porthole window on +Z (dorsal/camera-visible side)
    const portholeGroup = new THREE.Group();
    portholeGroup.position.set(0, 2.58, 0.61);
    portholeGroup.rotation.x = -0.17; // tilted nicely to match capsule cone slope

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.042, 12, 24), titaniumMat);
    portholeGroup.add(bezel);

    const glassMat = new THREE.MeshStandardMaterial({
      color: COLOR_CYAN,
      emissive: COLOR_CYAN,
      emissiveIntensity: 1.35,
      roughness: 0.12,
      metalness: 0.2,
    });
    const portholeGlass = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), glassMat);
    portholeGlass.rotation.x = Math.PI / 2;
    portholeGlass.scale.set(1, 1, 0.45);
    portholeGroup.add(portholeGlass);
    this.exteriorGroup.add(portholeGroup);

    // Side mini viewport windows on +/-X
    for (const xSign of [-1, 1]) {
      const sidePort = new THREE.Group();
      sidePort.position.set(xSign * 0.59, 2.66, 0);
      sidePort.rotation.y = xSign * (Math.PI / 2);
      sidePort.rotation.x = -0.17;
      const sBezel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 10, 18), titaniumMat);
      const sGlass = new THREE.Mesh(new THREE.CircleGeometry(0.10, 16), glassMat);
      sGlass.position.z = 0.01;
      sidePort.add(sBezel, sGlass);
      this.exteriorGroup.add(sidePort);
    }

    // 4 Nose Retro-Thruster thruster blocks + cyan-blue plumes around capsule upper shoulder
    this.retroMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const retroPlumeGeo = new THREE.ConeGeometry(0.13, 1.45, 12, 1, true);
    // Point upward (+Y) for nose braking thrust
    retroPlumeGeo.translate(0, 0.72, 0);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const pod = new THREE.Group();
      pod.position.set(Math.cos(ang) * 0.56, 3.05, Math.sin(ang) * 0.56);
      pod.rotation.y = -ang;

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), slateMat);
      pod.add(housing);

      const miniNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.1, 10), titaniumMat);
      miniNozzle.position.set(0.04, 0.14, 0);
      miniNozzle.rotation.z = -0.32;
      pod.add(miniNozzle);

      const puff = new THREE.Mesh(retroPlumeGeo, this.retroMat);
      puff.position.set(0.07, 0.2, 0);
      puff.rotation.z = -0.32;
      puff.visible = false;
      pod.add(puff);
      this.retroPlumes.push(puff);

      this.exteriorGroup.add(pod);
    }

    // =========================================================================
    // 3. TWIN DETACHABLE SIDE SRB BOOSTERS (x = +/-1.20)
    // =========================================================================
    this.boosterLeft = createBoosterGeometryGroup(-1, this.textures);
    this.boosterLeft.position.set(-1.18, -1.08, 0);
    this.exteriorGroup.add(this.boosterLeft);

    this.boosterRight = createBoosterGeometryGroup(1, this.textures);
    this.boosterRight.position.set(1.18, -1.08, 0);
    this.exteriorGroup.add(this.boosterRight);

    // =========================================================================
    // 4. 2-HALF DETACHABLE POINTED NOSE CONE FAIRING (y = +1.55 to +4.60)
    // =========================================================================
    this.fairingLeft = createFairingHalfGroup(-1, this.textures);
    this.fairingLeft.position.y = 3.10;
    this.exteriorGroup.add(this.fairingLeft);

    this.fairingRight = createFairingHalfGroup(1, this.textures);
    this.fairingRight.position.y = 3.10;
    this.exteriorGroup.add(this.fairingRight);

    // =========================================================================
    // 5. 4 ARTICULATED LANDING LEGS (footpads rest precisely at y = -4.20)
    // =========================================================================
    const legAngs = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const ang of legAngs) {
      const mount = new THREE.Group();
      mount.rotation.y = ang;
      mount.position.set(0, -2.55, 0);

      // Hinge bracket attached to lower hull
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.18), titaniumMat);
      bracket.position.set(0.73, 0, 0);
      mount.add(bracket);

      // Articulated leg pivot at (0.76, 0, 0)
      const pivot = new THREE.Group();
      pivot.position.set(0.76, 0, 0);

      // Main heavy ceramic/titanium strut extending downward along -Y (length 1.78)
      const upperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 1.05, 10), ceramicMat);
      upperStrut.position.y = -0.52;
      pivot.add(upperStrut);

      const lowerStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.92, 10), titaniumMat);
      lowerStrut.position.y = -1.35;
      pivot.add(lowerStrut);

      // Hydraulic side actuator cylinder (telescopes visually with deploy)
      const pistonUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.95, 8), orangeMat);
      pistonUpper.position.set(-0.18, -0.45, 0);
      pistonUpper.rotation.z = -0.25;
      pivot.add(pistonUpper);

      // Orange circular articulated footpad at bottom of leg
      const footPad = new THREE.Group();
      footPad.position.set(0, -1.84, 0);

      const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.08, 14), orangeMat);
      const padRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 8, 14), slateMat);
      padRim.rotation.x = Math.PI / 2;
      padRim.position.y = 0.01;
      footPad.add(padDisc, padRim);
      pivot.add(footPad);

      mount.add(pivot);
      this.exteriorGroup.add(mount);

      this.legs.push({ pivot, pistonUpper, footPad });
    }
    this.applyLegPose(1.0);

    // =========================================================================
    // 6. VOLUMETRIC-LOOK ANIMATED THRUSTER FLAMES
    // =========================================================================
    this.mainPlume = createVolumetricPlume(0.58, 5.4, COLOR_ORANGE, COLOR_GOLD, '#FFF8D6');
    this.mainPlume.group.position.set(0, -3.70, 0);
    this.exteriorGroup.add(this.mainPlume.group);

    this.srbPlumeLeft = createVolumetricPlume(0.38, 4.4, '#FF4D1A', '#FFC13B', '#FFFFFF');
    this.srbPlumeLeft.group.position.set(0, -2.54, 0);
    this.boosterLeft.add(this.srbPlumeLeft.group);

    this.srbPlumeRight = createVolumetricPlume(0.38, 4.4, '#FF4D1A', '#FFC13B', '#FFFFFF');
    this.srbPlumeRight.group.position.set(0, -2.54, 0);
    this.boosterRight.add(this.srbPlumeRight.group);

    this.engineLight = new THREE.PointLight('#FF9838', 0, 48, 1.5);
    this.engineLight.position.set(0, -5.2, 0);
    this.exteriorGroup.add(this.engineLight);

    // =========================================================================
    // 7. REENTRY PLASMA HEAT SHELL (activates when temperature > 650K)
    // =========================================================================
    const heatGeo = new THREE.SphereGeometry(1.65, 28, 22);
    heatGeo.scale(0.88, 3.05, 0.88);
    this.heatMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uHeat: { value: 0 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vNormalDir;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalDir = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        varying vec3 vNormalDir;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        uniform float uTime;
        uniform float uHeat;
        void main() {
          float fresnel = pow(1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir))), 2.1);
          float streak = 0.72 + 0.28 * sin(vLocalPos.y * 4.5 + uTime * 22.0 + sin(vLocalPos.x * 6.0));
          float alpha = fresnel * streak * uHeat * 0.78;
          vec3 col = mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.86, 0.45), fresnel * uHeat);
          gl_FragColor = vec4(col * 1.4, alpha);
          #include <logdepthbuf_fragment>
        }
      `,
    });
    this.heatShell = new THREE.Mesh(heatGeo, this.heatMat);
    this.heatShell.position.y = 0.45;
    this.heatShell.visible = false;
    this.exteriorGroup.add(this.heatShell);

    // =========================================================================
    // 8. ANIMATED STRIPED PARACHUTE CANOPY & 8 TAUT SHROUD LINES
    // =========================================================================
    // Attached directly to this.group so it remains visible overhead even in COCKPIT mode!
    this.chuteRoot = new THREE.Group();
    this.chuteRoot.position.set(0, this.chuteRiserY, 0);
    this.chuteRoot.visible = false;
    this.group.add(this.chuteRoot);

    this.chuteCanopyGroup = new THREE.Group();
    this.chuteCanopyGroup.position.set(0, 7.6, 0);
    this.chuteRoot.add(this.chuteCanopyGroup);

    const canopyGeo = new THREE.SphereGeometry(
      3.8,
      32,
      16,
      0,
      Math.PI * 2,
      0.16, // apex vent opening
      Math.PI * 0.46
    );
    const canopyMat = new THREE.MeshStandardMaterial({
      map: this.textures.chuteCanopy,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
    // Shift so skirt rim sits neatly near local y = 0 of chuteCanopyGroup
    canopyMesh.position.y = -0.35;
    this.chuteCanopyGroup.add(canopyMesh);

    // 8 taut shroud lines connecting riser (0, 0, 0) to 8 perimeter points around canopy skirt
    const lineMat = new THREE.MeshBasicMaterial({ color: '#E8E3D8' });
    const unitLineGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 5);
    // Translate so bottom is at y = 0 and top is at y = 1.0
    unitLineGeo.translate(0, 0.5, 0);

    for (let i = 0; i < 8; i++) {
      const lineMesh = new THREE.Mesh(unitLineGeo, lineMat);
      this.chuteRoot.add(lineMesh);
      this.shroudLines.push(lineMesh);
    }
  }

  private applyLegPose(deploy: number): void {
    // deploy = 1.0 => open outward (~27.5 deg) so footpad bottom rests precisely at y = -4.20
    // Check math:
    // Pivot y = -2.55, radial x = 0.76
    // Leg length to footpad center = 1.84, pad half-height = 0.04
    // At angle = 26.5 deg (0.4625 rad): cos(0.4625) = 0.895
    // Vertical drop = 1.84 * 0.895 = 1.647 -> footpad bottom = -2.55 - 1.647 - 0.04 = -4.237 (~ -4.20!)
    // At angle = 28.0 deg (0.4887 rad): cos(0.4887) = 0.8829
    // Vertical drop = 1.84 * 0.8829 = 1.624 -> footpad bottom = -2.55 - 1.624 - 0.04 = -4.214!
    // When retracted (deploy = 0.0): swing upward along fuselage to angle = +2.82 rad (~161 deg)
    const deployedAngle = 0.495; // outward tilt (+Z rotation pushes -Y tip toward +X outward)
    const stowedAngle = 2.86; // folded snugly up alongside lower fuselage
    const angle = THREE.MathUtils.lerp(stowedAngle, deployedAngle, deploy);

    for (const leg of this.legs) {
      leg.pivot.rotation.z = angle;
      // Keep footpad level with ground when deployed
      leg.footPad.rotation.z = -angle * deploy;
      // Subtle hydraulic piston compression visual
      leg.pistonUpper.scale.y = THREE.MathUtils.lerp(0.68, 1.08, deploy);
    }
  }

  /**
   * Hides solid exterior hull/fairing/capsule in COCKPIT mode to prevent camera occlusion
   * while allowing an open parachute canopy to remain visible through the overhead glass.
   */
  public setCockpitMode(inCockpit: boolean): void {
    this.exteriorGroup.visible = !inCockpit;
  }

  private readonly tmpTargetPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);

  public update(ship: ShipPhysicsState, dt: number, elapsedTime: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    // 1. Booster & fairing attachment visibility
    this.boosterLeft.visible = ship.boostersAttached;
    this.boosterRight.visible = ship.boostersAttached;
    this.fairingLeft.visible = ship.fairingAttached;
    this.fairingRight.visible = ship.fairingAttached;

    // 2. Smooth landing leg articulation
    const legTarget = ship.legsDeployed ? 1.0 : 0.0;
    this.legDeployAnim = THREE.MathUtils.lerp(
      this.legDeployAnim,
      legTarget,
      1 - Math.exp(-safeDt * 6.5)
    );
    this.applyLegPose(this.legDeployAnim);

    // 3. Main engine volumetric thruster plume
    const mainActive = ship.throttle > 0.01 && ship.coreFuel > 0.01;
    const mainIntensity = mainActive ? ship.throttle : 0;
    this.mainPlume.group.visible = mainActive;
    if (mainActive) {
      const flicker = 0.92 + 0.14 * Math.sin(elapsedTime * 52.0) + 0.06 * Math.cos(elapsedTime * 87.0);
      const lenScale = (0.38 + 0.95 * mainIntensity) * flicker;
      const radScale = (0.65 + 0.42 * mainIntensity) * (0.95 + 0.05 * Math.sin(elapsedTime * 40.0));
      this.mainPlume.group.scale.set(radScale, lenScale, radScale);
      this.mainPlume.outerMat.uniforms.uTime.value = elapsedTime;
      this.mainPlume.outerMat.uniforms.uIntensity.value = Math.min(1, 0.35 + mainIntensity * 0.85);
      this.mainPlume.coreMat.opacity = 0.55 + 0.42 * mainIntensity;
    }
    this.throatGlowMat.opacity = mainActive ? 0.45 + 0.55 * mainIntensity : 0.12;

    // 4. Twin SRB booster plumes
    const srbActive = ship.boostersAttached && ship.boostersIgnited && ship.boosterFuel > 0.01;
    this.srbPlumeLeft.group.visible = srbActive;
    this.srbPlumeRight.group.visible = srbActive;
    if (srbActive) {
      const fL = 0.92 + 0.16 * Math.sin(elapsedTime * 61.0);
      const fR = 0.92 + 0.16 * Math.cos(elapsedTime * 57.0 + 1.3);
      this.srbPlumeLeft.group.scale.set(1.0, 1.15 * fL, 1.0);
      this.srbPlumeRight.group.scale.set(1.0, 1.15 * fR, 1.0);
      this.srbPlumeLeft.outerMat.uniforms.uTime.value = elapsedTime;
      this.srbPlumeLeft.outerMat.uniforms.uIntensity.value = 1.0;
      this.srbPlumeRight.outerMat.uniforms.uTime.value = elapsedTime + 0.4;
      this.srbPlumeRight.outerMat.uniforms.uIntensity.value = 1.0;
    }

    // Dynamic warm engine illumination onto launchpad / ground
    const targetLight = (mainActive ? mainIntensity * 5.2 : 0) + (srbActive ? 4.8 : 0);
    this.engineLight.intensity = targetLight * (0.9 + 0.1 * Math.sin(elapsedTime * 45.0));

    // 5. Nose retro-thrusters (crisp cyan-blue gas puffs)
    const retroOn = ship.retroThrustersActive;
    for (let i = 0; i < this.retroPlumes.length; i++) {
      const puff = this.retroPlumes[i];
      puff.visible = retroOn;
      if (retroOn) {
        const f = 0.82 + 0.3 * Math.sin(elapsedTime * 68.0 + i * 1.7);
        puff.scale.set(0.9 + 0.15 * f, f, 0.9 + 0.15 * f);
      }
    }
    this.retroMat.opacity = retroOn ? 0.78 + 0.2 * Math.sin(elapsedTime * 54.0) : 0;

    // 6. Reentry / thermal plasma heat shell (activates when temperature > 650K)
    const heatFactor = THREE.MathUtils.clamp((ship.temperature - 650) / 520, 0, 1);
    this.heatShell.visible = heatFactor > 0.01 && this.exteriorGroup.visible;
    if (this.heatShell.visible) {
      this.heatMat.uniforms.uTime.value = elapsedTime;
      this.heatMat.uniforms.uHeat.value = heatFactor;
    }

    // 7. Animated orange-and-white parachute canopy & 8 taut shroud lines
    const showChute =
      (ship.chuteState === 'DEPLOYING' || ship.chuteState === 'OPEN') && ship.chuteInflate > 0.01;
    this.chuteRoot.visible = showChute;

    if (showChute) {
      const inf = THREE.MathUtils.clamp(ship.chuteInflate, 0.02, 1.0);
      // Radial inflation blossoms smoothly; vertical extension unspools rapidly first
      const heightFactor = Math.min(1.0, inf * 2.1);
      const radiusFactor = Math.pow(inf, 0.72);
      const breathe = 1.0 + 0.032 * Math.sin(elapsedTime * 3.4);

      const windSwayAmp = 0.055 + Math.min(ship.currentWindSpeed, 25) * 0.0065;
      const swayX = Math.sin(elapsedTime * 1.75) * windSwayAmp;
      const swayZ = Math.cos(elapsedTime * 1.35 + 0.7) * windSwayAmp;

      const canopyHeight = 7.6 * heightFactor;
      const canopyOffsetX = Math.sin(swayX) * canopyHeight;
      const canopyOffsetZ = Math.sin(swayZ) * canopyHeight;

      this.chuteCanopyGroup.position.set(canopyOffsetX, canopyHeight, canopyOffsetZ);
      this.chuteCanopyGroup.scale.set(
        radiusFactor * breathe,
        (0.45 + 0.55 * radiusFactor) / breathe,
        radiusFactor * breathe
      );
      this.chuteCanopyGroup.rotation.set(swayZ * 0.85, elapsedTime * 0.08, -swayX * 0.85);

      // Keep all 8 shroud lines tautly anchored from capsule riser to canopy rim
      const rimRadius = 3.74 * radiusFactor * breathe;
      const rimY = canopyHeight - 0.12;
      for (let i = 0; i < this.shroudLines.length; i++) {
        const ang = (i / this.shroudLines.length) * Math.PI * 2 + elapsedTime * 0.08;
        this.tmpTargetPos.set(
          canopyOffsetX + Math.cos(ang) * rimRadius,
          rimY,
          canopyOffsetZ + Math.sin(ang) * rimRadius
        );
        const dist = this.tmpTargetPos.length();
        this.tmpDir.copy(this.tmpTargetPos).divideScalar(Math.max(dist, 0.001));

        const line = this.shroudLines[i];
        line.position.set(0, 0, 0);
        line.quaternion.setFromUnitVectors(this.tmpUp, this.tmpDir);
        line.scale.set(1, dist, 1);
      }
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

    releaseSharedTextures();
  }
}
