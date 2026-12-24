import * as THREE from 'three';
import {
  DEFAULT_ROCKET_DESIGN,
  getLiveryById,
  getPlumeById,
  type RocketBoosterStyle,
  type RocketDecalId,
  type RocketDesign,
  type RocketFinStyle,
  type RocketLiverySpec,
  type RocketNoseStyle,
} from '../data/rocketDesign';
import type { DetachedPart, ShipPhysicsState } from '../types/game';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_SLATE = '#222B3F';
const COLOR_TITANIUM = '#9BA7BA';
const COLOR_CYAN = '#2CE6FF';
const COLOR_GOLD = '#FFB020';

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

function isDarkHex(hex: string): boolean {
  const c = new THREE.Color(hex);
  const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return lum < 0.26;
}

function drawDecalEmblem(
  ctx: CanvasRenderingContext2D,
  decalId: RocketDecalId,
  cx: number,
  cy: number,
  size: number,
  accentColor: string,
  trimColor: string,
  textColor: string
): void {
  ctx.save();
  ctx.translate(cx, cy);

  if (decalId === 'starburst') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const r = i % 2 === 0 ? size : size * 0.42;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.26, 0, Math.PI * 2);
    ctx.fill();
  } else if (decalId === 'stripes') {
    ctx.fillStyle = accentColor;
    ctx.fillRect(-size * 1.35, -size * 0.42, size * 2.7, size * 0.24);
    ctx.fillStyle = textColor;
    ctx.fillRect(-size * 1.35, -size * 0.08, size * 2.7, size * 0.14);
    ctx.fillStyle = accentColor;
    ctx.fillRect(-size * 1.35, size * 0.16, size * 2.7, size * 0.24);
  } else if (decalId === 'checkers') {
    const cols = 6;
    const rows = 2;
    const cw = (size * 2.4) / cols;
    const ch = (size * 0.9) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? trimColor : accentColor;
        ctx.fillRect(-size * 1.2 + c * cw, -size * 0.45 + r * ch, cw, ch);
      }
    }
  } else if (decalId === 'lightning') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(size * 0.12, -size);
    ctx.lineTo(-size * 0.62, size * 0.08);
    ctx.lineTo(-size * 0.05, size * 0.08);
    ctx.lineTo(-size * 0.26, size);
    ctx.lineTo(size * 0.64, -size * 0.12);
    ctx.lineTo(size * 0.06, -size * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (decalId === 'crescent') {
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(-size * 0.1, 0, size * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = trimColor;
    ctx.beginPath();
    ctx.arc(size * 0.28, -size * 0.12, size * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = textColor;
    ctx.beginPath();
    ctx.arc(size * 0.48, -size * 0.2, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 'crown'
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-size * 0.9, size * 0.48);
    ctx.lineTo(-size * 0.98, -size * 0.45);
    ctx.lineTo(-size * 0.4, size * 0.05);
    ctx.lineTo(0, -size * 0.68);
    ctx.lineTo(size * 0.4, size * 0.05);
    ctx.lineTo(size * 0.98, -size * 0.45);
    ctx.lineTo(size * 0.9, size * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  ctx.restore();
}

function makeCoreHullBump(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [bCanvas, bCtx] = createCanvas(w, h);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  const cols = 12;
  const rows = 14;
  const cw = w / cols;
  const rh = h / rows;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;

  for (let r = 1; r < rows; r++) {
    const y = r * rh;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y);
    bCtx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    const x = c * cw;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(x, h);
    bCtx.stroke();
    for (let r = 0; r < rows; r++) {
      bCtx.fillStyle = '#B8B8B8';
      bCtx.beginPath();
      bCtx.arc(x + 4, r * rh + rh * 0.5, 1.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  return bump;
}

function makeCustomCoreHullTexture(
  livery: RocketLiverySpec,
  decalId: RocketDecalId,
  shipName: string
): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const [canvas, ctx] = createCanvas(w, h);

  const darkHull = isDarkHex(livery.hullColor);
  const textColor = darkHull ? '#F4F7FC' : '#18223A';

  ctx.fillStyle = livery.hullColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle vertical shading gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Quilted ceramic panel variation
  const cols = 12;
  const rows = 14;
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = ((r * 7 + c * 13) % 5) * 2 - 4;
      ctx.fillStyle =
        shade >= 0 ? `rgba(255,255,255,${shade * 0.012})` : `rgba(10,16,32,${-shade * 0.01})`;
      ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }

  // Bold upper & lower livery bands
  ctx.fillStyle = livery.accentColor;
  ctx.fillRect(0, h * 0.11, w, h * 0.09);
  ctx.fillRect(0, h * 0.77, w, h * 0.062);

  // Crisp trim stripes bordering livery bands
  ctx.fillStyle = livery.trimColor;
  ctx.fillRect(0, h * 0.205, w, h * 0.018);
  ctx.fillRect(0, h * 0.745, w, h * 0.015);

  // Base roll-pattern band (checkers or solid trim stripe)
  const checkY = h * 0.855;
  const checkH = h * 0.068;
  const checkCols = 8;
  const checkW = w / checkCols;
  for (let i = 0; i < checkCols; i++) {
    ctx.fillStyle = i % 2 === 0 ? livery.trimColor : livery.hullColor;
    ctx.fillRect(i * checkW, checkY, checkW, checkH);
  }

  // Side vertical instrumentation lines
  ctx.fillStyle = livery.trimColor;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(w * 0.24, h * 0.05, w * 0.022, h * 0.88);
  ctx.fillRect(w * 0.74, h * 0.05, w * 0.022, h * 0.88);
  ctx.globalAlpha = 1;

  // Draw Decal Emblem + Custom Ship Name on BOTH front (+Z -> u=0.5) & back (-Z -> u=0.0/1.0)!
  const cleanName = (shipName.trim() || 'SOLARIS I').toUpperCase().slice(0, 18);
  const fontSize = cleanName.length > 13 ? 30 : cleanName.length > 9 ? 36 : 42;

  for (const cx of [w * 0.5, 0, w]) {
    drawDecalEmblem(ctx, decalId, cx, h * 0.36, 48, livery.accentColor, livery.trimColor, textColor);

    ctx.save();
    ctx.fillStyle = textColor;
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanName, cx, h * 0.50);

    ctx.fillStyle = livery.accentColor;
    ctx.fillRect(cx - 120, h * 0.545, 240, 6);

    ctx.fillStyle = textColor;
    ctx.globalAlpha = 0.75;
    ctx.font = 'bold 20px monospace';
    ctx.fillText('SPACE ENTHUSIAST', cx, h * 0.585);
    ctx.restore();
  }

  // Subtle panel seams
  ctx.strokeStyle = darkHull ? 'rgba(255, 255, 255, 0.14)' : 'rgba(22, 32, 54, 0.22)';
  ctx.lineWidth = 2;
  for (let r = 1; r < rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(w, r * rh);
    ctx.stroke();
  }
  for (let c = 0; c < cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, h);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 2;
  return map;
}

function makeCustomBoosterTexture(livery: RocketLiverySpec): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = livery.boosterColor;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = livery.accentColor;
  ctx.fillRect(0, 48, 512, 62);
  ctx.fillRect(0, 405, 512, 46);

  ctx.fillStyle = livery.trimColor;
  for (let y = 140; y <= 360; y += 72) {
    ctx.fillRect(0, y, 512, 9);
  }

  ctx.strokeStyle = 'rgba(20, 28, 46, 0.24)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  ctx.fillStyle = livery.trimColor;
  ctx.fillRect(0, 462, 512, 34);
  ctx.fillStyle = COLOR_GOLD;
  for (let x = 0; x < 512; x += 48) {
    ctx.fillRect(x, 468, 22, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  return tex;
}

function makeCustomFairingTexture(livery: RocketLiverySpec, decalId: RocketDecalId): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  const darkHull = isDarkHex(livery.hullColor);
  const textColor = darkHull ? '#F4F7FC' : '#18223A';

  ctx.fillStyle = livery.hullColor;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = livery.accentColor;
  ctx.fillRect(0, 0, 512, 108);
  ctx.fillRect(0, 392, 512, 42);

  ctx.fillStyle = livery.trimColor;
  ctx.fillRect(0, 112, 512, 12);
  ctx.fillRect(0, 376, 512, 10);

  ctx.strokeStyle = darkHull ? 'rgba(255,255,255,0.14)' : 'rgba(22, 30, 52, 0.2)';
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

  drawDecalEmblem(ctx, decalId, 256, 250, 42, livery.accentColor, livery.trimColor, textColor);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function makeCustomCapsuleTexture(livery: RocketLiverySpec): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = livery.hullColor;
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = livery.trimColor;
  ctx.fillRect(0, 420, 512, 92);
  ctx.fillStyle = livery.accentColor;
  ctx.fillRect(0, 392, 512, 28);
  ctx.fillRect(0, 42, 512, 34);

  ctx.strokeStyle = 'rgba(30, 42, 68, 0.22)';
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
  tex.anisotropy = 2;
  return tex;
}

function makeChuteCanopyTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  const gores = 16;
  const goreW = 512 / gores;

  for (let i = 0; i < gores; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLOR_ORANGE : COLOR_CERAMIC;
    ctx.fillRect(i * goreW, 0, goreW + 1, 256);
  }
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 226, 512, 12);
  ctx.fillStyle = '#D94317';
  ctx.fillRect(0, 238, 512, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  return tex;
}

function acquireSharedTextures(): SharedRocketTextures {
  if (!cachedTextures) {
    const defLivery = getLiveryById(DEFAULT_ROCKET_DESIGN.liveryId);
    cachedTextures = {
      coreHull: makeCustomCoreHullTexture(defLivery, DEFAULT_ROCKET_DESIGN.decalId, DEFAULT_ROCKET_DESIGN.name),
      coreBump: makeCoreHullBump(),
      boosterHull: makeCustomBoosterTexture(defLivery),
      fairingHull: makeCustomFairingTexture(defLivery, DEFAULT_ROCKET_DESIGN.decalId),
      capsuleHull: makeCustomCapsuleTexture(defLivery),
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

/**
 * Builds one of the 4 customizable 3D booster cluster styles for side -1 or +1.
 */
function buildBoosterVariant(
  style: RocketBoosterStyle,
  side: -1 | 1,
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  titaniumMat: THREE.Material,
  nozzleMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  const addSingleCore = (
    ox: number,
    oz: number,
    rad: number,
    height: number,
    coneH: number,
    twinNozzle = false
  ) => {
    const sub = new THREE.Group();
    sub.position.set(ox, 0, oz);
    const halfH = height * 0.5;

    const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.05, height, 18), bodyMat);
    sub.add(body);

    const nosePts = [
      new THREE.Vector2(0.001, halfH + coneH),
      new THREE.Vector2(rad * 0.25, halfH + coneH * 0.72),
      new THREE.Vector2(rad * 0.65, halfH + coneH * 0.36),
      new THREE.Vector2(rad, halfH - 0.01),
    ];
    sub.add(new THREE.Mesh(new THREE.LatheGeometry(nosePts, 18), accentMat));

    const collarTop = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.03, 0.03, 8, 18), titaniumMat);
    collarTop.rotation.x = Math.PI / 2;
    collarTop.position.y = halfH - 0.08;
    const collarBot = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.06, 0.032, 8, 18), titaniumMat);
    collarBot.rotation.x = Math.PI / 2;
    collarBot.position.y = -halfH + 0.08;
    sub.add(collarTop, collarBot);

    if (twinNozzle) {
      for (const nz of [-rad * 0.45, rad * 0.45]) {
        const bell = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.28, rad * 0.48, 0.52, 12), nozzleMat);
        bell.position.set(0, -halfH - 0.24, nz);
        sub.add(bell);
      }
    } else {
      const nozzlePts = [
        new THREE.Vector2(rad * 0.5, -halfH),
        new THREE.Vector2(rad * 0.45, -halfH - 0.12),
        new THREE.Vector2(rad * 0.8, -halfH - 0.38),
        new THREE.Vector2(rad * 0.94, -halfH - 0.54),
      ];
      sub.add(new THREE.Mesh(new THREE.LatheGeometry(nozzlePts, 18), nozzleMat));
    }
    group.add(sub);
  };

  if (style === 'retro_twin') {
    addSingleCore(0, 0, 0.35, 4.1, 0.92);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 12), titaniumMat);
    tip.position.y = 3.0;
    group.add(tip);
  } else if (style === 'quad_pods') {
    // 2 compact radial booster pods staggered fore & aft on each detachable side cluster (4 total!)
    addSingleCore(-side * 0.06, 0.44, 0.25, 3.4, 0.72);
    addSingleCore(-side * 0.06, -0.44, 0.25, 3.4, 0.72);
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.95), titaniumMat);
    crossBar.position.set(-side * 0.06, 0.85, 0);
    const crossBar2 = crossBar.clone();
    crossBar2.position.y = -0.95;
    group.add(crossBar, crossBar2);
  } else if (style === 'aero_shroud') {
    // Sculpted aerodynamic tapered nacelle with angled upper intake hood
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 4.2, 16), bodyMat);
    nacelle.scale.set(1.18, 1.0, 0.88);
    group.add(nacelle);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.25, 16), accentMat);
    hood.scale.set(1.15, 1.0, 0.86);
    hood.position.set(-side * 0.06, 2.72, 0);
    hood.rotation.z = side * 0.12;
    group.add(hood);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.38), nozzleMat);
    intake.position.set(side * 0.26, 1.52, 0);
    intake.rotation.z = -side * 0.22;
    group.add(intake);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.39, 0.56, 16), nozzleMat);
    bell.position.y = -2.35;
    group.add(bell);
  } else {
    // 'sleek_heavy': Tall extra-long heavy-lift side cores with twin-nozzle bases
    addSingleCore(0, 0, 0.42, 5.05, 1.08, true);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.32, 10), titaniumMat);
    tip.position.y = 3.74;
    group.add(tip);
  }

  // Strut brackets connecting booster cleanly to core fuselage
  const strutGeo = new THREE.BoxGeometry(0.48, 0.14, 0.16);
  const strutTop = new THREE.Mesh(strutGeo, titaniumMat);
  strutTop.position.set(-side * 0.42, 1.32, 0);
  const strutBot = new THREE.Mesh(strutGeo, titaniumMat);
  strutBot.position.set(-side * 0.42, -1.38, 0);
  group.add(strutTop, strutBot);

  return group;
}

/**
 * Builds one of the 4 customizable 3D nose fairing half profiles (side -1 left, +1 right).
 */
function buildFairingHalfVariant(
  style: RocketNoseStyle,
  side: -1 | 1,
  outerMat: THREE.Material,
  innerMat: THREE.Material,
  titaniumMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const phiStart = side > 0 ? 0 : Math.PI;
  let radialSegs = 24;
  let pts: THREE.Vector2[];

  if (style === 'ogive') {
    pts = [
      new THREE.Vector2(0.75, -1.55),
      new THREE.Vector2(0.79, -1.30),
      new THREE.Vector2(0.81, -0.55),
      new THREE.Vector2(0.76, 0.12),
      new THREE.Vector2(0.60, 0.68),
      new THREE.Vector2(0.36, 1.12),
      new THREE.Vector2(0.14, 1.38),
      new THREE.Vector2(0.005, 1.50),
    ];
  } else if (style === 'needle') {
    pts = [
      new THREE.Vector2(0.75, -1.55),
      new THREE.Vector2(0.77, -1.10),
      new THREE.Vector2(0.68, -0.25),
      new THREE.Vector2(0.46, 0.55),
      new THREE.Vector2(0.22, 1.28),
      new THREE.Vector2(0.06, 1.88),
      new THREE.Vector2(0.005, 2.15),
    ];
  } else if (style === 'retro_bulb') {
    pts = [
      new THREE.Vector2(0.74, -1.55),
      new THREE.Vector2(0.86, -1.05),
      new THREE.Vector2(0.94, -0.30),
      new THREE.Vector2(0.92, 0.35),
      new THREE.Vector2(0.74, 0.92),
      new THREE.Vector2(0.42, 1.28),
      new THREE.Vector2(0.005, 1.42),
    ];
  } else {
    // 'hammerhead': Wide angular faceted heavy-payload shroud!
    radialSegs = 8;
    pts = [
      new THREE.Vector2(0.74, -1.55),
      new THREE.Vector2(1.06, -1.12),
      new THREE.Vector2(1.08, 0.42),
      new THREE.Vector2(0.82, 0.98),
      new THREE.Vector2(0.35, 1.38),
      new THREE.Vector2(0.005, 1.52),
    ];
  }

  const shellGeo = new THREE.LatheGeometry(pts, radialSegs, phiStart, Math.PI);
  group.add(new THREE.Mesh(shellGeo, outerMat), new THREE.Mesh(shellGeo, innerMat));

  // Extra signature accents per nose cone style
  if (style === 'needle' && side > 0) {
    const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.036, 0.72, 10), titaniumMat);
    pitot.position.y = 2.42;
    group.add(pitot);
  } else if (style === 'retro_bulb') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 8, 22, Math.PI), titaniumMat);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    collar.position.y = -0.35;
    group.add(collar);
  } else if (style === 'hammerhead') {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.14), accentMat);
    rib.position.set(side * 1.05, -0.35, 0);
    group.add(rib);
  }

  // Split-seam latch ribs along z = ±r
  const latchGeo = new THREE.BoxGeometry(0.06, 0.16, 0.08);
  for (const zSign of [-1, 1]) {
    for (const yPos of [-1.1, -0.25, 0.45]) {
      const r = style === 'hammerhead' ? 1.04 : style === 'retro_bulb' ? 0.92 : yPos > 0.3 ? 0.64 : 0.79;
      const latch = new THREE.Mesh(latchGeo, titaniumMat);
      latch.position.set(side * 0.03, yPos, zSign * r);
      group.add(latch);
    }
  }

  return group;
}

/**
 * Builds one of the 4 customizable 3D tail fin assemblies around the lower propulsion skirt.
 */
function buildTailFinsVariant(
  style: RocketFinStyle,
  accentMat: THREE.Material,
  trimMat: THREE.Material,
  titaniumMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  if (style === 'ring_halo') {
    // Futuristic circular ring-shroud stabilizer around the tail with 4 radial struts
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.56, 0.62, 32, 1, true), accentMat);
    ring.position.y = -2.62;
    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.50, 0.62, 32, 1, true),
      trimMat
    );
    innerRing.position.y = -2.62;
    const lipTop = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.045, 8, 32), titaniumMat);
    lipTop.rotation.x = Math.PI / 2;
    lipTop.position.y = -2.31;
    const lipBot = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.045, 8, 32), titaniumMat);
    lipBot.rotation.x = Math.PI / 2;
    lipBot.position.y = -2.93;
    group.add(ring, innerRing, lipTop, lipBot);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.08), titaniumMat);
      strut.position.set(Math.cos(a) * 1.08, -2.62, Math.sin(a) * 1.08);
      strut.rotation.y = -a;
      group.add(strut);
    }
    return group;
  }

  const makeFinGeo = (): THREE.ExtrudeGeometry => {
    const s = new THREE.Shape();
    if (style === 'delta') {
      s.moveTo(0, -2.92);
      s.lineTo(0.82, -3.15);
      s.lineTo(0.82, -2.62);
      s.lineTo(0, -1.68);
      s.closePath();
    } else if (style === 'swept') {
      s.moveTo(0, -2.88);
      s.lineTo(1.22, -3.48);
      s.lineTo(1.16, -2.95);
      s.lineTo(0.18, -1.85);
      s.lineTo(0, -1.52);
      s.closePath();
    } else {
      // 'twin_heavy'
      s.moveTo(0, -2.96);
      s.lineTo(0.95, -3.10);
      s.lineTo(0.95, -2.28);
      s.lineTo(0, -1.78);
      s.closePath();
    }
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    geo.translate(0, 0, -0.0375);
    return geo;
  };

  const finGeo = makeFinGeo();
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const finGrp = new THREE.Group();
    finGrp.rotation.y = ang;

    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.x = 0.68;
    finGrp.add(fin);

    if (style === 'swept') {
      const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.42, 6, 10), titaniumMat);
      pod.position.set(1.88, -3.18, 0);
      finGrp.add(pod);
    } else if (style === 'twin_heavy') {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.16), trimMat);
      rib.position.set(1.14, -2.65, 0);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.85, 8), titaniumMat);
      brace.position.set(1.12, -2.1, 0);
      brace.rotation.z = 0.72;
      finGrp.add(rib, brace);
    }

    group.add(finGrp);
  }

  return group;
}

/**
 * Creates a standalone 3D mesh for a jettisoned booster or fairing half so it can visibly tumble away in space.
 */
export function createDetachedPartMesh(kind: DetachedPart['kind']): THREE.Group {
  const textures = acquireSharedTextures();
  const bodyMat = new THREE.MeshStandardMaterial({ map: textures.boosterHull, roughness: 0.42, metalness: 0.18 });
  const fairingMat = new THREE.MeshStandardMaterial({ map: textures.fairingHull, roughness: 0.36, metalness: 0.16 });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#1D2538',
    roughness: 0.68,
    metalness: 0.25,
    side: THREE.BackSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.36, metalness: 0.14 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: COLOR_TITANIUM, roughness: 0.32, metalness: 0.78 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: '#262C38', roughness: 0.38, metalness: 0.85 });

  let group: THREE.Group;
  switch (kind) {
    case 'booster_left':
      group = buildBoosterVariant('retro_twin', -1, bodyMat, accentMat, titaniumMat, nozzleMat);
      break;
    case 'booster_right':
      group = buildBoosterVariant('retro_twin', 1, bodyMat, accentMat, titaniumMat, nozzleMat);
      break;
    case 'fairing_left':
      group = buildFairingHalfVariant('ogive', -1, fairingMat, innerMat, titaniumMat, accentMat);
      break;
    case 'fairing_right':
      group = buildFairingHalfVariant('ogive', 1, fairingMat, innerMat, titaniumMat, accentMat);
      break;
  }

  group.userData.usesSharedRocketTextures = true;
  return group;
}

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
  midMat: THREE.MeshBasicMaterial;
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
  return { group, outerMesh, midMesh, coreMesh, outerMat, midMat, coreMat };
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

  // Dynamic customizable materials & custom textures owned by this RocketModel instance
  private readonly coreHullMat: THREE.MeshStandardMaterial;
  private readonly capsuleMat: THREE.MeshStandardMaterial;
  private readonly fairingOuterMat: THREE.MeshStandardMaterial;
  private readonly fairingInnerMat: THREE.MeshStandardMaterial;
  private readonly boosterBodyMat: THREE.MeshStandardMaterial;
  private readonly accentMat: THREE.MeshStandardMaterial;
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly ceramicMat: THREE.MeshStandardMaterial;
  private readonly titaniumMat: THREE.MeshStandardMaterial;
  private readonly nozzleMat: THREE.MeshStandardMaterial;

  private customCoreTex: THREE.CanvasTexture | null = null;
  private customBoosterTex: THREE.CanvasTexture | null = null;
  private customFairingTex: THREE.CanvasTexture | null = null;
  private customCapsuleTex: THREE.CanvasTexture | null = null;
  private appliedDesignKey = '';

  // Toggleable 3D style containers
  private readonly boosterLeft: THREE.Group;
  private readonly boosterRight: THREE.Group;
  private readonly boosterLeftVariants: Record<RocketBoosterStyle, THREE.Group>;
  private readonly boosterRightVariants: Record<RocketBoosterStyle, THREE.Group>;

  private readonly fairingLeft: THREE.Group;
  private readonly fairingRight: THREE.Group;
  private readonly fairingLeftVariants: Record<RocketNoseStyle, THREE.Group>;
  private readonly fairingRightVariants: Record<RocketNoseStyle, THREE.Group>;

  private readonly finVariants: Record<RocketFinStyle, THREE.Group>;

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

    this.ceramicMat = new THREE.MeshStandardMaterial({
      color: COLOR_CERAMIC,
      roughness: 0.38,
      metalness: 0.1,
    });
    this.coreHullMat = new THREE.MeshStandardMaterial({
      map: this.textures.coreHull,
      bumpMap: this.textures.coreBump,
      bumpScale: 0.025,
      roughness: 0.4,
      metalness: 0.14,
    });
    this.capsuleMat = new THREE.MeshStandardMaterial({
      map: this.textures.capsuleHull,
      roughness: 0.38,
      metalness: 0.14,
    });
    this.fairingOuterMat = new THREE.MeshStandardMaterial({
      map: this.textures.fairingHull,
      roughness: 0.36,
      metalness: 0.14,
      side: THREE.FrontSide,
    });
    this.fairingInnerMat = new THREE.MeshStandardMaterial({
      color: '#1D2538',
      roughness: 0.68,
      metalness: 0.25,
      side: THREE.BackSide,
    });
    this.boosterBodyMat = new THREE.MeshStandardMaterial({
      map: this.textures.boosterHull,
      roughness: 0.42,
      metalness: 0.16,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: COLOR_ORANGE,
      roughness: 0.34,
      metalness: 0.14,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: COLOR_SLATE,
      roughness: 0.48,
      metalness: 0.52,
    });
    this.titaniumMat = new THREE.MeshStandardMaterial({
      color: COLOR_TITANIUM,
      roughness: 0.3,
      metalness: 0.82,
    });
    this.nozzleMat = new THREE.MeshStandardMaterial({
      color: '#252B37',
      roughness: 0.34,
      metalness: 0.88,
    });

    // =========================================================================
    // 1. CORE FUSELAGE & ENGINE SECTION (y = -3.75 to +1.75)
    // =========================================================================
    const mainTank = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.74, 3.45, 28), this.coreHullMat);
    mainTank.position.y = -0.35;
    this.exteriorGroup.add(mainTank);

    const skirtPts = [
      new THREE.Vector2(0.56, -2.92),
      new THREE.Vector2(0.70, -2.68),
      new THREE.Vector2(0.76, -2.10),
      new THREE.Vector2(0.74, -2.04),
    ];
    const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPts, 28), this.trimMat);
    this.exteriorGroup.add(skirt);

    const lowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 12, 28), this.titaniumMat);
    lowerRing.rotation.x = Math.PI / 2;
    lowerRing.position.y = -2.08;
    this.exteriorGroup.add(lowerRing);

    for (const zSign of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.2, 10), this.titaniumMat);
      pipe.position.set(0.18 * zSign, -0.42, zSign * 0.75);
      this.exteriorGroup.add(pipe);
    }

    // 4 Toggleable Tail Fin Styles around lower skirt
    const finStyles: RocketFinStyle[] = ['delta', 'swept', 'twin_heavy', 'ring_halo'];
    this.finVariants = {} as Record<RocketFinStyle, THREE.Group>;
    for (const st of finStyles) {
      const fg = buildTailFinsVariant(st, this.accentMat, this.trimMat, this.titaniumMat);
      fg.visible = st === 'delta';
      this.exteriorGroup.add(fg);
      this.finVariants[st] = fg;
    }

    const bellPts = [
      new THREE.Vector2(0.26, -2.84),
      new THREE.Vector2(0.24, -2.98),
      new THREE.Vector2(0.42, -3.38),
      new THREE.Vector2(0.54, -3.74),
      new THREE.Vector2(0.50, -3.74),
      new THREE.Vector2(0.38, -3.38),
      new THREE.Vector2(0.20, -2.98),
    ];
    this.exteriorGroup.add(new THREE.Mesh(new THREE.LatheGeometry(bellPts, 28), this.nozzleMat));

    for (const [ny, nr] of [
      [-3.18, 0.35],
      [-3.45, 0.46],
      [-3.69, 0.54],
    ]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(nr, 0.018, 8, 24), this.titaniumMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = ny;
      this.exteriorGroup.add(band);
    }

    this.throatGlowMat = new THREE.MeshBasicMaterial({
      color: '#FFCC66',
      transparent: true,
      opacity: 0.15,
    });
    const throatDisk = new THREE.Mesh(new THREE.CircleGeometry(0.24, 18), this.throatGlowMat);
    throatDisk.rotation.x = Math.PI / 2;
    throatDisk.position.y = -3.02;
    this.exteriorGroup.add(throatDisk);

    const interstage = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.74, 0.42, 24), this.trimMat);
    interstage.position.y = 1.56;
    this.exteriorGroup.add(interstage);

    const sepRing = new THREE.Mesh(new THREE.TorusGeometry(0.73, 0.038, 10, 24), this.titaniumMat);
    sepRing.rotation.x = Math.PI / 2;
    sepRing.position.y = 1.76;
    this.exteriorGroup.add(sepRing);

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
    this.exteriorGroup.add(new THREE.Mesh(new THREE.LatheGeometry(capsulePts, 28), this.capsuleMat));

    const chuteCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.18, 20), this.titaniumMat);
    chuteCap.position.y = 3.74;
    this.exteriorGroup.add(chuteCap);

    const portholeGroup = new THREE.Group();
    portholeGroup.position.set(0, 2.58, 0.61);
    portholeGroup.rotation.x = -0.17;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.042, 12, 24), this.titaniumMat);
    const glassMat = new THREE.MeshStandardMaterial({
      color: COLOR_CYAN,
      emissive: COLOR_CYAN,
      emissiveIntensity: 1.35,
      roughness: 0.12,
      metalness: 0.2,
    });
    const portholeGlass = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      glassMat
    );
    portholeGlass.rotation.x = Math.PI / 2;
    portholeGlass.scale.set(1, 1, 0.45);
    portholeGroup.add(bezel, portholeGlass);
    this.exteriorGroup.add(portholeGroup);

    for (const xSign of [-1, 1]) {
      const sidePort = new THREE.Group();
      sidePort.position.set(xSign * 0.59, 2.66, 0);
      sidePort.rotation.y = xSign * (Math.PI / 2);
      sidePort.rotation.x = -0.17;
      const sBezel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 10, 18), this.titaniumMat);
      const sGlass = new THREE.Mesh(new THREE.CircleGeometry(0.10, 16), glassMat);
      sGlass.position.z = 0.01;
      sidePort.add(sBezel, sGlass);
      this.exteriorGroup.add(sidePort);
    }

    this.retroMat = new THREE.MeshBasicMaterial({
      color: COLOR_CYAN,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const retroPlumeGeo = new THREE.ConeGeometry(0.13, 1.45, 12, 1, true);
    retroPlumeGeo.translate(0, 0.72, 0);

    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const pod = new THREE.Group();
      pod.position.set(Math.cos(ang) * 0.56, 3.05, Math.sin(ang) * 0.56);
      pod.rotation.y = -ang;

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), this.trimMat);
      const miniNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.1, 10), this.titaniumMat);
      miniNozzle.position.set(0.04, 0.14, 0);
      miniNozzle.rotation.z = -0.32;

      const puff = new THREE.Mesh(retroPlumeGeo, this.retroMat);
      puff.position.set(0.07, 0.2, 0);
      puff.rotation.z = -0.32;
      puff.visible = false;
      pod.add(housing, miniNozzle, puff);
      this.retroPlumes.push(puff);
      this.exteriorGroup.add(pod);
    }

    // =========================================================================
    // 3. CUSTOMIZABLE DETACHABLE SIDE BOOSTERS (4 STYLES ON LEFT & RIGHT)
    // =========================================================================
    this.boosterLeft = new THREE.Group();
    this.boosterLeft.position.set(-1.18, -1.08, 0);
    this.exteriorGroup.add(this.boosterLeft);

    this.boosterRight = new THREE.Group();
    this.boosterRight.position.set(1.18, -1.08, 0);
    this.exteriorGroup.add(this.boosterRight);

    const boosterStyles: RocketBoosterStyle[] = ['retro_twin', 'quad_pods', 'aero_shroud', 'sleek_heavy'];
    this.boosterLeftVariants = {} as Record<RocketBoosterStyle, THREE.Group>;
    this.boosterRightVariants = {} as Record<RocketBoosterStyle, THREE.Group>;
    for (const bs of boosterStyles) {
      const bl = buildBoosterVariant(bs, -1, this.boosterBodyMat, this.accentMat, this.titaniumMat, this.nozzleMat);
      const br = buildBoosterVariant(bs, 1, this.boosterBodyMat, this.accentMat, this.titaniumMat, this.nozzleMat);
      bl.visible = bs === 'retro_twin';
      br.visible = bs === 'retro_twin';
      this.boosterLeft.add(bl);
      this.boosterRight.add(br);
      this.boosterLeftVariants[bs] = bl;
      this.boosterRightVariants[bs] = br;
    }

    // =========================================================================
    // 4. CUSTOMIZABLE 2-HALF DETACHABLE NOSE FAIRINGS (4 STYLES)
    // =========================================================================
    this.fairingLeft = new THREE.Group();
    this.fairingLeft.position.y = 3.10;
    this.exteriorGroup.add(this.fairingLeft);

    this.fairingRight = new THREE.Group();
    this.fairingRight.position.y = 3.10;
    this.exteriorGroup.add(this.fairingRight);

    const noseStyles: RocketNoseStyle[] = ['ogive', 'needle', 'retro_bulb', 'hammerhead'];
    this.fairingLeftVariants = {} as Record<RocketNoseStyle, THREE.Group>;
    this.fairingRightVariants = {} as Record<RocketNoseStyle, THREE.Group>;
    for (const ns of noseStyles) {
      const fl = buildFairingHalfVariant(
        ns,
        -1,
        this.fairingOuterMat,
        this.fairingInnerMat,
        this.titaniumMat,
        this.accentMat
      );
      const fr = buildFairingHalfVariant(
        ns,
        1,
        this.fairingOuterMat,
        this.fairingInnerMat,
        this.titaniumMat,
        this.accentMat
      );
      fl.visible = ns === 'ogive';
      fr.visible = ns === 'ogive';
      this.fairingLeft.add(fl);
      this.fairingRight.add(fr);
      this.fairingLeftVariants[ns] = fl;
      this.fairingRightVariants[ns] = fr;
    }

    // =========================================================================
    // 5. 4 ARTICULATED LANDING LEGS (footpads rest precisely at y = -4.20)
    // =========================================================================
    const legAngs = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const ang of legAngs) {
      const mount = new THREE.Group();
      mount.rotation.y = ang;
      mount.position.set(0, -2.55, 0);

      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.18), this.titaniumMat);
      bracket.position.set(0.73, 0, 0);
      mount.add(bracket);

      const pivot = new THREE.Group();
      pivot.position.set(0.76, 0, 0);

      const upperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 1.05, 10), this.ceramicMat);
      upperStrut.position.y = -0.52;
      pivot.add(upperStrut);

      const lowerStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.92, 10), this.titaniumMat);
      lowerStrut.position.y = -1.35;
      pivot.add(lowerStrut);

      const pistonUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.95, 8), this.accentMat);
      pistonUpper.position.set(-0.18, -0.45, 0);
      pistonUpper.rotation.z = -0.25;
      pivot.add(pistonUpper);

      const footPad = new THREE.Group();
      footPad.position.set(0, -1.84, 0);

      const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.08, 14), this.accentMat);
      const padRim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.025, 8, 14), this.trimMat);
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
    // 7. REENTRY PLASMA HEAT SHELL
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
    this.chuteRoot = new THREE.Group();
    this.chuteRoot.position.set(0, this.chuteRiserY, 0);
    this.chuteRoot.visible = false;
    this.group.add(this.chuteRoot);

    this.chuteCanopyGroup = new THREE.Group();
    this.chuteCanopyGroup.position.set(0, 7.6, 0);
    this.chuteRoot.add(this.chuteCanopyGroup);

    const canopyGeo = new THREE.SphereGeometry(3.8, 32, 16, 0, Math.PI * 2, 0.16, Math.PI * 0.46);
    const canopyMat = new THREE.MeshStandardMaterial({
      map: this.textures.chuteCanopy,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
    canopyMesh.position.y = -0.35;
    this.chuteCanopyGroup.add(canopyMesh);

    const lineMat = new THREE.MeshBasicMaterial({ color: '#E8E3D8' });
    const unitLineGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 5);
    unitLineGeo.translate(0, 0.5, 0);
    for (let i = 0; i < 8; i++) {
      const lineMesh = new THREE.Mesh(unitLineGeo, lineMat);
      this.chuteRoot.add(lineMesh);
      this.shroudLines.push(lineMesh);
    }
  }

  private disposeCustomTextures(): void {
    this.customCoreTex?.dispose();
    this.customBoosterTex?.dispose();
    this.customFairingTex?.dispose();
    this.customCapsuleTex?.dispose();
    this.customCoreTex = null;
    this.customBoosterTex = null;
    this.customFairingTex = null;
    this.customCapsuleTex = null;
  }

  /**
   * Applies custom rocket design (10 liveries, 6 decals + custom ship name, 4 nose cones,
   * 4 tail fin styles, 4 booster styles, 5 exhaust plume colors) with signature caching.
   */
  public applyRocketDesign(design: RocketDesign): void {
    const key = `${design.name}|${design.liveryId}|${design.noseStyle}|${design.finStyle}|${design.boosterStyle}|${design.plumeId}|${design.decalId}`;
    if (key === this.appliedDesignKey) return;
    this.appliedDesignKey = key;

    const livery = getLiveryById(design.liveryId);
    const plume = getPlumeById(design.plumeId);

    // 1. Regenerate crisp procedural canvas textures cleanly (disposing previous custom textures)
    this.disposeCustomTextures();
    this.customCoreTex = makeCustomCoreHullTexture(livery, design.decalId, design.name);
    this.customBoosterTex = makeCustomBoosterTexture(livery);
    this.customFairingTex = makeCustomFairingTexture(livery, design.decalId);
    this.customCapsuleTex = makeCustomCapsuleTexture(livery);

    this.coreHullMat.map = this.customCoreTex;
    this.coreHullMat.metalness = livery.metalness;
    this.coreHullMat.roughness = livery.roughness;
    this.coreHullMat.needsUpdate = true;

    this.boosterBodyMat.map = this.customBoosterTex;
    this.boosterBodyMat.metalness = livery.metalness;
    this.boosterBodyMat.roughness = livery.roughness;
    this.boosterBodyMat.needsUpdate = true;

    this.fairingOuterMat.map = this.customFairingTex;
    this.fairingOuterMat.metalness = livery.metalness;
    this.fairingOuterMat.roughness = livery.roughness;
    this.fairingOuterMat.needsUpdate = true;

    this.capsuleMat.map = this.customCapsuleTex;
    this.capsuleMat.metalness = livery.metalness;
    this.capsuleMat.roughness = livery.roughness;
    this.capsuleMat.needsUpdate = true;

    this.ceramicMat.color.set(livery.hullColor);
    this.accentMat.color.set(livery.accentColor);
    this.trimMat.color.set(livery.trimColor);

    // 2. Toggle 4 Nose Cone Styles (on both fairing halves)
    for (const [style, grp] of Object.entries(this.fairingLeftVariants)) {
      grp.visible = style === design.noseStyle;
    }
    for (const [style, grp] of Object.entries(this.fairingRightVariants)) {
      grp.visible = style === design.noseStyle;
    }

    // 3. Toggle 4 Tail Fin Styles
    for (const [style, grp] of Object.entries(this.finVariants)) {
      grp.visible = style === design.finStyle;
    }

    // 4. Toggle 4 Booster Pack Styles & adjust booster plume vertical mount for extra-tall heavy cores
    for (const [style, grp] of Object.entries(this.boosterLeftVariants)) {
      grp.visible = style === design.boosterStyle;
    }
    for (const [style, grp] of Object.entries(this.boosterRightVariants)) {
      grp.visible = style === design.boosterStyle;
    }
    const srbPlumeY = design.boosterStyle === 'sleek_heavy' ? -3.02 : design.boosterStyle === 'quad_pods' ? -2.22 : -2.54;
    this.srbPlumeLeft.group.position.y = srbPlumeY;
    this.srbPlumeRight.group.position.y = srbPlumeY;

    // 5. Update 5 Exhaust Plume Colors across main engine, boosters, throat & dynamic light
    const applyPlumeColors = (rig: PlumeRig) => {
      rig.outerMat.uniforms.uOuterColor.value.set(plume.outerColor);
      rig.outerMat.uniforms.uMidColor.value.set(plume.innerColor);
      rig.midMat.color.set(plume.innerColor);
      rig.coreMat.color.set('#FFFFFF');
    };
    applyPlumeColors(this.mainPlume);
    applyPlumeColors(this.srbPlumeLeft);
    applyPlumeColors(this.srbPlumeRight);
    this.throatGlowMat.color.set(plume.innerColor);
    this.engineLight.color.set(plume.lightColor);
  }

  private applyLegPose(deploy: number): void {
    const deployedAngle = 0.495;
    const stowedAngle = 2.86;
    const angle = THREE.MathUtils.lerp(stowedAngle, deployedAngle, deploy);

    for (const leg of this.legs) {
      leg.pivot.rotation.z = angle;
      leg.footPad.rotation.z = -angle * deploy;
      leg.pistonUpper.scale.y = THREE.MathUtils.lerp(0.68, 1.08, deploy);
    }
  }

  public setCockpitMode(inCockpit: boolean): void {
    this.exteriorGroup.visible = !inCockpit;
  }

  /**
   * Studio Hangar Preview Pose: stands heroically with all parts attached, landing legs deployed,
   * gentle colored idle nozzle shimmer, and subtle periodic RCS vent pulse.
   */
  public setPreviewPose(_dt: number, elapsedTime: number): void {
    this.exteriorGroup.visible = true;
    this.boosterLeft.visible = true;
    this.boosterRight.visible = true;
    this.fairingLeft.visible = true;
    this.fairingRight.visible = true;
    this.heatShell.visible = false;
    this.chuteRoot.visible = false;
    this.applyLegPose(1.0);

    // Subtle colored idle nozzle test shimmer so players immediately see their chosen exhaust plume!
    const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 22.0);
    this.mainPlume.group.visible = true;
    this.mainPlume.group.scale.set(0.62, 0.34 * shimmer, 0.62);
    this.mainPlume.outerMat.uniforms.uTime.value = elapsedTime;
    this.mainPlume.outerMat.uniforms.uIntensity.value = 0.72;
    this.mainPlume.coreMat.opacity = 0.78;
    this.throatGlowMat.opacity = 0.72 + 0.2 * Math.sin(elapsedTime * 8.0);

    this.srbPlumeLeft.group.visible = true;
    this.srbPlumeRight.group.visible = true;
    this.srbPlumeLeft.group.scale.set(0.58, 0.24 * shimmer, 0.58);
    this.srbPlumeRight.group.scale.set(0.58, 0.24 * shimmer, 0.58);
    this.srbPlumeLeft.outerMat.uniforms.uTime.value = elapsedTime;
    this.srbPlumeLeft.outerMat.uniforms.uIntensity.value = 0.62;
    this.srbPlumeRight.outerMat.uniforms.uTime.value = elapsedTime + 0.4;
    this.srbPlumeRight.outerMat.uniforms.uIntensity.value = 0.62;
    this.engineLight.intensity = 2.6;

    // Subtle periodic RCS vent pulse every 4.5s
    const ventCycle = elapsedTime % 4.5;
    const ventOn = ventCycle > 3.85 && ventCycle < 4.25;
    for (let i = 0; i < this.retroPlumes.length; i++) {
      this.retroPlumes[i].visible = ventOn;
      if (ventOn) {
        const s = 0.35 + 0.25 * Math.sin(elapsedTime * 28 + i);
        this.retroPlumes[i].scale.set(0.6, s, 0.6);
      }
    }
    this.retroMat.opacity = ventOn ? 0.55 : 0;
  }

  private readonly tmpTargetPos = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);

  public update(ship: ShipPhysicsState, dt: number, elapsedTime: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    this.boosterLeft.visible = ship.boostersAttached;
    this.boosterRight.visible = ship.boostersAttached;
    this.fairingLeft.visible = ship.fairingAttached;
    this.fairingRight.visible = ship.fairingAttached;

    const legTarget = ship.legsDeployed ? 1.0 : 0.0;
    this.legDeployAnim = THREE.MathUtils.lerp(
      this.legDeployAnim,
      legTarget,
      1 - Math.exp(-safeDt * 6.5)
    );
    this.applyLegPose(this.legDeployAnim);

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

    const targetLight = (mainActive ? mainIntensity * 5.2 : 0) + (srbActive ? 4.8 : 0);
    this.engineLight.intensity = targetLight * (0.9 + 0.1 * Math.sin(elapsedTime * 45.0));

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

    const heatFactor = THREE.MathUtils.clamp((ship.temperature - 650) / 520, 0, 1);
    this.heatShell.visible = heatFactor > 0.01 && this.exteriorGroup.visible;
    if (this.heatShell.visible) {
      this.heatMat.uniforms.uTime.value = elapsedTime;
      this.heatMat.uniforms.uHeat.value = heatFactor;
    }

    const showChute =
      (ship.chuteState === 'DEPLOYING' || ship.chuteState === 'OPEN') && ship.chuteInflate > 0.01;
    this.chuteRoot.visible = showChute;

    if (showChute) {
      const inf = THREE.MathUtils.clamp(ship.chuteInflate, 0.02, 1.0);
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
    this.disposeCustomTextures();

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
