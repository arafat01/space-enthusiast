import * as THREE from 'three';
import { PLANETS, PLANET_ORDER, RESOURCE_META, SATURN_BACKDROP, SUN_CONFIG } from '../data/planets';
import type {
  CrystalNode,
  DeployedRobotState,
  EvaState,
  PlanetConfig,
  PlanetId,
  RobotCallState,
  ShipPhysicsState,
  StationConstructionState,
  StationLocation,
  ToyInteractionEvent,
  Vec3Tuple,
} from '../types/game';
import { PlanetToysManager } from './RobotToys';
import { RoverModel } from './RoverModel';
import { createSpaceStationModel, type SpaceStationHandle } from './StationFactory';

const COLOR_CERAMIC = '#F4F1EA';
const COLOR_ORANGE = '#FF5A26';
const COLOR_CYAN = '#2CE6FF';
const COLOR_GOLD = '#FFB020';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fast tileable 2D value noise for seamless equirectangular procedural planet maps
function createTileableNoise(seed: number, gridW: number, gridH: number) {
  const rand = mulberry32(seed);
  const grid = new Float32Array(gridW * gridH);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }

  const sample = (u: number, v: number): number => {
    const x = (((u % 1) + 1) % 1) * gridW;
    const y = THREE.MathUtils.clamp(v, 0, 0.9999) * gridH;
    const x0 = Math.floor(x) % gridW;
    const x1 = (x0 + 1) % gridW;
    const y0 = Math.min(Math.floor(y), gridH - 1);
    const y1 = Math.min(y0 + 1, gridH - 1);
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const n00 = grid[y0 * gridW + x0];
    const n10 = grid[y0 * gridW + x1];
    const n01 = grid[y1 * gridW + x0];
    const n11 = grid[y1 * gridW + x1];

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };

  return (u: number, v: number, octaves = 4): number => {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += sample(u * freq, v * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context');
  }
  return [canvas, ctx];
}

function makeNebulaSkyTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const [canvas, ctx] = createCanvas(w, h);

  // Deep space navy base (#050914)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#040712');
  bg.addColorStop(0.5, '#070C1B');
  bg.addColorStop(1, '#040712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(4207);

  // Subtle diagonal Milky Way cosmic dust band
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 65; i++) {
    const t = i / 65;
    const x = t * w;
    const y = h * 0.5 + Math.sin(t * Math.PI * 2 + 0.6) * h * 0.22 + (rand() - 0.5) * 35;
    const rad = 28 + rand() * 58;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
    const palettePick = i % 3;
    if (palettePick === 0) {
      grad.addColorStop(0, 'rgba(56, 108, 178, 0.095)');
      grad.addColorStop(0.5, 'rgba(34, 60, 118, 0.04)');
      grad.addColorStop(1, 'rgba(5, 9, 20, 0)');
    } else if (palettePick === 1) {
      grad.addColorStop(0, 'rgba(44, 198, 224, 0.06)');
      grad.addColorStop(0.5, 'rgba(30, 72, 112, 0.025)');
      grad.addColorStop(1, 'rgba(5, 9, 20, 0)');
    } else {
      grad.addColorStop(0, 'rgba(165, 105, 175, 0.06)');
      grad.addColorStop(0.5, 'rgba(85, 58, 118, 0.02)');
      grad.addColorStop(1, 'rgba(5, 9, 20, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeSunTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  const fbm = createTileableNoise(777, 16, 8);
  const img = ctx.createImageData(512, 256);
  const d = img.data;

  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const n = fbm(u * 2.2, v * 2.2, 4);
      const cell = fbm(u * 6.0 + n * 0.25, v * 6.0 - n * 0.25, 3);
      const hot = THREE.MathUtils.clamp(n * 0.55 + cell * 0.65, 0, 1);

      const idx = (y * 512 + x) * 4;
      d[idx] = 255;
      d[idx + 1] = Math.floor(155 + hot * 95);
      d[idx + 2] = Math.floor(35 + Math.pow(hot, 2.2) * 195);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeSaturnTextures(): { planetMap: THREE.CanvasTexture; ringMap: THREE.CanvasTexture } {
  const [pCanvas, pCtx] = createCanvas(512, 256);
  const fbm = createTileableNoise(888, 12, 12);
  const img = pCtx.createImageData(512, 256);
  const d = img.data;

  for (let y = 0; y < 256; y++) {
    const v = y / 256;
    const lat = Math.abs(v - 0.5) * 2;
    const band =
      Math.sin(v * Math.PI * 16) * 0.35 +
      Math.sin(v * Math.PI * 7 + 1.1) * 0.3 +
      Math.cos(v * Math.PI * 28) * 0.12;

    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const swirl = (fbm(u * 3.0, v * 8.0, 3) - 0.5) * 0.22;
      const t = THREE.MathUtils.clamp(0.55 + band * 0.32 + swirl - lat * 0.22, 0, 1);
      const idx = (y * 512 + x) * 4;
      d[idx] = Math.floor(THREE.MathUtils.lerp(178, 244, t));
      d[idx + 1] = Math.floor(THREE.MathUtils.lerp(142, 214, t));
      d[idx + 2] = Math.floor(THREE.MathUtils.lerp(94, 158, t));
      d[idx + 3] = 255;
    }
  }
  pCtx.putImageData(img, 0, 0);

  const planetMap = new THREE.CanvasTexture(pCanvas);
  planetMap.colorSpace = THREE.SRGBColorSpace;
  planetMap.wrapS = THREE.RepeatWrapping;

  // Radial multi-band ring texture (horizontal u = 0 inner -> 1 outer)
  const [rCanvas, rCtx] = createCanvas(512, 32);
  for (let x = 0; x < 512; x++) {
    const t = x / 511;
    let alpha = 0;
    let r = 236;
    let g = 212;
    let b = 165;

    if (t < 0.16) {
      alpha = THREE.MathUtils.smoothstep(t, 0.02, 0.12) * 0.32;
      r = 175;
      g = 152;
      b = 122;
    } else if (t < 0.58) {
      const ringlet = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 78);
      alpha = (0.72 + 0.2 * Math.sin((t - 0.16) * Math.PI * 2.2)) * ringlet;
      r = 245;
      g = 222;
      b = 178;
    } else if (t < 0.65) {
      alpha = 0.05;
      r = 90;
      g = 80;
      b = 70;
    } else if (t < 0.94) {
      const encke = Math.abs(t - 0.86) < 0.014 ? 0.15 : 1.0;
      const ringlet = 0.88 + 0.12 * Math.sin(t * 175);
      alpha = 0.56 * encke * ringlet;
      r = 224;
      g = 196;
      b = 150;
    } else {
      alpha = THREE.MathUtils.smoothstep(1.0 - t, 0.0, 0.06) * 0.22;
    }

    rCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${THREE.MathUtils.clamp(alpha, 0, 0.92).toFixed(3)})`;
    rCtx.fillRect(x, 0, 1, 32);
  }

  const ringMap = new THREE.CanvasTexture(rCanvas);
  ringMap.colorSpace = THREE.SRGBColorSpace;
  return { planetMap, ringMap };
}

interface PlanetTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
  cloudMap?: THREE.CanvasTexture;
  highCloudMap?: THREE.CanvasTexture;
}

function generatePlanetTextures(id: PlanetId): PlanetTextureBundle {
  const w = id === 'earth' ? 1024 : 512;
  const h = id === 'earth' ? 512 : 256;
  const bw = 512;
  const bh = 256;
  const [albedoC, albedoCtx] = createCanvas(w, h);
  const [bumpC, bumpCtx] = createCanvas(bw, bh);

  const albedoImg = albedoCtx.createImageData(w, h);
  const bumpImg = bumpCtx.createImageData(bw, bh);
  const ad = albedoImg.data;
  const bd = bumpImg.data;

  const setPixel = (x: number, y: number, r: number, g: number, b: number, bumpVal: number) => {
    const idx = (y * w + x) * 4;
    ad[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
    ad[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
    ad[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
    ad[idx + 3] = 255;

    // Write 512x256 bump map cleanly (for 1024x512 Earth, sample every even x/y coordinate)
    // Smoothly flatten bump values right at extreme poles (v < 0.06 || v > 0.94) so
    // equirectangular UV bump derivatives never produce radial spokes at the pole!
    if (w === bw || ((x & 1) === 0 && (y & 1) === 0)) {
      const bx = w === bw ? x : x >> 1;
      const by = h === bh ? y : y >> 1;
      const bIdx = (by * bw + bx) * 4;
      const vNorm = by / (bh - 1);
      const poleFlat = Math.min(
        THREE.MathUtils.smoothstep(vNorm, 0.0, 0.075),
        THREE.MathUtils.smoothstep(1.0 - vNorm, 0.0, 0.075)
      );
      const bv = THREE.MathUtils.clamp(Math.round(THREE.MathUtils.lerp(128, bumpVal, poleFlat)), 0, 255);
      bd[bIdx] = bv;
      bd[bIdx + 1] = bv;
      bd[bIdx + 2] = bv;
      bd[bIdx + 3] = 255;
    }
  };

  if (id === 'earth') {
    const fbm = createTileableNoise(101, 14, 7);
    const detail = createTileableNoise(202, 32, 16);
    const river = createTileableNoise(311, 20, 10);

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const lat = Math.abs(v - 0.5) * 2;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = fbm(u * 1.4, v * 1.4, 4);
        const d = detail(u * 3.4, v * 3.4, 3);
        const rNoise = river(u * 2.2, v * 2.4, 3);
        const elev = n * 0.76 + d * 0.24;

        // Guaranteed lush temperate coastal continent around +Y north pole (~upper 16% of texture)
        const coastLine = 0.165 + (n - 0.5) * 0.085 + (d - 0.5) * 0.025;
        if (v < coastLine) {
          const shoreDist = coastLine - v;
          const isRiverChannel =
            v > 0.042 &&
            shoreDist < 0.105 &&
            Math.abs(rNoise - 0.5) < 0.014 + (0.105 - shoreDist) * 0.08;

          if (isRiverChannel) {
            // Turquoise coastal river delta winding out toward sea
            setPixel(x, y, 52, 146, 178, 100);
          } else if (shoreDist < 0.016) {
            // Warm sandy coastline beach
            setPixel(x, y, 218 + d * 16, 202 + d * 14, 152 + d * 12, 126 + d * 12);
          } else if (v < 0.045) {
            // Spaceport coastal green basin (rich meadow & warm sandy earth paths)
            const grass = d * 0.7 + n * 0.3;
            setPixel(
              x,
              y,
              THREE.MathUtils.lerp(76, 128, grass),
              THREE.MathUtils.lerp(154, 182, grass),
              THREE.MathUtils.lerp(86, 106, grass),
              142 + grass * 28
            );
          } else {
            // Detailed temperate hills, evergreen forest patches, and warm upland meadows
            const hill = THREE.MathUtils.smoothstep(elev, 0.54, 0.82);
            const forest = THREE.MathUtils.smoothstep(d, 0.38, 0.72);
            const r = THREE.MathUtils.lerp(56, 166, hill * 0.65 + (1 - forest) * 0.35);
            const g = THREE.MathUtils.lerp(136, 174, 1 - forest * 0.45);
            const b = THREE.MathUtils.lerp(74, 102, hill * 0.6 + (1 - forest) * 0.2);
            setPixel(x, y, r, g, b, 146 + hill * 68 + d * 24);
          }
        } else if (v > 0.90 - n * 0.05) {
          // South polar ice cap
          setPixel(x, y, 236, 242, 248, 170);
        } else if (elev < 0.475) {
          // Deep cobalt ocean -> turquoise coastal shelf near continent & islands
          const nearNorthCoast = THREE.MathUtils.smoothstep(coastLine + 0.055, coastLine, v);
          const shallow = Math.max(THREE.MathUtils.smoothstep(elev, 0.36, 0.475), nearNorthCoast * 0.85);
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(16, 44, shallow),
            THREE.MathUtils.lerp(68, 162, shallow),
            THREE.MathUtils.lerp(134, 192, shallow),
            90
          );
        } else if (elev < 0.515) {
          // Warm coastal beach
          setPixel(x, y, 214, 200, 154, 128);
        } else if (elev < 0.68) {
          // Stylized Pixar lush green & warm ochre biomes
          const arid = THREE.MathUtils.smoothstep(d, 0.52, 0.8) * (1 - lat * 0.7);
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(62, 190, arid),
            THREE.MathUtils.lerp(154, 152, arid),
            THREE.MathUtils.lerp(90, 94, arid),
            142 + (elev - 0.515) * 260
          );
        } else {
          // Mountain highlands & snow tips
          const peak = THREE.MathUtils.smoothstep(elev, 0.68, 0.84);
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(122, 238, peak),
            THREE.MathUtils.lerp(118, 240, peak),
            THREE.MathUtils.lerp(112, 245, peak),
            188 + peak * 65
          );
        }
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);

    // Lower cumulus global cloud texture (512x256)
    const [cCanvas, cCtx] = createCanvas(512, 256);
    const cNoise = createTileableNoise(303, 18, 9);
    const cImg = cCtx.createImageData(512, 256);
    const cd = cImg.data;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const c = cNoise(u * 2.2, v * 2.2, 4);
        const alpha = THREE.MathUtils.smoothstep(c, 0.51, 0.75) * 225;
        const idx = (y * 512 + x) * 4;
        cd[idx] = 252;
        cd[idx + 1] = 250;
        cd[idx + 2] = 248;
        cd[idx + 3] = Math.round(alpha);
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    const cloudMap = new THREE.CanvasTexture(cCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    // Upper wispy cirrus global cloud texture (512x256)
    const [hCanvas, hCtx] = createCanvas(512, 256);
    const hNoise = createTileableNoise(309, 22, 11);
    const hImg = hCtx.createImageData(512, 256);
    const hd = hImg.data;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const c = hNoise(u * 1.6 + Math.sin(v * 10) * 0.08, v * 3.6, 3);
        const alpha = THREE.MathUtils.smoothstep(c, 0.58, 0.84) * 145;
        const idx = (y * 512 + x) * 4;
        hd[idx] = 225;
        hd[idx + 1] = 242;
        hd[idx + 2] = 255;
        hd[idx + 3] = Math.round(alpha);
      }
    }
    hCtx.putImageData(hImg, 0, 0);
    const highCloudMap = new THREE.CanvasTexture(hCanvas);
    highCloudMap.colorSpace = THREE.SRGBColorSpace;
    highCloudMap.wrapS = THREE.RepeatWrapping;

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 2;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    return { map, bumpMap, cloudMap, highCloudMap };
  }

  if (id === 'moon' || id === 'mercury') {
    const isMercury = id === 'mercury';
    const fbm = createTileableNoise(isMercury ? 505 : 404, 16, 8);
    const rand = mulberry32(isMercury ? 911 : 612);

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = fbm(u * 2.0, v * 2.0, 4);
        const maria = THREE.MathUtils.smoothstep(n, 0.35, 0.65);
        if (isMercury) {
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(72, 134, maria),
            THREE.MathUtils.lerp(66, 124, maria),
            THREE.MathUtils.lerp(62, 118, maria),
            110 + maria * 55
          );
        } else {
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(96, 174, maria),
            THREE.MathUtils.lerp(104, 182, maria),
            THREE.MathUtils.lerp(116, 194, maria),
            110 + maria * 50
          );
        }
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);

    const craterCount = isMercury ? 75 : 68;
    for (let i = 0; i < craterCount; i++) {
      const cx = rand() * w;
      const cy = 22 + rand() * (h - 44);
      const r = 4 + Math.pow(rand(), 1.9) * 26;

      const offsets = cx < r ? [0, w] : cx > w - r ? [0, -w] : [0];
      for (const ox of offsets) {
        const px = cx + ox;
        const rimGrad = albedoCtx.createRadialGradient(px, cy, r * 0.65, px, cy, r * 1.18);
        rimGrad.addColorStop(0, isMercury ? 'rgba(182, 176, 168, 0.42)' : 'rgba(220, 228, 240, 0.45)');
        rimGrad.addColorStop(0.6, 'rgba(150, 155, 165, 0.1)');
        rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        albedoCtx.fillStyle = rimGrad;
        albedoCtx.beginPath();
        albedoCtx.arc(px, cy, r * 1.18, 0, Math.PI * 2);
        albedoCtx.fill();

        albedoCtx.fillStyle = isMercury ? 'rgba(38, 34, 32, 0.56)' : 'rgba(66, 74, 88, 0.52)';
        albedoCtx.beginPath();
        albedoCtx.arc(px, cy, r * 0.78, 0, Math.PI * 2);
        albedoCtx.fill();

        bumpCtx.strokeStyle = 'rgba(235, 235, 235, 0.85)';
        bumpCtx.lineWidth = Math.max(1.5, r * 0.16);
        bumpCtx.beginPath();
        bumpCtx.arc(px, cy, r * 0.88, 0, Math.PI * 2);
        bumpCtx.stroke();

        bumpCtx.fillStyle = 'rgba(32, 32, 32, 0.78)';
        bumpCtx.beginPath();
        bumpCtx.arc(px, cy, r * 0.74, 0, Math.PI * 2);
        bumpCtx.fill();
      }
    }

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 2;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    return { map, bumpMap };
  }

  if (id === 'mars') {
    const fbm = createTileableNoise(606, 16, 8);
    const canyonNoise = createTileableNoise(607, 24, 12);
    const rand = mulberry32(608);

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = fbm(u * 1.8, v * 1.8, 4);
        const ridge = Math.abs(canyonNoise(u * 2.6, v * 2.6, 3) - 0.5) * 2;
        const canyon = THREE.MathUtils.smoothstep(ridge, 0.0, 0.18);

        if (v > 0.93) {
          setPixel(x, y, 234, 224, 214, 155);
        } else {
          const rust = THREE.MathUtils.clamp(n * 0.8 + canyon * 0.25, 0, 1);
          setPixel(
            x,
            y,
            THREE.MathUtils.lerp(132, 222, rust),
            THREE.MathUtils.lerp(52, 112, rust),
            THREE.MathUtils.lerp(32, 68, rust),
            95 + canyon * 75 + n * 55
          );
        }
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);

    for (let i = 0; i < 36; i++) {
      const cx = rand() * w;
      const cy = 24 + rand() * (h - 48);
      const r = 5 + rand() * 18;
      albedoCtx.fillStyle = 'rgba(92, 34, 20, 0.42)';
      albedoCtx.beginPath();
      albedoCtx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
      albedoCtx.fill();

      bumpCtx.strokeStyle = 'rgba(220,220,220,0.65)';
      bumpCtx.lineWidth = 2;
      bumpCtx.beginPath();
      bumpCtx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
      bumpCtx.stroke();
    }

    const [dCanvas, dCtx] = createCanvas(512, 256);
    const dNoise = createTileableNoise(609, 16, 8);
    const dImg = dCtx.createImageData(512, 256);
    const dd = dImg.data;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const streak = dNoise(u * 1.6 + Math.sin(v * 8) * 0.1, v * 3.5, 3);
        const idx = (y * 512 + x) * 4;
        dd[idx] = 240;
        dd[idx + 1] = 154;
        dd[idx + 2] = 114;
        dd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(streak, 0.48, 0.82) * 120);
      }
    }
    dCtx.putImageData(dImg, 0, 0);
    const cloudMap = new THREE.CanvasTexture(dCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 2;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    return { map, bumpMap, cloudMap, highCloudMap: cloudMap };
  }

  if (id === 'venus') {
    const fbm = createTileableNoise(707, 14, 7);
    const fissure = createTileableNoise(708, 22, 11);
    const [emC, emCtx] = createCanvas(bw, bh);
    const emImg = emCtx.createImageData(bw, bh);
    const ed = emImg.data;

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const swirl = fbm(u * 1.5 + Math.sin(v * Math.PI * 5) * 0.14, v * 2.4, 4);
        const crack = Math.abs(fissure(u * 3.2, v * 3.2, 3) - 0.5) * 2;
        const vent = 1.0 - THREE.MathUtils.smoothstep(crack, 0.0, 0.09);
        const idx = (y * bw + x) * 4;

        setPixel(
          x,
          y,
          THREE.MathUtils.lerp(168, 242, swirl),
          THREE.MathUtils.lerp(104, 186, swirl),
          THREE.MathUtils.lerp(36, 92, swirl),
          115 + swirl * 80 - vent * 50
        );

        ed[idx] = Math.round(vent * 255);
        ed[idx + 1] = Math.round(vent * 112);
        ed[idx + 2] = Math.round(vent * 24);
        ed[idx + 3] = 255;
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    emCtx.putImageData(emImg, 0, 0);

    const [cCanvas, cCtx] = createCanvas(512, 256);
    const cNoise = createTileableNoise(709, 14, 7);
    const cImg = cCtx.createImageData(512, 256);
    const cd = cImg.data;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const band = cNoise(u * 2.0 + Math.cos(v * Math.PI * 6) * 0.18, v * 3.2, 4);
        const idx = (y * 512 + x) * 4;
        cd[idx] = 250;
        cd[idx + 1] = 204;
        cd[idx + 2] = 112;
        cd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(band, 0.3, 0.76) * 185);
      }
    }
    cCtx.putImageData(cImg, 0, 0);

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 2;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    const emissiveMap = new THREE.CanvasTexture(emC);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    const cloudMap = new THREE.CanvasTexture(cCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    return { map, bumpMap, emissiveMap, cloudMap, highCloudMap: cloudMap };
  }

  // Titan: hazy amber-ochre terrain + dark glossy hydrocarbon methane lakes
  const fbm = createTileableNoise(808, 16, 8);
  const lakeNoise = createTileableNoise(809, 20, 10);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = fbm(u * 1.8, v * 1.8, 4);
      const lake = lakeNoise(u * 2.4, v * 2.4, 3);

      if (lake < 0.34 && v > 0.12) {
        const depth = THREE.MathUtils.smoothstep(lake, 0.16, 0.34);
        setPixel(
          x,
          y,
          THREE.MathUtils.lerp(24, 54, depth),
          THREE.MathUtils.lerp(48, 76, depth),
          THREE.MathUtils.lerp(56, 72, depth),
          82
        );
      } else {
        setPixel(
          x,
          y,
          THREE.MathUtils.lerp(148, 224, n),
          THREE.MathUtils.lerp(88, 146, n),
          THREE.MathUtils.lerp(42, 72, n),
          126 + n * 78
        );
      }
    }
  }
  albedoCtx.putImageData(albedoImg, 0, 0);
  bumpCtx.putImageData(bumpImg, 0, 0);

  const [hCanvas, hCtx] = createCanvas(512, 256);
  const hNoise = createTileableNoise(810, 14, 7);
  const hImg = hCtx.createImageData(512, 256);
  const hd = hImg.data;
  for (let y = 0; y < 256; y++) {
    const v = y / 255;
    for (let x = 0; x < 512; x++) {
      const u = x / 512;
      const haz = hNoise(u * 1.8, v * 2.5, 3);
      const idx = (y * 512 + x) * 4;
      hd[idx] = 242;
      hd[idx + 1] = 158;
      hd[idx + 2] = 66;
      hd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(haz, 0.25, 0.85) * 145);
    }
  }
  hCtx.putImageData(hImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 2;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  const cloudMap = new THREE.CanvasTexture(hCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  return { map, bumpMap, cloudMap, highCloudMap: cloudMap };
}

const PLANET_TYPE_INDEX: Record<PlanetId, number> = {
  earth: 0,
  moon: 1,
  mars: 2,
  venus: 3,
  mercury: 4,
  titan: 5,
};

/**
 * Injects a multi-scale, distance-driven 3D object-space procedural detail & relief shader
 * into every planet's MeshStandardMaterial via `onBeforeCompile`:
 * - Eliminates polar UV pinching completely (`poleMask`) across every planet.
 * - Progressively sharpens surface detail from ANY approach angle (equator, mid-latitudes,
 *   or poles!) across 3 distance-driven LOD tiers (`1300 u -> 260 u`, `380 u -> 45 u`, `75 u -> 8 u`).
 * - Perturbs view-space surface normals via UV-free Mikkelsen screen-space derivatives (`dFdx`/`dFdy`)
 *   so sunlit crater lips, shadowed bowls, canyon ridges, and rocky pits emerge in crisp 3D relief!
 * - Preserves Three.js PBR lighting, fog, and `#include <logdepthbuf_*>` intact.
 */
function applyPlanetTriplanarDetail(
  mat: THREE.MeshStandardMaterial,
  id: PlanetId,
  radius: number
): void {
  const planetType = PLANET_TYPE_INDEX[id];
  mat.customProgramCacheKey = () => 'planet-triplanar-lod-v2';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPlanetType = { value: planetType };
    shader.uniforms.uPlanetRadius = { value: radius };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObjPos;
        varying vec3 vObjNormal;
        varying vec3 vWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vObjPos = position;
        vObjNormal = normalize(normal);
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uPlanetType;
        uniform float uPlanetRadius;
        varying vec3 vObjPos;
        varying vec3 vObjNormal;
        varying vec3 vWorldPos;

        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        vec3 hash33(vec3 p) {
          p = fract(p * vec3(0.1031, 0.1030, 0.0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yxx) * p.zyx);
        }

        float noise3(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          vec3 u = f * f * (3.0 - 2.0 * f);
          float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
          float nx00 = mix(n000, n100, u.x);
          float nx10 = mix(n010, n110, u.x);
          float nx01 = mix(n001, n101, u.x);
          float nx11 = mix(n011, n111, u.x);
          return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
        }

        float fbm3(vec3 p) {
          float s = 0.0;
          float a = 0.52;
          s += noise3(p) * a; p = p * 2.07 + vec3(13.7, -9.2, 5.4); a *= 0.5;
          s += noise3(p) * a; p = p * 2.05 + vec3(-7.1, 11.3, -8.6); a *= 0.5;
          s += noise3(p) * a;
          return s / 0.91;
        }

        // Fast 3D circular crater field (returns vec2(bowlDepth, rimHighlight))
        vec2 craterField3(vec3 p) {
          vec3 ip = floor(p);
          vec3 fp = fract(p);
          float minD = 2.0;
          for (int dz = -1; dz <= 1; dz++) {
            for (int dy = -1; dy <= 1; dy++) {
              for (int dx = -1; dx <= 1; dx++) {
                vec3 cell = vec3(float(dx), float(dy), float(dz));
                vec3 jitter = hash33(ip + cell) * 0.78 + 0.11;
                vec3 diff = cell + jitter - fp;
                minD = min(minD, dot(diff, diff));
              }
            }
          }
          float d = sqrt(minD);
          float bowl = smoothstep(0.43, 0.08, d);
          float rim = exp(-pow((d - 0.44) * 7.2, 2.0));
          return vec2(bowl, rim);
        }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        vec3 triNorm = normalize(vObjNormal);
        float poleMask = smoothstep(0.72, 0.94, abs(triNorm.y));
        float camDist = length(cameraPosition - vWorldPos);

        // 3 progressive approach detail tiers active across EVERY latitude of EVERY planet:
        float lodMid = smoothstep(1300.0, 260.0, camDist);
        float lodClose = smoothstep(380.0, 45.0, camDist);
        float lodMicro = smoothstep(75.0, 8.0, camDist);

        float rScale = 14.0 / max(uPlanetRadius, 1.0);
        float fMacro = fbm3(vObjPos * rScale);
        float fMid = fbm3(vObjPos * 0.068);
        float fBoulder = fbm3(vObjPos * 0.19);
        float triGrain = noise3(vObjPos * 0.62) * 0.62 + noise3(vObjPos * 1.95) * 0.38;

        float triReliefHeight = 0.0;
        float triReliefStrength = 0.0;

        // 1. Seamless Polar UV-Pinching Replacement
        if (poleMask > 0.001) {
          vec3 poleCol = diffuseColor.rgb;
          if (uPlanetType < 0.5) {
            if (triNorm.y < 0.0) {
              poleCol = mix(vec3(0.72, 0.80, 0.88), vec3(0.90, 0.94, 0.98), fMid);
            } else {
              vec3 meadow = vec3(0.11, 0.34, 0.13);
              vec3 highland = vec3(0.24, 0.45, 0.18);
              vec3 warmSoil = vec3(0.32, 0.30, 0.18);
              poleCol = mix(meadow, highland, smoothstep(0.28, 0.76, fMacro * 0.6 + fMid * 0.4));
              poleCol = mix(poleCol, warmSoil, smoothstep(0.68, 0.88, fMid) * 0.36);
            }
          } else if (uPlanetType < 1.5) {
            float regolith = clamp(fMacro * 0.55 + fMid * 0.45, 0.0, 1.0);
            poleCol = mix(vec3(0.14, 0.16, 0.20), vec3(0.45, 0.49, 0.55), smoothstep(0.22, 0.78, regolith));
          } else if (uPlanetType < 2.5) {
            poleCol = mix(vec3(0.24, 0.06, 0.025), vec3(0.64, 0.22, 0.09), clamp(fMacro * 0.65 + fMid * 0.35, 0.0, 1.0));
          } else if (uPlanetType < 3.5) {
            poleCol = mix(vec3(0.16, 0.09, 0.045), vec3(0.38, 0.21, 0.08), fMacro);
          } else if (uPlanetType < 4.5) {
            poleCol = mix(vec3(0.08, 0.075, 0.07), vec3(0.26, 0.24, 0.22), smoothstep(0.25, 0.78, fMacro * 0.6 + fMid * 0.4));
          } else {
            poleCol = mix(vec3(0.24, 0.10, 0.035), vec3(0.50, 0.21, 0.06), fMacro * 0.65 + fMid * 0.35);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, poleCol, poleMask);
        }

        // 2. Multi-Scale Distance-Driven Progressive Approach Detail (works from ANY angle!)
        float detailWeight = max(lodMid, poleMask);
        if (detailWeight > 0.002) {
          if (uPlanetType < 0.5) {
            // Earth: landmass hills, forest canopy & soil grain (preserve smooth ocean water!)
            float isLand = smoothstep(0.14, 0.22, diffuseColor.g - diffuseColor.b * 0.65 + poleMask * 0.3);
            vec3 foliageVar = mix(vec3(0.76, 0.86, 0.76), vec3(1.16, 1.14, 1.02), fMid);
            diffuseColor.rgb *= mix(vec3(1.0), foliageVar, isLand * lodMid * 0.55);
            triReliefHeight = (fMid * 0.55 + fBoulder * 0.35 + triGrain * 0.22) * isLand;
            triReliefStrength = isLand * (lodMid * 0.25 + lodClose * 0.75 + lodMicro * 0.45);
          } else if (uPlanetType < 1.5) {
            // The Moon: unmistakable high-contrast craters, dark mare bowls, bright sunlit rims & regolith!
            vec2 cMed = craterField3(vObjPos * 0.015);
            vec2 cSub = craterField3(vObjPos * 0.042);
            vec2 cSmall = lodClose > 0.01 ? craterField3(vObjPos * 0.115) : vec2(0.0);

            vec3 darkFloor = vec3(0.052, 0.064, 0.090); // #3E4654 shadowed crater bowl
            vec3 brightRim = vec3(0.64, 0.70, 0.79);    // #D4DCE8 sunlit crater rim & ejecta

            float bowlMask = clamp(cMed.x * 0.72 + cSub.x * 0.55, 0.0, 1.0) * detailWeight;
            float rimMask = clamp(cMed.y * 0.85 + cSub.y * 0.62, 0.0, 1.0) * detailWeight;

            // High-contrast mare/highland rock patch variation
            diffuseColor.rgb *= mix(0.84, 1.18, fMid) * mix(1.0, 0.82 + 0.36 * fBoulder, lodClose);
            // Apply shadowed crater bowls & bright sunlit rims
            diffuseColor.rgb = mix(diffuseColor.rgb, darkFloor, bowlMask * 0.74);
            diffuseColor.rgb = mix(diffuseColor.rgb, brightRim, rimMask * 0.68);
            // Close descent dense micro-craters & boulder shadows
            diffuseColor.rgb *= (1.0 - cSmall.x * 0.44 * lodClose);
            diffuseColor.rgb += brightRim * (cSmall.y * 0.34 * lodClose);

            triReliefHeight =
              (-cMed.x * 0.95 + cMed.y * 0.62) * detailWeight +
              (-cSub.x * 0.72 + cSub.y * 0.52) * detailWeight +
              (-cSmall.x * 0.58 + cSmall.y * 0.45 + (fBoulder - 0.5) * 0.45) * lodClose +
              (triGrain - 0.5) * 0.25 * lodMicro;
            triReliefStrength = lodMid * 0.55 + lodClose * 1.15 + lodMicro * 0.55;
          } else if (uPlanetType < 2.5) {
            // Mars: canyon strata, rusty craters & wind-carved sand ripples
            vec2 cMars = craterField3(vObjPos * 0.024);
            vec2 cSmall = lodClose > 0.01 ? craterField3(vObjPos * 0.095) : vec2(0.0);
            float ripple = 0.5 + 0.5 * sin(vObjPos.x * 0.35 + vObjPos.z * 0.24 + fMid * 4.5);
            float strata = 0.5 + 0.5 * sin(fMacro * 18.0 + fMid * 5.0);
            diffuseColor.rgb *= mix(0.82, 1.22, mix(strata, ripple, lodClose)) * (1.0 - cMars.x * 0.38 * detailWeight - cSmall.x * 0.32 * lodClose);
            diffuseColor.rgb += vec3(0.22, 0.09, 0.04) * (cMars.y * 0.58 * detailWeight + cSmall.y * 0.32 * lodClose);
            triReliefHeight = (-cMars.x * 0.7 + cMars.y * 0.45 + strata * 0.35) * detailWeight + (-cSmall.x * 0.5 + ripple * 0.35) * lodClose + triGrain * 0.2 * lodMicro;
            triReliefStrength = lodMid * 0.48 + lodClose * 1.05 + lodMicro * 0.5;
          } else if (uPlanetType < 3.5) {
            // Venus: cracked dark basalt slabs & bright golden-amber volcanic sulfur fissures
            float crack = abs(fMid - 0.5) * 2.0;
            float vein = (1.0 - smoothstep(0.0, 0.14, crack)) * detailWeight;
            float fineCrack = (1.0 - smoothstep(0.0, 0.12, abs(fBoulder - 0.5) * 2.0)) * lodClose;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.08, 0.04), (1.0 - vein) * lodMid * 0.25);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.38, 0.08), clamp(vein * 0.72 + fineCrack * 0.5, 0.0, 1.0));
            triReliefHeight = (fMid * 0.5 - vein * 0.75) * detailWeight + (fBoulder * 0.45 - fineCrack * 0.5) * lodClose + triGrain * 0.2 * lodMicro;
            triReliefStrength = lodMid * 0.45 + lodClose * 0.95 + lodMicro * 0.45;
          } else if (uPlanetType < 4.5) {
            // Mercury: high-contrast dark metallic craters & bright titanium impact rims
            vec2 cMerc = craterField3(vObjPos * 0.022);
            vec2 cSmall = lodClose > 0.01 ? craterField3(vObjPos * 0.098) : vec2(0.0);
            diffuseColor.rgb *= (1.0 - cMerc.x * 0.48 * detailWeight - cSmall.x * 0.36 * lodClose);
            diffuseColor.rgb += vec3(0.32, 0.30, 0.28) * (cMerc.y * 0.65 * detailWeight + cSmall.y * 0.38 * lodClose);
            triReliefHeight = (-cMerc.x * 0.9 + cMerc.y * 0.58) * detailWeight + (-cSmall.x * 0.55 + fBoulder * 0.4) * lodClose + triGrain * 0.22 * lodMicro;
            triReliefStrength = lodMid * 0.55 + lodClose * 1.15 + lodMicro * 0.5;
          } else {
            // Titan: icy amber ridges, dark hydrocarbon flats & cryo-gravel
            float ridge = abs(fMid - 0.5) * 2.0;
            vec3 darkShore = vec3(0.08, 0.11, 0.12);
            diffuseColor.rgb = mix(diffuseColor.rgb, darkShore, smoothstep(0.68, 0.90, fMid) * detailWeight * 0.35);
            diffuseColor.rgb *= mix(0.86, 1.18, ridge * lodMid + fBoulder * lodClose * 0.5);
            triReliefHeight = (ridge * 0.55) * detailWeight + (fBoulder * 0.45) * lodClose + triGrain * 0.22 * lodMicro;
            triReliefStrength = lodMid * 0.42 + lodClose * 0.9 + lodMicro * 0.45;
          }
        }

        // 3. Ground-Level Boots-Scale Micro-Grain & Pebble Stipple
        float grainStrength = 0.08 + lodClose * 0.16 + lodMicro * 0.24;
        diffuseColor.rgb *= (1.0 - grainStrength * 0.5 + grainStrength * triGrain);`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (triGrain - 0.5) * (0.14 + lodMicro * 0.18), 0.08, 0.98);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (triReliefStrength > 0.005) {
          vec3 dPosX = dFdx(vViewPosition);
          vec3 dPosY = dFdy(vViewPosition);
          float dHx = dFdx(triReliefHeight);
          float dHy = dFdy(triReliefHeight);
          vec3 r1 = cross(dPosY, normal);
          vec3 r2 = cross(normal, dPosX);
          float det = dot(dPosX, r1);
          if (abs(det) > 1e-6) {
            vec3 surfGrad = sign(det) * (dHx * r1 + dHy * r2);
            normal = normalize(abs(det) * normal - surfGrad * triReliefStrength);
          }
        }`
      );
  };
}

function createFresnelAtmosphereMaterial(
  colorHex: string,
  power: number,
  intensity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uPower: { value: power },
      uIntensity: { value: intensity },
      uFade: { value: 1.0 },
      uSunPos: { value: new THREE.Vector3(SUN_CONFIG.position.x, SUN_CONFIG.position.y, SUN_CONFIG.position.z) },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mvPos = viewMatrix * worldPos;
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uIntensity;
      uniform float uFade;
      uniform vec3 uSunPos;
      void main() {
        float ndv = clamp(dot(-normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, uPower);
        vec3 sunDir = normalize(uSunPos - vWorldPos);
        float dayWrap = smoothstep(-0.35, 0.55, dot(normalize(vWorldNormal), sunDir));
        float lightFactor = mix(0.26, 1.15, dayWrap);
        float alpha = clamp(rim * uIntensity * lightFactor * uFade, 0.0, 0.92);
        gl_FragColor = vec4(uColor * (1.1 + rim * 0.45), alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

// Helper: compute position & upright orientation flush on a sphere of `radius` around the +Y pole
function computeSpherePlacement(
  radius: number,
  x: number,
  z: number,
  altitudeOffset: number,
  yaw: number,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion
): void {
  const arc = Math.hypot(x, z);
  const theta = arc / Math.max(radius, 1);
  const phi = Math.atan2(z, x);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  const nx = sinT * Math.cos(phi);
  const ny = cosT;
  const nz = sinT * Math.sin(phi);

  const r = radius + altitudeOffset;
  outPos.set(nx * r, ny * r, nz * r);

  const normal = new THREE.Vector3(nx, ny, nz).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  if (normal.y < -0.9999) {
    outQuat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  } else {
    outQuat.setFromUnitVectors(up, normal);
  }
  if (yaw !== 0) {
    const qYaw = new THREE.Quaternion().setFromAxisAngle(up, yaw);
    outQuat.multiply(qYaw);
  }
}

/**
 * Compact, realistic Retro-NASA Earth Spaceport seated on solid land around the +Y pole:
 * - Compact circular launchpad (r ~ 10 u) & gantry tower (h ~ 14 u) proportional to the 8.4 u rocket
 * - Mission Control geodesic dome, sweeping radar dish, and twin cryo propellant spheres offset at 18–28 u
 */
function createEarthSpaceportMesh(
  earthRadius: number
): { group: THREE.Group; beaconMat: THREE.MeshBasicMaterial; radarDish: THREE.Object3D } {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#3B4659', roughness: 0.78, metalness: 0.18 });
  const padDarkMat = new THREE.MeshStandardMaterial({ color: '#1A2234', roughness: 0.65, metalness: 0.35 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.38, metalness: 0.14 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: COLOR_CERAMIC, roughness: 0.42, metalness: 0.12 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: '#8A98B0', roughness: 0.35, metalness: 0.78 });
  const cyanMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
  const windowGlowMat = new THREE.MeshBasicMaterial({ color: '#FFE08A' });

  // 1. Main Launchpad seated cleanly at (0, earthRadius, 0)
  const padGroup = new THREE.Group();
  padGroup.position.set(0, earthRadius, 0);
  group.add(padGroup);

  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 11.0, 1.4, 24), concreteMat);
  basePad.position.y = -0.60;
  padGroup.add(basePad);

  const innerPad = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.7, 0.22, 24), padDarkMat);
  innerPad.position.y = 0.05;
  padGroup.add(innerPad);

  const safetyRing = new THREE.Mesh(new THREE.TorusGeometry(7.8, 0.24, 10, 32), orangeMat);
  safetyRing.rotation.x = Math.PI / 2;
  safetyRing.position.y = 0.12;
  padGroup.add(safetyRing);

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 1.05, 10), ceramicMat);
    bollard.position.set(Math.cos(ang) * 9.0, 0.56, Math.sin(ang) * 9.0);
    padGroup.add(bollard);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8), cyanMat);
    lamp.position.set(Math.cos(ang) * 9.0, 1.16, Math.sin(ang) * 9.0);
    padGroup.add(lamp);
  }

  // Compact Retro-NASA Gantry Tower (height ~ 14 u) offset cleanly at x = -7.5
  const gantry = new THREE.Group();
  gantry.position.set(-7.5, 0, 0);
  padGroup.add(gantry);

  const colGeo = new THREE.CylinderGeometry(0.13, 0.15, 12.6, 8);
  for (const cx of [-0.82, 0.82]) {
    for (const cz of [-0.82, 0.82]) {
      const col = new THREE.Mesh(colGeo, orangeMat);
      col.position.set(cx, 6.3, cz);
      gantry.add(col);
    }
  }

  const platGeo = new THREE.BoxGeometry(1.98, 0.20, 1.98);
  for (const py of [3.0, 6.2, 9.4, 12.5]) {
    const plat = new THREE.Mesh(platGeo, titaniumMat);
    plat.position.y = py;
    gantry.add(plat);
  }

  const arm = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.30, 0.38), ceramicMat);
  arm.position.set(2.65, 8.9, 0);
  gantry.add(arm);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.10, 1.5, 8), ceramicMat);
  mast.position.y = 13.3;
  gantry.add(mast);

  const beaconMat = new THREE.MeshBasicMaterial({ color: COLOR_ORANGE });
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), beaconMat);
  beaconOrb.position.y = 14.1;
  gantry.add(beaconOrb);

  // Helper to mount nearby Spaceport facilities flush onto Earth's curved terrain
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  // 2. Mission Control Geodesic Dome offset cleanly at (+21, -7)
  const controlDome = new THREE.Group();
  computeSpherePlacement(earthRadius, 21, -7, -0.35, -0.3, pos, quat);
  controlDome.position.copy(pos);
  controlDome.quaternion.copy(quat);
  group.add(controlDome);

  const domePlinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.0, 1.4, 20), concreteMat);
  domePlinth.position.y = 0.5;
  controlDome.add(domePlinth);

  const domeShell = new THREE.Mesh(
    new THREE.SphereGeometry(4.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    ceramicMat
  );
  domeShell.position.y = 1.05;
  controlDome.add(domeShell);

  const domeBand = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.16, 8, 24), orangeMat);
  domeBand.rotation.x = Math.PI / 2;
  domeBand.position.y = 2.15;
  controlDome.add(domeBand);

  const obsWin = new THREE.Mesh(
    new THREE.CylinderGeometry(3.98, 4.08, 0.65, 20, 1, true, -0.8, 1.6),
    windowGlowMat
  );
  obsWin.position.y = 1.68;
  obsWin.rotation.y = Math.PI;
  controlDome.add(obsWin);

  // 3. Deep-Space Tracking Radar Dish at (+24, +11)
  const radarTower = new THREE.Group();
  computeSpherePlacement(earthRadius, 24, 11, -0.35, 0, pos, quat);
  radarTower.position.copy(pos);
  radarTower.quaternion.copy(quat);
  group.add(radarTower);

  const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 3.2, 12), concreteMat);
  radarBase.position.y = 1.5;
  radarTower.add(radarBase);

  const radarDish = new THREE.Group();
  radarDish.position.y = 3.4;
  radarTower.add(radarDish);

  const dishBowl = new THREE.Mesh(
    new THREE.SphereGeometry(2.35, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.38),
    ceramicMat
  );
  dishBowl.rotation.x = Math.PI * 0.66;
  dishBowl.position.set(0, 0.85, 0.45);
  radarDish.add(dishBowl);

  const dishFeed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.6, 8), orangeMat);
  dishFeed.rotation.x = Math.PI * 0.25;
  dishFeed.position.set(0, 1.35, 1.15);
  radarDish.add(dishFeed);

  // 4. Twin Cryogenic Propellant Sphere Tanks at (-19, +11) & (-24.5, +8)
  for (const [tx, tz] of [
    [-19, 11],
    [-24.5, 8],
  ]) {
    const tankGrp = new THREE.Group();
    computeSpherePlacement(earthRadius, tx, tz, -0.3, 0, pos, quat);
    tankGrp.position.copy(pos);
    tankGrp.quaternion.copy(quat);
    group.add(tankGrp);

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(2.25, 18, 14), ceramicMat);
    sphere.position.y = 2.85;
    tankGrp.add(sphere);

    const eqStripe = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.12, 8, 22), orangeMat);
    eqStripe.rotation.x = Math.PI / 2;
    eqStripe.position.y = 2.85;
    tankGrp.add(eqStripe);

    for (let l = 0; l < 4; l++) {
      const a = (l * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.3, 8), titaniumMat);
      leg.position.set(Math.cos(a) * 1.45, 1.15, Math.sin(a) * 1.45);
      tankGrp.add(leg);
    }
  }

  return { group, beaconMat, radarDish };
}

/**
 * Generates stylized 3D surface landscape props (hills, conifers, crater rims, mesas,
 * basalt spires, sulfur vents, hydrocarbon pools) projected flush onto each planet's
 * +Y launch/landing hemisphere between 22 u and 155 u from the pad.
 */
function createPlanetSurfaceProps(cfg: PlanetConfig): THREE.Group {
  const group = new THREE.Group();
  const radius = cfg.radius;
  const maxSpread = Math.min(260, radius * 0.44);
  const seedMap: Record<PlanetId, number> = {
    earth: 1101,
    moon: 2202,
    mars: 3303,
    venus: 4404,
    mercury: 5505,
    titan: 6606,
  };
  const rand = mulberry32(seedMap[cfg.id]);

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const col = new THREE.Color();

  const pickRingCoords = (minR: number, maxR: number, avoidSpaceport = false): [number, number] => {
    const safeMin = Math.max(12, minR);
    const safeMax = Math.max(safeMin + 6, maxR);
    for (let attempt = 0; attempt < 20; attempt++) {
      const ang = rand() * Math.PI * 2;
      const dist = safeMin + Math.sqrt(rand()) * (safeMax - safeMin);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      // Always keep a clean 11.5 u landing/launch pad clearing around (0, 0)
      if (dist < 11.5) continue;
      // Keep clear of Earth's auxiliary buildings (dome at 21,-7; dish at 24,11; tanks at -22,9.5)
      if (avoidSpaceport) {
        if (Math.hypot(x - 21, z + 7) < 11.5) continue;
        if (Math.hypot(x - 24, z - 11) < 9.5) continue;
        if (Math.hypot(x + 22, z - 9.5) < 10.5) continue;
      }
      return [x, z];
    }
    return [safeMin, 0];
  };

  if (cfg.id === 'earth') {
    // 1. Rolling stylized low-poly green hills & distant coastal ridges (36 mounds)
    const hillCount = 36;
    const hillGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const hillMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.84,
      metalness: 0.02,
      flatShading: true,
    });
    const hillInst = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
    const hillPalette = ['#4E9E60', '#3F8E58', '#5EAD68', '#6B9C58', '#448354'];

    for (let i = 0; i < hillCount; i++) {
      const [x, z] = pickRingCoords(36, maxSpread, true);
      const distRatio = Math.hypot(x, z) / Math.max(maxSpread, 1);
      const w = 12 + rand() * 22 + distRatio * 12;
      const h = 3.5 + rand() * 7.5 + distRatio * 6.0;
      computeSpherePlacement(radius, x, z, -h * 0.35, rand() * Math.PI * 2, pos, quat);
      scale.set(w, h, w * (0.72 + rand() * 0.5));
      mat4.compose(pos, quat, scale);
      hillInst.setMatrixAt(i, mat4);
      col.set(hillPalette[Math.floor(rand() * hillPalette.length)]);
      hillInst.setColorAt(i, col);
    }
    hillInst.instanceMatrix.needsUpdate = true;
    if (hillInst.instanceColor) hillInst.instanceColor.needsUpdate = true;
    group.add(hillInst);

    // 2. Stylized Pixar pine/conifer trees (80 trees: trunks + 2-tier low-poly canopies)
    const treeCount = 80;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.5, 6);
    trunkGeo.translate(0, 0.75, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6E4A32', roughness: 0.9, flatShading: true });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);

    const crownLowerGeo = new THREE.ConeGeometry(1.15, 2.5, 7);
    crownLowerGeo.translate(0, 2.35, 0);
    const crownUpperGeo = new THREE.ConeGeometry(0.78, 2.0, 7);
    crownUpperGeo.translate(0, 3.65, 0);
    const crownMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.78,
      metalness: 0.02,
      flatShading: true,
    });
    const crownLowInst = new THREE.InstancedMesh(crownLowerGeo, crownMat, treeCount);
    const crownTopInst = new THREE.InstancedMesh(crownUpperGeo, crownMat, treeCount);
    const treeColors = ['#2C7847', '#358951', '#23663D', '#3E9656'];

    for (let i = 0; i < treeCount; i++) {
      const [x, z] = pickRingCoords(24, Math.min(220, maxSpread * 0.88), true);
      const s = 0.85 + rand() * 1.05;
      computeSpherePlacement(radius, x, z, -0.25, rand() * Math.PI * 2, pos, quat);
      scale.set(s, s * (0.9 + rand() * 0.35), s);
      mat4.compose(pos, quat, scale);
      trunkInst.setMatrixAt(i, mat4);
      crownLowInst.setMatrixAt(i, mat4);
      crownTopInst.setMatrixAt(i, mat4);
      col.set(treeColors[Math.floor(rand() * treeColors.length)]);
      crownLowInst.setColorAt(i, col);
      col.offsetHSL(0.01, 0.04, 0.06);
      crownTopInst.setColorAt(i, col);
    }
    trunkInst.instanceMatrix.needsUpdate = true;
    crownLowInst.instanceMatrix.needsUpdate = true;
    crownTopInst.instanceMatrix.needsUpdate = true;
    if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
    if (crownTopInst.instanceColor) crownTopInst.instanceColor.needsUpdate = true;
    group.add(trunkInst, crownLowInst, crownTopInst);

    // 3. Coastal rocky outcrops, boulders & pebbles (70 rocks)
    const rockCount = 70;
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#828C96',
      roughness: 0.86,
      metalness: 0.08,
      flatShading: true,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const isPebble = i >= 32;
      const [x, z] = pickRingCoords(isPebble ? 14 : 24, isPebble ? 130 : Math.min(210, maxSpread), true);
      const s = isPebble ? 0.25 + rand() * 0.55 : 1.0 + rand() * 2.8;
      computeSpherePlacement(radius, x, z, -s * 0.25, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.2, s * 0.68, s);
      mat4.compose(pos, quat, scale);
      rockInst.setMatrixAt(i, mat4);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    group.add(rockInst);
    return group;
  }

  if (cfg.id === 'moon') {
    // 1. 36 high-contrast 3D multi-scale raised lunar crater rims + dark shadowed crater bowls (3 u to 26 u wide)
    const rimCount = 36;
    const rimGeo = new THREE.TorusGeometry(1.0, 0.22, 7, 18);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });
    const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, rimCount);

    const bowlGeo = new THREE.CylinderGeometry(0.88, 0.92, 0.32, 16);
    const bowlMat = new THREE.MeshStandardMaterial({
      color: '#3E4656',
      roughness: 0.96,
      metalness: 0.03,
      flatShading: true,
    });
    const bowlInst = new THREE.InstancedMesh(bowlGeo, bowlMat, rimCount);

    for (let i = 0; i < rimCount; i++) {
      const isNear = i < 12;
      const [x, z] = pickRingCoords(isNear ? 18 : 42, isNear ? 110 : maxSpread);
      const r = isNear ? 3.0 + rand() * 6.5 : 7.5 + rand() * 18.5;
      const squashZ = 0.88 + rand() * 0.24;
      const yaw = rand() * Math.PI * 2;
      computeSpherePlacement(radius, x, z, -r * 0.02, yaw, pos, quat);
      scale.set(r, Math.min(2.8, 0.42 + r * 0.15), r * squashZ);
      mat4.compose(pos, quat, scale);
      rimInst.setMatrixAt(i, mat4);
      // Bright sunlit regolith rim (#C4CCD8 range)
      const g = 0.72 + rand() * 0.14;
      col.setRGB(g * 0.96, g, g * 1.05);
      rimInst.setColorAt(i, col);

      // Contrasting dark crater floor disc seated slightly proud inside rim
      computeSpherePlacement(radius, x, z, 0.04, yaw, pos, quat);
      scale.set(r * 0.92, 1.0, r * squashZ * 0.92);
      mat4.compose(pos, quat, scale);
      bowlInst.setMatrixAt(i, mat4);
    }
    rimInst.instanceMatrix.needsUpdate = true;
    if (rimInst.instanceColor) rimInst.instanceColor.needsUpdate = true;
    bowlInst.instanceMatrix.needsUpdate = true;
    group.add(rimInst, bowlInst);

    // 2. 90 crisp high-contrast angular lunar rocks & regolith boulders
    const boulderCount = 90;
    const boulderGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.86,
      metalness: 0.08,
      flatShading: true,
    });
    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
    for (let i = 0; i < boulderCount; i++) {
      const [x, z] = pickRingCoords(13, maxSpread * 0.94);
      const s = 0.55 + Math.pow(rand(), 1.6) * 3.8;
      computeSpherePlacement(radius, x, z, -s * 0.24, rand() * Math.PI * 2, pos, quat);
      scale.set(s * (0.9 + rand() * 0.5), s * (0.5 + rand() * 0.45), s * (0.85 + rand() * 0.35));
      mat4.compose(pos, quat, scale);
      boulderInst.setMatrixAt(i, mat4);
      const g = 0.58 + rand() * 0.28;
      col.setRGB(g * 0.96, g, g * 1.06);
      boulderInst.setColorAt(i, col);
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
    group.add(boulderInst);

    // 3. 140 small surface pebbles & cobbles right in the astronaut's EVA walking zone (12–110 u)
    const pebbleCount = 140;
    const pebbleGeo = new THREE.IcosahedronGeometry(1.0, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.92,
      metalness: 0.06,
      flatShading: true,
    });
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    for (let i = 0; i < pebbleCount; i++) {
      const [x, z] = pickRingCoords(12, Math.min(110, maxSpread * 0.7));
      const s = 0.14 + Math.pow(rand(), 1.4) * 0.48;
      computeSpherePlacement(radius, x, z, -s * 0.28, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.25, s * 0.55, s);
      mat4.compose(pos, quat, scale);
      pebbleInst.setMatrixAt(i, mat4);
      const g = 0.42 + rand() * 0.32;
      col.setRGB(g * 0.96, g, g * 1.05);
      pebbleInst.setColorAt(i, col);
    }
    pebbleInst.instanceMatrix.needsUpdate = true;
    if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
    group.add(pebbleInst);
    return group;
  }

  if (cfg.id === 'mars') {
    // 1. 28 layered terracotta flat-topped mesas & canyon buttes
    const mesaCount = 28;
    const mesaGeo = new THREE.CylinderGeometry(0.68, 1.08, 1.0, 7);
    mesaGeo.translate(0, 0.42, 0);
    const mesaMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.86,
      metalness: 0.05,
      flatShading: true,
    });
    const mesaInst = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
    const mesaPalette = ['#BC5232', '#A64227', '#CA623D', '#933B22'];

    for (let i = 0; i < mesaCount; i++) {
      const [x, z] = pickRingCoords(34, maxSpread);
      const w = 6.5 + rand() * 16.0;
      const h = 4.5 + rand() * 14.5;
      computeSpherePlacement(radius, x, z, -1.2, rand() * Math.PI * 2, pos, quat);
      scale.set(w, h, w * (0.68 + rand() * 0.55));
      mat4.compose(pos, quat, scale);
      mesaInst.setMatrixAt(i, mat4);
      col.set(mesaPalette[Math.floor(rand() * mesaPalette.length)]);
      mesaInst.setColorAt(i, col);
    }
    mesaInst.instanceMatrix.needsUpdate = true;
    if (mesaInst.instanceColor) mesaInst.instanceColor.needsUpdate = true;
    group.add(mesaInst);

    // 2. 90 rusty boulders
    const rockCount = 90;
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#B54B2E',
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const [x, z] = pickRingCoords(14, maxSpread * 0.92);
      const s = 0.6 + Math.pow(rand(), 1.5) * 3.4;
      computeSpherePlacement(radius, x, z, -s * 0.25, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.25, s * 0.65, s);
      mat4.compose(pos, quat, scale);
      rockInst.setMatrixAt(i, mat4);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    group.add(rockInst);

    // 3. 120 terracotta scree pebbles in walking zone (12–120 u)
    const pebbleCount = 120;
    const pebbleGeo = new THREE.IcosahedronGeometry(1.0, 0);
    const pebbleMat = new THREE.MeshStandardMaterial({
      color: '#C7613E',
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    });
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, pebbleCount);
    for (let i = 0; i < pebbleCount; i++) {
      const [x, z] = pickRingCoords(12, Math.min(120, maxSpread * 0.72));
      const s = 0.15 + Math.pow(rand(), 1.4) * 0.45;
      computeSpherePlacement(radius, x, z, -s * 0.26, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.3, s * 0.55, s);
      mat4.compose(pos, quat, scale);
      pebbleInst.setMatrixAt(i, mat4);
    }
    pebbleInst.instanceMatrix.needsUpdate = true;
    group.add(pebbleInst);
    return group;
  }

  if (cfg.id === 'venus') {
    // 1. 30 dark volcanic basalt spires
    const spireCount = 30;
    const spireGeo = new THREE.ConeGeometry(1.0, 2.4, 6);
    spireGeo.translate(0, 1.0, 0);
    const spireMat = new THREE.MeshStandardMaterial({
      color: '#3B2F2A',
      roughness: 0.78,
      metalness: 0.22,
      flatShading: true,
    });
    const spireInst = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    for (let i = 0; i < spireCount; i++) {
      const [x, z] = pickRingCoords(28, maxSpread);
      const w = 2.6 + rand() * 5.8;
      const h = 4.2 + rand() * 11.0;
      computeSpherePlacement(radius, x, z, -1.0, rand() * Math.PI * 2, pos, quat);
      scale.set(w, h, w * (0.75 + rand() * 0.45));
      mat4.compose(pos, quat, scale);
      spireInst.setMatrixAt(i, mat4);
    }
    spireInst.instanceMatrix.needsUpdate = true;
    group.add(spireInst);

    // 2. 24 glowing amber sulfur vents
    const ventCount = 24;
    const ventConeGeo = new THREE.CylinderGeometry(0.55, 1.45, 1.2, 8);
    ventConeGeo.translate(0, 0.5, 0);
    const ventBaseMat = new THREE.MeshStandardMaterial({
      color: '#573B23',
      roughness: 0.82,
      flatShading: true,
    });
    const ventBaseInst = new THREE.InstancedMesh(ventConeGeo, ventBaseMat, ventCount);

    const ventGlowGeo = new THREE.SphereGeometry(0.52, 8, 6);
    ventGlowGeo.translate(0, 1.05, 0);
    const ventGlowMat = new THREE.MeshBasicMaterial({ color: '#FF9D2E' });
    const ventGlowInst = new THREE.InstancedMesh(ventGlowGeo, ventGlowMat, ventCount);

    for (let i = 0; i < ventCount; i++) {
      const [x, z] = pickRingCoords(24, Math.min(220, maxSpread * 0.9));
      const s = 1.4 + rand() * 2.5;
      computeSpherePlacement(radius, x, z, -0.45, rand() * Math.PI * 2, pos, quat);
      scale.set(s, s * 0.85, s);
      mat4.compose(pos, quat, scale);
      ventBaseInst.setMatrixAt(i, mat4);
      ventGlowInst.setMatrixAt(i, mat4);
    }
    ventBaseInst.instanceMatrix.needsUpdate = true;
    ventGlowInst.instanceMatrix.needsUpdate = true;
    group.add(ventBaseInst, ventGlowInst);

    // 3. 90 jagged volcanic rocks
    const rockCount = 90;
    const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#4B3A2F',
      roughness: 0.82,
      metalness: 0.16,
      flatShading: true,
    });
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    for (let i = 0; i < rockCount; i++) {
      const [x, z] = pickRingCoords(13, Math.min(190, maxSpread * 0.88));
      const s = 0.3 + Math.pow(rand(), 1.5) * 2.5;
      computeSpherePlacement(radius, x, z, -s * 0.25, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.2, s * 0.65, s);
      mat4.compose(pos, quat, scale);
      rockInst.setMatrixAt(i, mat4);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    group.add(rockInst);
    return group;
  }

  if (cfg.id === 'mercury') {
    // 1. 30 sharp sun-scorched dark crater ridges
    const ridgeCount = 30;
    const ridgeGeo = new THREE.ConeGeometry(1.1, 1.8, 5);
    ridgeGeo.translate(0, 0.72, 0);
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: '#544E4A',
      roughness: 0.65,
      metalness: 0.42,
      flatShading: true,
    });
    const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
    for (let i = 0; i < ridgeCount; i++) {
      const [x, z] = pickRingCoords(28, maxSpread);
      const w = 4.2 + rand() * 10.0;
      const h = 3.2 + rand() * 8.5;
      computeSpherePlacement(radius, x, z, -0.8, rand() * Math.PI * 2, pos, quat);
      scale.set(w * 1.4, h, w * 0.62);
      mat4.compose(pos, quat, scale);
      ridgeInst.setMatrixAt(i, mat4);
    }
    ridgeInst.instanceMatrix.needsUpdate = true;
    group.add(ridgeInst);

    // 2. 110 dark metallic boulders & pebbles
    const boulderCount = 110;
    const boulderGeo = new THREE.OctahedronGeometry(1.0, 0);
    const boulderMat = new THREE.MeshStandardMaterial({
      color: '#8D8781',
      roughness: 0.45,
      metalness: 0.62,
      flatShading: true,
    });
    const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderCount);
    for (let i = 0; i < boulderCount; i++) {
      const isPebble = i >= 55;
      const [x, z] = pickRingCoords(12, isPebble ? 115 : Math.min(210, maxSpread * 0.9));
      const s = isPebble ? 0.16 + rand() * 0.48 : 0.65 + Math.pow(rand(), 1.5) * 3.2;
      computeSpherePlacement(radius, x, z, -s * 0.24, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.15, s * 0.72, s);
      mat4.compose(pos, quat, scale);
      boulderInst.setMatrixAt(i, mat4);
    }
    boulderInst.instanceMatrix.needsUpdate = true;
    group.add(boulderInst);
    return group;
  }

  // Titan: 28 dark amber cryo-rock ridges + 16 glossy hydrocarbon pools + 100 icy pebbles
  const ridgeCount = 28;
  const ridgeGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.82,
    metalness: 0.1,
    flatShading: true,
  });
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeCount);
  const titanPalette = ['#7D4A22', '#9C5C2A', '#623819', '#B36B30'];
  for (let i = 0; i < ridgeCount; i++) {
    const [x, z] = pickRingCoords(28, maxSpread);
    const w = 5.0 + rand() * 13.0;
    const h = 3.2 + rand() * 9.5;
    computeSpherePlacement(radius, x, z, -h * 0.3, rand() * Math.PI * 2, pos, quat);
    scale.set(w * 1.25, h, w * 0.72);
    mat4.compose(pos, quat, scale);
    ridgeInst.setMatrixAt(i, mat4);
    col.set(titanPalette[Math.floor(rand() * titanPalette.length)]);
    ridgeInst.setColorAt(i, col);
  }
  ridgeInst.instanceMatrix.needsUpdate = true;
  if (ridgeInst.instanceColor) ridgeInst.instanceColor.needsUpdate = true;
  group.add(ridgeInst);

  const poolCount = 16;
  const poolGeo = new THREE.CylinderGeometry(1.0, 1.05, 0.25, 18);
  const poolMat = new THREE.MeshStandardMaterial({
    color: '#193542',
    emissive: '#0B1E28',
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.75,
  });
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, poolCount);
  for (let i = 0; i < poolCount; i++) {
    const [x, z] = pickRingCoords(24, Math.min(230, maxSpread * 0.9));
    const r = 6.5 + rand() * 14.5;
    computeSpherePlacement(radius, x, z, 0.02, rand() * Math.PI * 2, pos, quat);
    scale.set(r, 1.0, r * (0.65 + rand() * 0.55));
    mat4.compose(pos, quat, scale);
    poolInst.setMatrixAt(i, mat4);
  }
  poolInst.instanceMatrix.needsUpdate = true;
  group.add(poolInst);

  const icePebbleCount = 100;
  const icePebbleGeo = new THREE.IcosahedronGeometry(1.0, 0);
  const icePebbleMat = new THREE.MeshStandardMaterial({
    color: '#A96734',
    roughness: 0.65,
    metalness: 0.18,
    flatShading: true,
  });
  const icePebbleInst = new THREE.InstancedMesh(icePebbleGeo, icePebbleMat, icePebbleCount);
  for (let i = 0; i < icePebbleCount; i++) {
    const [x, z] = pickRingCoords(12, Math.min(120, maxSpread * 0.72));
    const s = 0.15 + Math.pow(rand(), 1.4) * 0.5;
    computeSpherePlacement(radius, x, z, -s * 0.25, rand() * Math.PI * 2, pos, quat);
    scale.set(s * 1.2, s * 0.6, s);
    mat4.compose(pos, quat, scale);
    icePebbleInst.setMatrixAt(i, mat4);
  }
  icePebbleInst.instanceMatrix.needsUpdate = true;
  group.add(icePebbleInst);
  return group;
}

interface CloudDeck3D {
  group: THREE.Group;
  lowerMat: THREE.MeshStandardMaterial;
  upperMat: THREE.MeshStandardMaterial;
  baseLowerOpacity: number;
  baseUpperOpacity: number;
  driftSpeed: number;
}

/**
 * Builds two altitude bands of fluffy 3D volumetric-look cloud clusters hovering high
 * above the +Y launch/landing hemisphere of atmospheric planets so the player looks up
 * at real drifting clouds on the pad and physically punches through them on liftoff!
 */
function createAtmospheric3DCloudDecks(cfg: PlanetConfig): CloudDeck3D {
  const group = new THREE.Group();
  const radius = cfg.radius;
  const atmo = cfg.atmoHeight;
  const maxSpread = Math.min(260, radius * 0.72);

  const paletteMap: Record<
    PlanetId,
    { lowColor: string; lowEmissive: string; highColor: string; highEmissive: string; lowOp: number; highOp: number }
  > = {
    earth: {
      lowColor: '#FFFFFF',
      lowEmissive: '#789EC8',
      highColor: '#DCEEFF',
      highEmissive: '#7CA8D6',
      lowOp: 0.84,
      highOp: 0.56,
    },
    mars: {
      lowColor: '#E89A72',
      lowEmissive: '#8A482D',
      highColor: '#F0B28F',
      highEmissive: '#945538',
      lowOp: 0.55,
      highOp: 0.36,
    },
    venus: {
      lowColor: '#F2B857',
      lowEmissive: '#A86E22',
      highColor: '#F9D384',
      highEmissive: '#B8802E',
      lowOp: 0.86,
      highOp: 0.68,
    },
    titan: {
      lowColor: '#E08C3E',
      lowEmissive: '#854618',
      highColor: '#EDA962',
      highEmissive: '#945422',
      lowOp: 0.78,
      highOp: 0.58,
    },
    moon: { lowColor: '#FFF', lowEmissive: '#000', highColor: '#FFF', highEmissive: '#000', lowOp: 0, highOp: 0 },
    mercury: { lowColor: '#FFF', lowEmissive: '#000', highColor: '#FFF', highEmissive: '#000', lowOp: 0, highOp: 0 },
  };

  const pal = paletteMap[cfg.id];
  const rand = mulberry32(cfg.id.charCodeAt(0) * 1337 + 77);
  const puffGeo = new THREE.IcosahedronGeometry(1.0, 1);

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const localOff = new THREE.Vector3();

  // Helper to populate a band of multi-puff cloud clusters into one InstancedMesh
  const buildBand = (
    clusterCount: number,
    puffsPerCluster: number,
    altMinFrac: number,
    altMaxFrac: number,
    baseRadiusMin: number,
    baseRadiusMax: number,
    flatness: number,
    colorHex: string,
    emissiveHex: string,
    opacity: number
  ): { mesh: THREE.InstancedMesh; mat: THREE.MeshStandardMaterial } => {
    const totalPuffs = clusterCount * puffsPerCluster;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity: 0.34,
      roughness: 0.94,
      metalness: 0.0,
      transparent: true,
      opacity,
      depthWrite: false,
      flatShading: true,
    });
    const inst = new THREE.InstancedMesh(puffGeo, mat, totalPuffs);
    let idx = 0;

    for (let c = 0; c < clusterCount; c++) {
      // Ensure several prominent cloud formations drift right overhead near launch corridor,
      // while the rest blanket the sky out to 260 u!
      const dist = c < 6 ? 12 + rand() * 72 : 35 + Math.sqrt(rand()) * (maxSpread - 35);
      const ang = (c / clusterCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const alt = atmo * (altMinFrac + rand() * (altMaxFrac - altMinFrac));
      const yaw = rand() * Math.PI * 2;
      const clusterSize = baseRadiusMin + rand() * (baseRadiusMax - baseRadiusMin);

      computeSpherePlacement(radius, cx, cz, alt, yaw, pos, quat);

      for (let p = 0; p < puffsPerCluster; p++) {
        const isCenter = p === 0;
        const pRad = isCenter ? clusterSize : clusterSize * (0.58 + rand() * 0.42);
        const pAng = (p / Math.max(1, puffsPerCluster - 1)) * Math.PI * 2 + rand() * 0.5;
        const spread = isCenter ? 0 : clusterSize * (0.62 + rand() * 0.55);

        localOff
          .set(Math.cos(pAng) * spread, (rand() - 0.45) * clusterSize * flatness * 0.45, Math.sin(pAng) * spread)
          .applyQuaternion(quat);

        const puffPos = pos.clone().add(localOff);
        scale.set(pRad * (1.0 + rand() * 0.38), pRad * flatness, pRad * (0.85 + rand() * 0.35));
        mat4.compose(puffPos, quat, scale);
        inst.setMatrixAt(idx++, mat4);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    return { mesh: inst, mat };
  };

  // Band 1: Lower puffy cumulus deck (0.26 .. 0.42 * atmoHeight)
  const lower = buildBand(28, 4, 0.26, 0.42, 7.5, 16.5, 0.46, pal.lowColor, pal.lowEmissive, pal.lowOp);
  group.add(lower.mesh);

  // Band 2: Upper wispy cirrus/stratus deck (0.50 .. 0.68 * atmoHeight)
  const upper = buildBand(22, 3, 0.50, 0.68, 12.0, 24.0, 0.22, pal.highColor, pal.highEmissive, pal.highOp);
  group.add(upper.mesh);

  const driftSpeed = cfg.id === 'venus' ? 0.024 : cfg.id === 'mars' ? 0.015 : cfg.id === 'titan' ? 0.011 : 0.0075;
  return {
    group,
    lowerMat: lower.mat,
    upperMat: upper.mat,
    baseLowerOpacity: pal.lowOp,
    baseUpperOpacity: pal.highOp,
    driftSpeed,
  };
}

interface CrystalVisual {
  group: THREE.Group;
  shardsGroup: THREE.Group;
  beaconRing: THREE.Mesh;
  shardMat: THREE.MeshStandardMaterial;
  vaporPuffs?: THREE.Mesh[];
}

/**
 * Builds distinct, realistic planet-specific 3D geological mineral specimens for all 5 resources:
 * - `he3`: Craggy grey basalt rock embedded with glassy icy-cyan impact nodules
 * - `feIce`: Stratified reddish-ochre sandstone shelves with metallic hematite veins & frosted ice seams
 * - `sul`: Jagged volcanic dark-basalt fumarole chimney encrusted in yellow orthorhombic sulfur + amber vapor
 * - `ti`: Scorched charcoal meteorite chunks split open revealing gleaming silver-titanium & golden-alloy facets
 * - `ch4`: Dark frozen permafrost boulder bed sprouting translucent faceted hexagonal teal-emerald methane spires
 */
function createCrystalClusterVisual(node: CrystalNode): CrystalVisual {
  const meta = RESOURCE_META[node.resource];
  const color = new THREE.Color(meta.color);

  const group = new THREE.Group();
  group.position.set(node.position.x, node.position.y, node.position.z);

  const up = new THREE.Vector3(0, 1, 0);
  const norm = new THREE.Vector3(node.normal.x, node.normal.y, node.normal.z).normalize();
  if (norm.y < -0.9999) {
    group.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  } else {
    group.quaternion.setFromUnitVectors(up, norm);
  }

  const shardsGroup = new THREE.Group();
  group.add(shardsGroup);

  let shardMat: THREE.MeshStandardMaterial;
  let vaporPuffs: THREE.Mesh[] | undefined;

  if (node.resource === 'he3') {
    // Moon — Helium-3 Regolith Glass: craggy grey basalt cluster + glossy icy-cyan impact nodules
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#5B6472',
      roughness: 0.9,
      metalness: 0.08,
      flatShading: true,
    });
    for (const [rx, ry, rz, rsx, rsy, rsz] of [
      [0, 0.35, 0, 1.15, 0.58, 1.05],
      [0.58, 0.24, 0.34, 0.62, 0.42, 0.58],
      [-0.54, 0.28, -0.28, 0.68, 0.48, 0.62],
    ]) {
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), basaltMat);
      rock.scale.set(rsx, rsy, rsz);
      rock.position.set(rx, ry, rz);
      rock.rotation.set(rx * 1.1, rz * 1.3, ry * 0.7);
      group.add(rock);
    }

    shardMat = new THREE.MeshStandardMaterial({
      color: '#88F4FF',
      emissive: '#2CE6FF',
      emissiveIntensity: 0.95,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });

    for (const [nx, ny, nz, nr] of [
      [0, 0.86, 0.08, 0.38],
      [0.44, 0.62, 0.22, 0.27],
      [-0.38, 0.68, 0.26, 0.29],
      [0.18, 0.58, -0.40, 0.25],
      [-0.22, 0.52, -0.34, 0.22],
      [0.12, 1.14, -0.06, 0.21],
    ]) {
      const nodule = new THREE.Mesh(new THREE.IcosahedronGeometry(nr, 1), shardMat);
      nodule.scale.set(1.0, 1.15, 0.92);
      nodule.position.set(nx, ny, nz);
      shardsGroup.add(nodule);
    }
  } else if (node.resource === 'feIce') {
    // Mars — Iron-Ice Cores: stratified reddish-ochre sandstone shelves + specular hematite & frosted ice seams
    const sandstoneMat = new THREE.MeshStandardMaterial({
      color: '#A94D30',
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });
    const hematiteMat = new THREE.MeshStandardMaterial({
      color: '#343A46',
      roughness: 0.26,
      metalness: 0.88,
      flatShading: true,
    });
    shardMat = new THREE.MeshStandardMaterial({
      color: '#E6F7FF',
      emissive: '#8ED8FF',
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });

    // Stratified stepped sandstone shelves
    for (const [sy, sx, sz, ry] of [
      [0.22, 1.35, 1.15, 0.2],
      [0.54, 1.05, 0.92, 0.7],
      [0.86, 0.78, 0.68, 1.2],
    ]) {
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(sx * 0.86, sx, 0.32, 7), sandstoneMat);
      slab.scale.set(1.0, 1.0, sz / sx);
      slab.position.y = sy;
      slab.rotation.y = ry;
      group.add(slab);
    }

    // Metallic specular hematite veins + frosted icy-white crystalline seams
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.3;
      const vein = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.42), hematiteMat);
      vein.position.set(Math.cos(ang) * 0.45, 0.65 + (i % 2) * 0.18, Math.sin(ang) * 0.45);
      vein.rotation.set(0.25, -ang, 0.2);
      shardsGroup.add(vein);

      const iceSeam = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), shardMat);
      iceSeam.scale.set(0.6, 1.85, 0.6);
      iceSeam.position.set(Math.cos(ang + 0.4) * 0.34, 0.98 + (i % 2) * 0.24, Math.sin(ang + 0.4) * 0.34);
      iceSeam.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.22;
      shardsGroup.add(iceSeam);
    }
  } else if (node.resource === 'sul') {
    // Venus — Sulfur Fumarole: dark basalt vent chimney + bright-yellow orthorhombic sulfur + amber vapor puffs
    const basaltMat = new THREE.MeshStandardMaterial({
      color: '#2C2420',
      roughness: 0.86,
      metalness: 0.18,
      flatShading: true,
    });
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.05, 1.15, 7), basaltMat);
    chimney.position.y = 0.52;
    group.add(chimney);

    shardMat = new THREE.MeshStandardMaterial({
      color: '#FFE047',
      emissive: '#FFAA18',
      emissiveIntensity: 0.95,
      roughness: 0.34,
      metalness: 0.12,
      flatShading: true,
    });

    // Bumpy orthorhombic yellow sulfur crystal clusters encrusting vent rim
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = i === 0 ? 0.12 : 0.48 + (i % 2) * 0.22;
      const h = i === 0 ? 1.18 : 0.62 + (i % 3) * 0.22;
      const cryst = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 + (i % 2) * 0.08, 0), shardMat);
      cryst.scale.set(0.85, 1.55, 0.72);
      cryst.position.set(Math.cos(a) * r, h, Math.sin(a) * r);
      cryst.rotation.set(0.25 * Math.sin(a), a, 0.28 * Math.cos(a));
      shardsGroup.add(cryst);
    }

    // Gentle rising amber vapor puffs above fumarole chimney
    const puffMat = new THREE.MeshBasicMaterial({
      color: '#FFC45C',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    vaporPuffs = [];
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), puffMat);
      puff.position.set(0, 1.3 + p * 0.55, 0);
      group.add(puff);
      vaporPuffs.push(puff);
    }
  } else if (node.resource === 'ti') {
    // Mercury — Titanium Meteorite: scorched charcoal meteorite chunks split open revealing gleaming silver & gold facets
    const scorchedMat = new THREE.MeshStandardMaterial({
      color: '#2B2826',
      roughness: 0.84,
      metalness: 0.45,
      flatShading: true,
    });
    const alloyGoldMat = new THREE.MeshStandardMaterial({
      color: '#F5BE4F',
      emissive: '#6E4608',
      emissiveIntensity: 0.38,
      roughness: 0.16,
      metalness: 0.94,
      flatShading: true,
    });
    shardMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      emissive: '#94A3B8',
      emissiveIntensity: 0.62,
      roughness: 0.14,
      metalness: 0.96,
      flatShading: true,
    });

    // Split outer scorched meteorite halves
    for (const side of [-1, 1]) {
      const half = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), scorchedMat);
      half.scale.set(0.95, 0.75, 0.85);
      half.position.set(side * 0.48, 0.46, side * 0.12);
      half.rotation.set(0.3, side * 0.5, side * -0.42);
      group.add(half);
    }

    // Gleaming exposed silver-titanium & golden-alloy geometric crystalline facets
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.56, 0), shardMat);
    core.scale.set(0.95, 1.45, 0.88);
    core.position.set(0, 0.92, 0);
    shardsGroup.add(core);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      const facet = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        i % 2 === 0 ? shardMat : alloyGoldMat
      );
      facet.scale.set(0.75, 1.35, 0.65);
      facet.position.set(Math.cos(a) * 0.38, 0.76 + (i % 2) * 0.18, Math.sin(a) * 0.38);
      facet.rotation.set(0.3, a, -0.35);
      shardsGroup.add(facet);
    }
  } else {
    // Titan — Methane Cryo-Crystals: dark frozen permafrost boulders sprouting faceted hexagonal teal-emerald spires
    const frostRockMat = new THREE.MeshStandardMaterial({
      color: '#262C36',
      roughness: 0.72,
      metalness: 0.22,
      flatShading: true,
    });
    for (const [bx, by, bz, bs] of [
      [0, 0.24, 0, 1.05],
      [0.52, 0.18, 0.3, 0.58],
      [-0.48, 0.2, -0.32, 0.62],
    ]) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78 * bs, 0), frostRockMat);
      rock.scale.set(1.2, 0.52, 1.15);
      rock.position.set(bx, by, bz);
      group.add(rock);
    }

    shardMat = new THREE.MeshStandardMaterial({
      color: '#38E59B',
      emissive: '#10B981',
      emissiveIntensity: 1.05,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });

    const spireSpecs: Array<[number, number, number, number, number, number]> = [
      [0, 1.18, 0, 0.24, 2.25, 0.04],
      [0.40, 0.82, 0.24, 0.18, 1.68, 0.30],
      [-0.36, 0.88, 0.26, 0.20, 1.78, -0.28],
      [0.18, 0.70, -0.40, 0.16, 1.48, 0.25],
      [-0.32, 0.64, -0.30, 0.15, 1.35, -0.34],
    ];
    for (let i = 0; i < spireSpecs.length; i++) {
      const [sx, sy, sz, rad, h, tilt] = spireSpecs[i];
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.22, rad, h, 6), shardMat);
      spire.position.set(sx, sy, sz);
      spire.rotation.z = tilt;
      spire.rotation.x = i % 2 === 0 ? tilt * 0.55 : -tilt * 0.55;
      shardsGroup.add(spire);
    }
  }

  // Hovering holographic resource beacon ring for clear EVA discovery
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.048, 8, 28), ringMat);
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.y = 1.48;
  group.add(beaconRing);

  return { group, shardsGroup, beaconRing, shardMat, vaporPuffs };
}

function makeFlagTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 160);
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 108, 256, 28);
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 136, 256, 24);

  ctx.beginPath();
  ctx.arc(82, 58, 28, 0, Math.PI * 2);
  ctx.fillStyle = COLOR_GOLD;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(122, 62, 68, 22, -0.25, 0, Math.PI * 2);
  ctx.strokeStyle = COLOR_CYAN;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = COLOR_CERAMIC;
  for (const [sx, sy] of [
    [186, 34],
    [214, 52],
    [198, 76],
    [228, 28],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface FlagVisual {
  group: THREE.Group;
  cloth: THREE.Mesh;
}

function createFlagVisual(flagTex: THREE.CanvasTexture): FlagVisual {
  const group = new THREE.Group();
  const titaniumMat = new THREE.MeshStandardMaterial({ color: '#A5B4C8', roughness: 0.3, metalness: 0.85 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.38, metalness: 0.14 });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.22, 12), orangeMat);
  collar.position.y = 0.08;
  group.add(collar);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 10), titaniumMat);
  pole.position.y = 1.6;
  group.add(pole);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.75, 8), titaniumMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0.86, 3.12, 0);
  group.add(bar);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: COLOR_GOLD, metalness: 0.88, roughness: 0.18 })
  );
  finial.position.y = 3.24;
  group.add(finial);

  const clothGeo = new THREE.PlaneGeometry(1.68, 1.04, 12, 4);
  clothGeo.translate(0.84, -0.52, 0);
  const clothMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    roughness: 0.65,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const cloth = new THREE.Mesh(clothGeo, clothMat);
  cloth.position.set(0.03, 3.10, 0);
  group.add(cloth);

  return { group, cloth };
}

interface GlobalCloudShell {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  altAboveSurface: number;
  baseOpacity: number;
  speed: number;
}

interface PlanetEntry {
  config: PlanetConfig;
  group: THREE.Group;
  cloudShells: GlobalCloudShell[];
  cloudDeck3D?: CloudDeck3D;
  atmoMat?: THREE.ShaderMaterial;
  textures: PlanetTextureBundle;
}

const WEATHER_PARTICLE_COUNT = 360;
const WEATHER_BOX_HALF = 44;

/**
 * Distributes 85 dramatic, high-contrast 3D lunar crater rims & dark shadowed crater bowls
 * across the ENTIRE Moon sphere (Fibonacci lattice, skipping the +Y outpost clearing)
 * so players see crisp 3D topography emerging from 800+ m out from ANY approach vector!
 */
function createGlobalMoonCraters(radius: number): THREE.Group {
  const group = new THREE.Group();
  const count = 85;
  const rand = mulberry32(4499);

  const rimGeo = new THREE.TorusGeometry(1.0, 0.20, 7, 18);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.87,
    metalness: 0.05,
    flatShading: true,
  });
  const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, count);

  const bowlGeo = new THREE.CylinderGeometry(0.88, 0.92, 0.45, 16);
  const bowlMat = new THREE.MeshStandardMaterial({
    color: '#3E4656',
    roughness: 0.96,
    metalness: 0.03,
    flatShading: true,
  });
  const bowlInst = new THREE.InstancedMesh(bowlGeo, bowlMat, count);

  const up = new THREE.Vector3(0, 1, 0);
  const axisX = new THREE.Vector3(1, 0, 0);
  const normal = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const qYaw = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const col = new THREE.Color();

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let placed = 0;

  for (let i = 0; i < count + 12 && placed < count; i++) {
    const y = 1 - ((i + 0.5) / (count + 12)) * 2;
    const rXZ = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.25;
    normal.set(Math.cos(theta) * rXZ, y, Math.sin(theta) * rXZ).normalize();

    // Keep the +Y Lunar Outpost landing clearing unobstructed
    if (normal.y > 0.996) continue;

    const craterR = 9.0 + Math.pow(rand(), 1.25) * 26.0;
    const squash = 0.88 + rand() * 0.22;
    const rimH = Math.min(3.8, 0.9 + craterR * 0.12);
    // Account for sphere sagitta so crater floor & rim sit flush on sphere curvature
    const sagitta = (craterR * craterR) / (2 * Math.max(radius, 1));

    if (normal.y < -0.9999) {
      quat.setFromAxisAngle(axisX, Math.PI);
    } else {
      quat.setFromUnitVectors(up, normal);
    }
    qYaw.setFromAxisAngle(up, rand() * Math.PI * 2);
    quat.multiply(qYaw);

    pos.copy(normal).multiplyScalar(radius - sagitta * 0.45 + rimH * 0.28);
    scale.set(craterR, rimH, craterR * squash);
    mat4.compose(pos, quat, scale);
    rimInst.setMatrixAt(placed, mat4);
    const bright = 0.74 + rand() * 0.14;
    col.setRGB(bright * 0.96, bright, bright * 1.05);
    rimInst.setColorAt(placed, col);

    pos.copy(normal).multiplyScalar(radius - sagitta * 0.2 + 0.12);
    scale.set(craterR * 0.92, 1.0, craterR * squash * 0.92);
    mat4.compose(pos, quat, scale);
    bowlInst.setMatrixAt(placed, mat4);

    placed++;
  }

  rimInst.count = placed;
  bowlInst.count = placed;
  rimInst.frustumCulled = false;
  bowlInst.frustumCulled = false;
  rimInst.instanceMatrix.needsUpdate = true;
  if (rimInst.instanceColor) rimInst.instanceColor.needsUpdate = true;
  bowlInst.instanceMatrix.needsUpdate = true;

  group.add(rimInst, bowlInst);
  return group;
}

const LOCAL_PATCH_RIM_COUNT = 18;
const LOCAL_PATCH_ROCK_COUNT = 120;
const LOCAL_PATCH_PEBBLE_COUNT = 180;

const LOCAL_PATCH_PALETTE: Record<PlanetId, { rim: string; bowl: string; rock: string; pebble: string }> = {
  earth: { rim: '#6C846E', bowl: '#4D6B50', rock: '#7A868E', pebble: '#687478' },
  moon: { rim: '#C5CDD9', bowl: '#3E4656', rock: '#98A2B2', pebble: '#6F7A8A' },
  mars: { rim: '#C9623E', bowl: '#7A301C', rock: '#B24B2D', pebble: '#9A3F25' },
  venus: { rim: '#6B492C', bowl: '#3D2716', rock: '#4B392E', pebble: '#3A2B22' },
  mercury: { rim: '#8C8680', bowl: '#3B3734', rock: '#736D68', pebble: '#5B5652' },
  titan: { rim: '#B46C34', bowl: '#5B3418', rock: '#96582A', pebble: '#794620' },
};

export class SolarSystemWorld {
  public readonly group: THREE.Group;

  private readonly sunMesh: THREE.Mesh;
  private readonly sunTexture: THREE.CanvasTexture;
  private readonly sunCoronaMat: THREE.ShaderMaterial;
  private readonly sunLight: THREE.PointLight;

  private readonly skyDome: THREE.Mesh;
  private readonly skyDomeMat: THREE.MeshBasicMaterial;
  private readonly skyTexture: THREE.CanvasTexture;
  private readonly starField: THREE.Points;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly saturnTextures: { planetMap: THREE.CanvasTexture; ringMap: THREE.CanvasTexture };

  private readonly planetEntries = new Map<PlanetId, PlanetEntry>();
  private readonly earthBeaconMat: THREE.MeshBasicMaterial;
  private readonly earthRadarDish: THREE.Object3D;
  private readonly outposts = new Map<PlanetId, SpaceStationHandle>();
  private readonly rovers = new Map<
    PlanetId,
    {
      model: RoverModel;
      phaseOffset: number;
      patrolClock: number;
      initialized: boolean;
      currentPos: THREE.Vector3;
      currentFwd: THREE.Vector3;
    }
  >();
  private readonly toysManager: PlanetToysManager;

  // Active Live 4-Stage Autonomous Drone Construction Site
  private constructionRig: {
    planetId: PlanetId;
    root: THREE.Group;
    station: SpaceStationHandle;
    holoRing: THREE.Mesh;
    drones: Array<{
      group: THREE.Group;
      beam: THREE.Mesh;
      spark: THREE.Mesh;
      orbitRadius: number;
      baseHeight: number;
      speed: number;
      phase: number;
    }>;
  } | null = null;

  private readonly crystalMap = new Map<string, CrystalVisual>();
  private readonly flagTexture: THREE.CanvasTexture;
  private readonly flagMap = new Map<PlanetId, FlagVisual>();

  // Dynamic reusable local approach detail patch (re-anchors beneath ship on ANY side of ANY planet)
  private readonly localPatchGroup: THREE.Group;
  private readonly localPatchRims: THREE.InstancedMesh;
  private readonly localPatchBowls: THREE.InstancedMesh;
  private readonly localPatchRocks: THREE.InstancedMesh;
  private readonly localPatchPebbles: THREE.InstancedMesh;
  private readonly localPatchRimMat: THREE.MeshStandardMaterial;
  private readonly localPatchBowlMat: THREE.MeshStandardMaterial;
  private readonly localPatchRockMat: THREE.MeshStandardMaterial;
  private readonly localPatchPebbleMat: THREE.MeshStandardMaterial;
  private localPatchPlanet: PlanetId | null = null;
  private localPatchAnchored = false;
  private readonly localPatchNormal = new THREE.Vector3(0, 1, 0);

  // GPU-friendly local weather particle system
  private readonly weatherPoints: THREE.Points;
  private readonly weatherGeo: THREE.BufferGeometry;
  private readonly weatherMat: THREE.PointsMaterial;
  private readonly weatherSprite: THREE.CanvasTexture;
  private readonly weatherOffsets: Float32Array;
  private readonly weatherPositions: Float32Array;
  private weatherActivePlanet: PlanetId | null = null;

  // Scratch vectors
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpAxisX = new THREE.Vector3(1, 0, 0);
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpAnchor = new THREE.Vector3();
  private readonly tmpVel = new THREE.Vector3();
  private readonly tmpWind = new THREE.Vector3();
  private readonly tmpPlanetPos = new THREE.Vector3();
  private readonly tmpPatchPos = new THREE.Vector3();
  private readonly tmpPatchQuat = new THREE.Quaternion();
  private readonly tmpPatchScale = new THREE.Vector3();
  private readonly tmpPatchMat = new THREE.Matrix4();
  private readonly tmpRoverRef = new THREE.Vector3();
  private readonly tmpRoverEast = new THREE.Vector3();
  private readonly tmpRoverNorth = new THREE.Vector3();
  private readonly tmpRoverPos = new THREE.Vector3();
  private readonly tmpRoverFwd = new THREE.Vector3();
  private readonly tmpRoverBasisX = new THREE.Vector3();
  private readonly tmpRoverMat = new THREE.Matrix4();

  constructor() {
    this.group = new THREE.Group();
    this.flagTexture = makeFlagTexture();
    this.toysManager = new PlanetToysManager();
    this.group.add(this.toysManager.group);

    // =========================================================================
    // 1. MILKY-WAY NEBULA SKY DOME + 4,500-STAR MULTI-TINTED STARFIELD
    // =========================================================================
    this.skyTexture = makeNebulaSkyTexture();
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: this.skyTexture,
      side: THREE.BackSide,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(96000, 32, 20), this.skyDomeMat);
    this.skyDome.renderOrder = -2;
    this.group.add(this.skyDome);

    const starCount = 4500;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);

    const starRand = mulberry32(2026);
    const starPalette = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#FFE6BD'),
      new THREE.Color('#BEE4FF'),
      new THREE.Color('#92F2FF'),
      new THREE.Color('#FFD2B2'),
    ];

    for (let i = 0; i < starCount; i++) {
      const u = starRand();
      const v = starRand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 78000 + starRand() * 12000;

      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const col = starPalette[Math.floor(starRand() * starPalette.length)];
      const brightness = 0.55 + starRand() * 0.45;
      starColors[i * 3] = col.r * brightness;
      starColors[i * 3 + 1] = col.g * brightness;
      starColors[i * 3 + 2] = col.b * brightness;

      starSizes[i] = 1.4 + Math.pow(starRand(), 3.2) * 4.8;
      starPhases[i] = starRand() * Math.PI * 2;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

    this.starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        attribute float aSize;
        attribute float aPhase;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uTime;
        void main() {
          vColor = color;
          vTwinkle = 0.78 + 0.22 * sin(uTime * 1.9 + aPhase);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * vTwinkle;
          gl_Position = projectionMatrix * mvPos;
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <logdepthbuf_pars_fragment>
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uOpacity;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float glow = pow(1.0 - d, 2.2);
          gl_FragColor = vec4(vColor * (1.2 + glow * 0.4), glow * vTwinkle * uOpacity);
          #include <logdepthbuf_fragment>
        }
      `,
    });

    this.starField = new THREE.Points(starGeo, this.starMat);
    this.starField.frustumCulled = false;
    this.starField.renderOrder = -1;
    this.group.add(this.starField);

    // =========================================================================
    // 2. RADIANT SUN AT (0, 0, 0) WITH ANIMATED CORONA HALO & POINT SUNLIGHT
    // =========================================================================
    this.sunTexture = makeSunTexture();
    const sunMat = new THREE.MeshBasicMaterial({
      map: this.sunTexture,
      color: '#FFF4D8',
      fog: false,
    });
    this.sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_CONFIG.radius, 48, 36), sunMat);
    this.sunMesh.position.set(SUN_CONFIG.position.x, SUN_CONFIG.position.y, SUN_CONFIG.position.z);
    this.group.add(this.sunMesh);

    this.sunCoronaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vNormalDir;
        varying vec3 vViewDir;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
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
        void main() {
          float ndv = clamp(dot(-normalize(vNormalDir), normalize(vViewDir)), 0.0, 1.0);
          float halo = pow(ndv, 2.6);
          float rays = 0.85 + 0.15 * sin(vLocalPos.x * 14.0 + uTime * 1.4) * cos(vLocalPos.y * 14.0 - uTime * 1.1);
          vec3 col = mix(vec3(1.0, 0.38, 0.08), vec3(1.0, 0.86, 0.42), halo);
          gl_FragColor = vec4(col * 1.35, halo * rays * 0.82);
          #include <logdepthbuf_fragment>
        }
      `,
    });

    const sunCorona = new THREE.Mesh(new THREE.SphereGeometry(SUN_CONFIG.coronaRadius, 40, 28), this.sunCoronaMat);
    sunCorona.position.copy(this.sunMesh.position);
    this.group.add(sunCorona);

    // Zero-decay radial PointLight at Sun center so all 6 planets & Saturn have crisp true day/night lighting
    this.sunLight = new THREE.PointLight('#FFF3DC', 3.0, 0, 0);
    this.sunLight.position.set(SUN_CONFIG.position.x, SUN_CONFIG.position.y, SUN_CONFIG.position.z);
    this.group.add(this.sunLight);

    // =========================================================================
    // 3. SATURN VISUAL BACKDROP WITH BANDED BODY & 26.7° TILTED MULTI-BAND RINGS
    // =========================================================================
    this.saturnTextures = makeSaturnTextures();
    const saturnGroup = new THREE.Group();
    saturnGroup.position.set(
      SATURN_BACKDROP.position.x,
      SATURN_BACKDROP.position.y,
      SATURN_BACKDROP.position.z
    );
    saturnGroup.rotation.z = THREE.MathUtils.degToRad(SATURN_BACKDROP.tiltDeg);
    saturnGroup.rotation.x = THREE.MathUtils.degToRad(14);
    this.group.add(saturnGroup);

    const saturnBody = new THREE.Mesh(
      new THREE.SphereGeometry(SATURN_BACKDROP.radius, 48, 36),
      new THREE.MeshStandardMaterial({
        map: this.saturnTextures.planetMap,
        roughness: 0.72,
        metalness: 0.04,
        fog: false,
      })
    );
    saturnGroup.add(saturnBody);

    const ringGeo = new THREE.RingGeometry(SATURN_BACKDROP.ringInner, SATURN_BACKDROP.ringOuter, 96, 2);
    const rPos = ringGeo.attributes.position;
    const rUv = ringGeo.attributes.uv;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const dist = Math.sqrt(x * x + y * y);
      const u = THREE.MathUtils.clamp(
        (dist - SATURN_BACKDROP.ringInner) / (SATURN_BACKDROP.ringOuter - SATURN_BACKDROP.ringInner),
        0,
        1
      );
      rUv.setXY(i, u, 0.5);
    }

    const ringMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshStandardMaterial({
        map: this.saturnTextures.ringMap,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.65,
        metalness: 0.05,
        depthWrite: false,
        fog: false,
      })
    );
    ringMesh.rotation.x = Math.PI / 2;
    saturnGroup.add(ringMesh);

    // =========================================================================
    // 4. ALL 6 SPHERICAL PLANETS + 3D SURFACE TERRAIN + MULTI-LAYERED CLOUDS
    // =========================================================================
    let earthBeaconMatRef: THREE.MeshBasicMaterial | null = null;
    let earthRadarDishRef: THREE.Object3D | null = null;

    for (const id of PLANET_ORDER) {
      const cfg = PLANETS[id];
      const pGroup = new THREE.Group();
      pGroup.position.set(cfg.position.x, cfg.position.y, cfg.position.z);
      this.group.add(pGroup);

      const textures = generatePlanetTextures(id);

      const surfaceMat = new THREE.MeshStandardMaterial({
        map: textures.map,
        bumpMap: textures.bumpMap,
        bumpScale: id === 'moon' || id === 'mercury' ? 2.2 : 1.15,
        roughness: id === 'earth' ? 0.62 : id === 'titan' ? 0.54 : 0.82,
        metalness: id === 'mercury' ? 0.25 : 0.04,
      });

      if (textures.emissiveMap) {
        surfaceMat.emissiveMap = textures.emissiveMap;
        surfaceMat.emissive = new THREE.Color('#FF6A1A');
        surfaceMat.emissiveIntensity = 1.15;
      }

      // 3D object-space triplanar detail shader eliminates polar UV pinching completely
      applyPlanetTriplanarDetail(surfaceMat, id, cfg.radius);

      // High-subdivision smooth horizon sphere (silky curved horizon even at radius 620–1050 u!)
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius, 96, 64), surfaceMat);
      pGroup.add(sphere);

      // Stylized 3D surface landscape props around the +Y launch/landing basin
      const surfaceProps = createPlanetSurfaceProps(cfg);
      pGroup.add(surfaceProps);

      // Global 85-crater high-contrast 3D lunar topography across the ENTIRE Moon sphere
      if (id === 'moon') {
        pGroup.add(createGlobalMoonCraters(cfg.radius));
      }

      // Multi-layered planetary cloud decks & global shells for atmospheric worlds
      const cloudShells: GlobalCloudShell[] = [];
      let cloudDeck3D: CloudDeck3D | undefined;

      if (cfg.atmoHeight > 0 && textures.cloudMap) {
        // A. 3D Fluffy Stylized Cloud Clusters hovering over +Y hemisphere across 2 altitude bands
        cloudDeck3D = createAtmospheric3DCloudDecks(cfg);
        pGroup.add(cloudDeck3D.group);

        // B. Two Concentric Global Planetary Cloud / Haze Shells (R + 0.38*atmo & R + 0.65*atmo)
        const lowAlt = cfg.atmoHeight * 0.38;
        const highAlt = cfg.atmoHeight * 0.65;
        const lowBaseOp = id === 'venus' ? 0.78 : id === 'titan' ? 0.68 : id === 'mars' ? 0.45 : 0.78;
        const highBaseOp = id === 'venus' ? 0.58 : id === 'titan' ? 0.52 : id === 'mars' ? 0.32 : 0.48;
        const baseSpeed = id === 'venus' ? 0.042 : id === 'mars' ? 0.026 : id === 'titan' ? 0.018 : 0.011;

        const lowMat = new THREE.MeshStandardMaterial({
          map: textures.cloudMap,
          transparent: true,
          opacity: lowBaseOp,
          depthWrite: false,
          side: THREE.DoubleSide,
          roughness: 0.92,
          metalness: 0.0,
        });
        const lowShell = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius + lowAlt, 56, 40), lowMat);
        pGroup.add(lowShell);
        cloudShells.push({
          mesh: lowShell,
          mat: lowMat,
          altAboveSurface: lowAlt,
          baseOpacity: lowBaseOp,
          speed: baseSpeed,
        });

        const highMat = new THREE.MeshStandardMaterial({
          map: textures.highCloudMap ?? textures.cloudMap,
          transparent: true,
          opacity: highBaseOp,
          depthWrite: false,
          side: THREE.DoubleSide,
          roughness: 0.9,
          metalness: 0.0,
        });
        const highShell = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius + highAlt, 52, 36), highMat);
        highShell.rotation.y = 1.4;
        pGroup.add(highShell);
        cloudShells.push({
          mesh: highShell,
          mat: highMat,
          altAboveSurface: highAlt,
          baseOpacity: highBaseOp,
          speed: baseSpeed * 1.45,
        });
      }

      // Outer Fresnel Atmospheric Glow Shell (R + 0.92 * atmoHeight for atmo planets, golden rim on Mercury)
      let atmoMat: THREE.ShaderMaterial | undefined;
      if (id !== 'moon') {
        const atmoRadius =
          cfg.atmoHeight > 0 ? cfg.radius + cfg.atmoHeight * 0.92 : cfg.radius * 1.12;
        const atmoPower = id === 'mercury' ? 4.4 : id === 'venus' || id === 'titan' ? 2.4 : 2.9;
        const atmoIntensity = id === 'mercury' ? 0.65 : id === 'venus' || id === 'titan' ? 1.18 : 1.08;
        atmoMat = createFresnelAtmosphereMaterial(cfg.atmosphereColor, atmoPower, atmoIntensity);
        const atmoShell = new THREE.Mesh(new THREE.SphereGeometry(atmoRadius, 52, 38), atmoMat);
        pGroup.add(atmoShell);
      }

      this.planetEntries.set(id, {
        config: cfg,
        group: pGroup,
        cloudShells,
        cloudDeck3D,
        atmoMat,
        textures,
      });

      // Launchpad / Bespoke Space Station Outpost (default +Y pole; re-anchored dynamically by stationLocations)
      if (id === 'earth') {
        const spaceport = createEarthSpaceportMesh(cfg.radius);
        pGroup.add(spaceport.group);
        earthBeaconMatRef = spaceport.beaconMat;
        earthRadarDishRef = spaceport.radarDish;
      } else {
        const station = createSpaceStationModel(id, { showSkyBeacon: true });
        station.group.position.set(cfg.position.x, cfg.position.y + cfg.radius, cfg.position.z);
        station.group.visible = false;
        this.group.add(station.group);
        this.outposts.set(id, station);
      }
    }

    if (!earthBeaconMatRef || !earthRadarDishRef) {
      throw new Error('Earth spaceport failed to initialize');
    }
    this.earthBeaconMat = earthBeaconMatRef;
    this.earthRadarDish = earthRadarDishRef;

    // =========================================================================
    // 5. ACTIVE LOCAL WEATHER PARTICLE SYSTEM (360 GPU-FRIENDLY POINTS)
    // =========================================================================
    this.weatherOffsets = new Float32Array(WEATHER_PARTICLE_COUNT * 3);
    this.weatherPositions = new Float32Array(WEATHER_PARTICLE_COUNT * 3);
    const wRand = mulberry32(9001);
    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      this.weatherOffsets[i * 3] = (wRand() * 2 - 1) * WEATHER_BOX_HALF;
      this.weatherOffsets[i * 3 + 1] = (wRand() * 2 - 1) * WEATHER_BOX_HALF;
      this.weatherOffsets[i * 3 + 2] = (wRand() * 2 - 1) * WEATHER_BOX_HALF;
    }

    this.weatherGeo = new THREE.BufferGeometry();
    this.weatherGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));

    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 64;
    spriteCanvas.height = 64;
    const sCtx = spriteCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 64, 64);
    }
    this.weatherSprite = new THREE.CanvasTexture(spriteCanvas);

    this.weatherMat = new THREE.PointsMaterial({
      color: '#FF9A5C',
      size: 0.75,
      map: this.weatherSprite,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.visible = false;
    this.group.add(this.weatherPoints);

    // =========================================================================
    // 6. DYNAMIC LOCAL APPROACH DETAIL PATCH (3 GPU-INSTANCED LAYERS)
    // =========================================================================
    this.localPatchGroup = new THREE.Group();
    this.localPatchGroup.visible = false;
    this.group.add(this.localPatchGroup);

    const lpRimGeo = new THREE.TorusGeometry(1.0, 0.22, 6, 16);
    lpRimGeo.rotateX(Math.PI / 2);
    this.localPatchRimMat = new THREE.MeshStandardMaterial({
      color: '#C5CDD9',
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });
    this.localPatchRims = new THREE.InstancedMesh(lpRimGeo, this.localPatchRimMat, LOCAL_PATCH_RIM_COUNT);

    const lpBowlGeo = new THREE.CylinderGeometry(0.86, 0.9, 0.22, 14);
    this.localPatchBowlMat = new THREE.MeshStandardMaterial({
      color: '#3E4656',
      roughness: 0.96,
      metalness: 0.03,
      flatShading: true,
    });
    this.localPatchBowls = new THREE.InstancedMesh(lpBowlGeo, this.localPatchBowlMat, LOCAL_PATCH_RIM_COUNT);

    const lpRockGeo = new THREE.DodecahedronGeometry(1.0, 0);
    this.localPatchRockMat = new THREE.MeshStandardMaterial({
      color: '#98A2B2',
      roughness: 0.86,
      metalness: 0.08,
      flatShading: true,
    });
    this.localPatchRocks = new THREE.InstancedMesh(lpRockGeo, this.localPatchRockMat, LOCAL_PATCH_ROCK_COUNT);

    const lpPebbleGeo = new THREE.IcosahedronGeometry(1.0, 0);
    this.localPatchPebbleMat = new THREE.MeshStandardMaterial({
      color: '#6F7A8A',
      roughness: 0.92,
      metalness: 0.05,
      flatShading: true,
    });
    this.localPatchPebbles = new THREE.InstancedMesh(lpPebbleGeo, this.localPatchPebbleMat, LOCAL_PATCH_PEBBLE_COUNT);

    this.localPatchRims.frustumCulled = false;
    this.localPatchBowls.frustumCulled = false;
    this.localPatchRocks.frustumCulled = false;
    this.localPatchPebbles.frustumCulled = false;

    this.localPatchGroup.add(
      this.localPatchRims,
      this.localPatchBowls,
      this.localPatchRocks,
      this.localPatchPebbles
    );
  }

  /**
   * Rebuilds the spherical-cap instance matrices for `localPatchGroup` once per planet visit.
   * Rotating `localPatchGroup` by `setFromUnitVectors(+Y, lockedNormal)` seats all 318
   * craters, rocks, and pebbles flush on ANY side of the planet in O(1) time!
   */
  private rebuildLocalDetailPatchForPlanet(planetId: PlanetId): void {
    const cfg = PLANETS[planetId];
    const radius = cfg.radius;
    const pal = LOCAL_PATCH_PALETTE[planetId];
    this.localPatchRimMat.color.set(pal.rim);
    this.localPatchBowlMat.color.set(pal.bowl);
    this.localPatchRockMat.color.set(pal.rock);
    this.localPatchPebbleMat.color.set(pal.pebble);

    const rand = mulberry32(planetId.charCodeAt(0) * 971 + 31337);
    const pos = this.tmpPatchPos;
    const quat = this.tmpPatchQuat;
    const scale = this.tmpPatchScale;
    const mat4 = this.tmpPatchMat;

    // 1. 18 small-to-medium sculpted crater rims + dark bowls (14–138 u around anchor)
    for (let i = 0; i < LOCAL_PATCH_RIM_COUNT; i++) {
      const ang = (i / LOCAL_PATCH_RIM_COUNT) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const dist = 16 + Math.sqrt(rand()) * 120;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const r = 2.4 + Math.pow(rand(), 1.3) * 6.8;
      const squash = 0.88 + rand() * 0.24;
      const yaw = rand() * Math.PI * 2;
      const sagitta = (r * r) / (2 * Math.max(radius, 1));

      computeSpherePlacement(radius, x, z, -sagitta * 0.4 + 0.08, yaw, pos, quat);
      scale.set(r, Math.min(1.6, 0.3 + r * 0.14), r * squash);
      mat4.compose(pos, quat, scale);
      this.localPatchRims.setMatrixAt(i, mat4);

      computeSpherePlacement(radius, x, z, -sagitta * 0.2 + 0.03, yaw, pos, quat);
      scale.set(r * 0.9, 1.0, r * squash * 0.9);
      mat4.compose(pos, quat, scale);
      this.localPatchBowls.setMatrixAt(i, mat4);
    }
    this.localPatchRims.instanceMatrix.needsUpdate = true;
    this.localPatchBowls.instanceMatrix.needsUpdate = true;

    // 2. 120 crisp angular planetary rocks & boulders (10.5–132 u around anchor)
    for (let i = 0; i < LOCAL_PATCH_ROCK_COUNT; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 10.5 + Math.sqrt(rand()) * 122;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const s = 0.45 + Math.pow(rand(), 1.6) * 3.1;
      computeSpherePlacement(radius, x, z, -s * 0.25, rand() * Math.PI * 2, pos, quat);
      scale.set(s * (0.9 + rand() * 0.45), s * (0.48 + rand() * 0.42), s);
      mat4.compose(pos, quat, scale);
      this.localPatchRocks.setMatrixAt(i, mat4);
    }
    this.localPatchRocks.instanceMatrix.needsUpdate = true;

    // 3. 180 fine walking-scale surface pebbles & cobbles (7.5–72 u around anchor)
    for (let i = 0; i < LOCAL_PATCH_PEBBLE_COUNT; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 7.5 + Math.sqrt(rand()) * 64;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const s = 0.14 + Math.pow(rand(), 1.45) * 0.42;
      computeSpherePlacement(radius, x, z, -s * 0.26, rand() * Math.PI * 2, pos, quat);
      scale.set(s * 1.25, s * 0.55, s);
      mat4.compose(pos, quat, scale);
      this.localPatchPebbles.setMatrixAt(i, mat4);
    }
    this.localPatchPebbles.instanceMatrix.needsUpdate = true;

    this.localPatchPlanet = planetId;
  }

  /**
   * Positions the reusable local 3D surface detail patch cleanly beneath the ship/astronaut
   * whenever descending below 420 u on ANY side of ANY planet, locking in place below 260 u
   * or during EVA so rocks & craters never pop or slide while landing or exploring!
   */
  private updateLocalDetailPatch(ship: ShipPhysicsState, eva: EvaState): void {
    const activePlanetId = eva.active ? eva.planetId : ship.dominantPlanet;
    if (!activePlanetId) {
      this.localPatchGroup.visible = false;
      this.localPatchAnchored = false;
      return;
    }

    const cfg = PLANETS[activePlanetId];
    if (eva.active) {
      this.tmpAnchor.set(eva.position.x, eva.position.y, eva.position.z);
    } else {
      this.tmpAnchor.set(ship.position.x, ship.position.y, ship.position.z);
    }

    this.tmpPlanetPos.set(cfg.position.x, cfg.position.y, cfg.position.z);
    this.tmpNormal.copy(this.tmpAnchor).sub(this.tmpPlanetPos);
    const dist = this.tmpNormal.length();
    const alt = dist - cfg.radius;

    if (alt > 430 || dist < 1e-3) {
      this.localPatchGroup.visible = false;
      this.localPatchAnchored = false;
      return;
    }

    this.tmpNormal.divideScalar(dist);

    // Keep Earth's custom Spaceport basin (+Y pole) clean without overlapping random boulders
    if (activePlanetId === 'earth' && this.tmpNormal.y > 0.985) {
      this.localPatchGroup.visible = false;
      return;
    }

    if (this.localPatchPlanet !== activePlanetId) {
      this.rebuildLocalDetailPatchForPlanet(activePlanetId);
      this.localPatchAnchored = false;
    }

    // Re-anchor smoothly during high approach (260–430 u); LOCK firmly once below 260 u or on EVA
    // (only re-centering on EVA if astronaut walks > 110 u away from the anchored patch center)
    const dot = THREE.MathUtils.clamp(this.localPatchNormal.dot(this.tmpNormal), -1, 1);
    const arcDist = Math.acos(dot) * cfg.radius;
    const shouldReanchor =
      !this.localPatchAnchored ||
      (!eva.active && alt > 260 && arcDist > 35) ||
      (eva.active && arcDist > 110);

    if (shouldReanchor) {
      this.localPatchNormal.copy(this.tmpNormal);
      this.localPatchAnchored = true;
      this.localPatchGroup.position.copy(this.tmpPlanetPos);
      if (this.localPatchNormal.y < -0.9999) {
        this.localPatchGroup.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
      } else {
        this.localPatchGroup.quaternion.setFromUnitVectors(this.tmpUp, this.localPatchNormal);
      }
    }

    this.localPatchGroup.visible = true;
  }

  /**
   * Smoothly fades starfield & Milky-Way nebula dome opacity for daytime atmospheric skies
   * (1.0 in vacuum/space -> ~0.06 in bright Earth daylight).
   */
  public setStarfieldOpacity(alpha: number): void {
    const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
    this.starMat.uniforms.uOpacity.value = clamped;
    // Fade the dark navy Milky Way sky dome faster than stars so daytime scene.background shines purely
    const domeOp = THREE.MathUtils.smoothstep(clamped, 0.14, 0.95);
    this.skyDomeMat.opacity = domeOp;
    this.skyDome.visible = domeOp > 0.01;
  }

  /**
   * Adjusts planetary global cloud shells, 3D cloud decks, and outer Fresnel limb fade
   * based on live camera altitude so flying from ground -> through clouds -> orbit is seamless!
   */
  public updateAtmosphereCamera(cameraPos: THREE.Vector3): void {
    // Keep sky dome & starfield centered on camera so space remains infinitely deep across 45,000+ u
    this.skyDome.position.copy(cameraPos);
    this.starField.position.copy(cameraPos);

    for (const entry of this.planetEntries.values()) {
      const cfg = entry.config;
      if (cfg.atmoHeight <= 0) continue;

      this.tmpPlanetPos.set(cfg.position.x, cfg.position.y, cfg.position.z);
      const camDist = cameraPos.distanceTo(this.tmpPlanetPos);
      const camAlt = camDist - cfg.radius;
      const atmo = cfg.atmoHeight;

      // 1. Global concentric cloud shells:
      //    - Softly attenuated when camera is below them (so 3D fluffy clouds dominate ground view)
      //    - Smoothly fade near zero right as camera pierces a shell (no harsh polygon clip!)
      //    - Full orbital richness when viewed from high altitude / space!
      for (const shell of entry.cloudShells) {
        const distToShell = Math.abs(camAlt - shell.altAboveSurface);
        const clipFade = THREE.MathUtils.smoothstep(distToShell, atmo * 0.04, atmo * 0.22);
        const groundAtten = THREE.MathUtils.lerp(
          0.22,
          1.0,
          THREE.MathUtils.smoothstep(camAlt, atmo * 0.15, atmo * 0.95)
        );
        const finalOp = shell.baseOpacity * clipFade * groundAtten;
        shell.mat.opacity = finalOp;
        shell.mesh.visible = finalOp > 0.015;
      }

      // 2. Local 3D fluffy cloud decks:
      //    - Crisp & rich from ground through low orbit; gently fade out far in deep space
      if (entry.cloudDeck3D) {
        const orbitFade = 1.0 - THREE.MathUtils.smoothstep(camAlt, atmo * 1.45, atmo * 3.1);
        entry.cloudDeck3D.lowerMat.opacity = entry.cloudDeck3D.baseLowerOpacity * orbitFade;
        entry.cloudDeck3D.upperMat.opacity = entry.cloudDeck3D.baseUpperOpacity * orbitFade;
        entry.cloudDeck3D.group.visible = orbitFade > 0.02;
      }

      // 3. Outer Fresnel BackSide atmospheric halo:
      //    - Softened deep inside daytime sky (where scene.background + fog provide sky dome)
      //    - Blazes crisply as camera climbs toward edge of space and views the curved sphere!
      if (entry.atmoMat) {
        const limbFade = THREE.MathUtils.lerp(
          0.32,
          1.0,
          THREE.MathUtils.smoothstep(camAlt, atmo * 0.22, atmo * 1.05)
        );
        entry.atmoMat.uniforms.uFade.value = limbFade;
      }
    }
  }

  public syncOutposts(
    outposts: PlanetId[],
    stationLocations?: Partial<Record<PlanetId, StationLocation>>
  ): void {
    const activeSet = new Set<PlanetId>(outposts);
    for (const [planetId, station] of this.outposts.entries()) {
      const visible = activeSet.has(planetId);
      station.group.visible = visible;
      if (!visible) continue;

      const customLoc = stationLocations?.[planetId];
      if (customLoc) {
        station.group.position.set(customLoc.position.x, customLoc.position.y, customLoc.position.z);
        this.tmpNormal.set(customLoc.normal.x, customLoc.normal.y, customLoc.normal.z).normalize();
        if (this.tmpNormal.y < -0.9999) {
          station.group.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
        } else {
          station.group.quaternion.setFromUnitVectors(this.tmpUp, this.tmpNormal);
        }
      } else {
        const cfg = PLANETS[planetId];
        station.group.position.set(cfg.position.x, cfg.position.y + cfg.radius, cfg.position.z);
        station.group.quaternion.identity();
      }
    }
  }

  private disposeConstructionRig(): void {
    if (!this.constructionRig) return;
    this.group.remove(this.constructionRig.root);
    this.constructionRig.station.dispose();
    this.disposeObjectTree(this.constructionRig.root);
    this.constructionRig = null;
  }

  /**
   * Renders a live 4-stage autonomous drone construction site at `construction.position` / `normal`:
   * - Glowing cyan holographic foundation ring + 4 corner laser projector pylons
   * - Actual target planet's `SpaceStationHandle` rising stage-by-stage via `setBuildProgress`
   * - 2 autonomous Retro-NASA builder drones orbiting with flickering orange/cyan welding laser beams
   */
  public syncConstruction(
    construction: StationConstructionState | null,
    elapsedTime: number,
    dt: number
  ): void {
    if (!construction) {
      if (this.constructionRig) {
        this.disposeConstructionRig();
      }
      return;
    }

    if (!this.constructionRig || this.constructionRig.planetId !== construction.planetId) {
      this.disposeConstructionRig();

      const root = new THREE.Group();
      const station = createSpaceStationModel(construction.planetId);
      station.setBuildProgress(construction.progress);
      root.add(station.group);

      // Glowing cyan holographic foundation projection ring + corner laser projector pylons
      const holoCyanMat = new THREE.MeshBasicMaterial({
        color: COLOR_CYAN,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const holoRing = new THREE.Mesh(
        new THREE.TorusGeometry(station.radius * 0.85, 0.16, 8, 40),
        holoCyanMat
      );
      holoRing.rotation.x = Math.PI / 2;
      holoRing.position.y = 0.25;
      root.add(holoRing);

      const pylonMat = new THREE.MeshStandardMaterial({ color: '#27344E', roughness: 0.45, metalness: 0.65 });
      const beamMat = new THREE.MeshBasicMaterial({
        color: COLOR_CYAN,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const pylonR = station.radius * 0.92;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const px = Math.cos(a) * pylonR;
        const pz = Math.sin(a) * pylonR;

        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.2, 8), pylonMat);
        pylon.position.set(px, 1.0, pz);
        root.add(pylon);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), holoCyanMat);
        cap.position.set(px, 2.2, pz);
        root.add(cap);

        // Angled laser projector beam shining toward station center
        const beamLen = pylonR * 0.85;
        const laser = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, beamLen, 8), beamMat);
        laser.position.set(px * 0.56, 2.5, pz * 0.56);
        laser.lookAt(0, 3.2, 0);
        laser.rotateX(Math.PI / 2);
        root.add(laser);
      }

      // 2 Autonomous Retro-NASA Builder Drones with flickering welding laser beams & spark orbs
      const droneBodyMat = new THREE.MeshStandardMaterial({ color: COLOR_CERAMIC, roughness: 0.35, metalness: 0.2 });
      const droneAccentMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.35 });
      const droneSpecs = [
        { orbitRadius: station.radius * 0.68, baseHeight: 4.8, speed: 0.92, phase: 0, beamHex: '#FF8A2B' },
        { orbitRadius: station.radius * 0.82, baseHeight: 7.4, speed: -0.74, phase: Math.PI, beamHex: COLOR_CYAN },
      ];

      const drones = droneSpecs.map((spec) => {
        const dGroup = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), droneBodyMat);
        hull.scale.set(1.15, 0.78, 1.15);
        const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.1, 6, 18), droneAccentMat);
        stripe.rotation.x = Math.PI / 2;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), holoCyanMat);
        eye.position.set(0, 0, 0.62);
        dGroup.add(hull, stripe, eye);
        root.add(dGroup);

        const weldMat = new THREE.MeshBasicMaterial({
          color: spec.beamHex,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beamGeo = new THREE.CylinderGeometry(0.045, 0.08, 1.0, 6);
        beamGeo.translate(0, 0.5, 0);
        const beam = new THREE.Mesh(beamGeo, weldMat);
        root.add(beam);

        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), weldMat);
        root.add(spark);

        return {
          group: dGroup,
          beam,
          spark,
          orbitRadius: spec.orbitRadius,
          baseHeight: spec.baseHeight,
          speed: spec.speed,
          phase: spec.phase,
        };
      });

      this.group.add(root);
      this.constructionRig = {
        planetId: construction.planetId,
        root,
        station,
        holoRing,
        drones,
      };
    }

    const rig = this.constructionRig;
    rig.root.position.set(construction.position.x, construction.position.y, construction.position.z);
    this.tmpNormal.set(construction.normal.x, construction.normal.y, construction.normal.z).normalize();
    if (this.tmpNormal.y < -0.9999) {
      rig.root.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
    } else {
      rig.root.quaternion.setFromUnitVectors(this.tmpUp, this.tmpNormal);
    }

    rig.station.setBuildProgress(construction.progress);
    rig.station.update(elapsedTime, dt);
    rig.holoRing.rotation.z = elapsedTime * 0.55;
    const ringPulse = 0.96 + 0.05 * Math.sin(elapsedTime * 3.8);
    rig.holoRing.scale.set(ringPulse, ringPulse, 1);

    // Animate autonomous builder drones & flickering welding beams onto rising station structure
    const targetY = 1.2 + construction.progress * Math.min(rig.station.height * 0.68, 9.5);
    for (let i = 0; i < rig.drones.length; i++) {
      const d = rig.drones[i];
      const ang = elapsedTime * d.speed + d.phase;
      const dx = Math.cos(ang) * d.orbitRadius;
      const dz = Math.sin(ang) * d.orbitRadius;
      const dy = d.baseHeight + Math.sin(elapsedTime * 2.2 + i * 1.7) * 1.1;

      d.group.position.set(dx, dy, dz);
      d.group.lookAt(rig.root.localToWorld(this.tmpAnchor.set(0, targetY, -3.5)));

      const tx = Math.cos(ang * 1.3) * 2.4;
      const tz = -3.5 + Math.sin(ang * 1.3) * 2.4;
      this.tmpVel.set(tx - dx, targetY - dy, tz - dz);
      const beamLen = this.tmpVel.length();
      const beamDir = this.tmpWind.copy(this.tmpVel).divideScalar(Math.max(beamLen, 0.001));

      const weldActive = Math.sin(elapsedTime * 19.0 + i * 3.7) > -0.35;
      d.beam.visible = weldActive;
      d.spark.visible = weldActive;
      if (weldActive) {
        d.beam.position.set(dx, dy, dz);
        d.beam.quaternion.setFromUnitVectors(this.tmpUp, beamDir);
        d.beam.scale.set(1, beamLen, 1);
        d.spark.position.set(tx, targetY, tz);
        const s = 0.65 + 0.65 * Math.abs(Math.sin(elapsedTime * 34.0 + i));
        d.spark.scale.setScalar(s);
        d.spark.rotation.y = elapsedTime * 9.0;
      }
    }
  }

  public syncCrystals(crystals: CrystalNode[], elapsedTime: number): void {
    const liveIds = new Set<string>();

    for (const node of crystals) {
      liveIds.add(node.id);
      let vis = this.crystalMap.get(node.id);

      if (!vis) {
        vis = createCrystalClusterVisual(node);
        this.group.add(vis.group);
        this.crystalMap.set(node.id, vis);
      }

      if (node.collected) {
        vis.group.visible = false;
        continue;
      }

      vis.group.visible = true;
      const harvest = THREE.MathUtils.clamp(node.harvestProgress, 0, 1);
      const remainScale = THREE.MathUtils.lerp(1.0, 0.12, harvest);
      const jitter = harvest > 0.01 ? Math.sin(elapsedTime * 44.0) * 0.08 * harvest : 0;

      vis.shardsGroup.scale.set(remainScale + jitter, remainScale, remainScale - jitter);
      vis.shardMat.emissiveIntensity = 0.95 + 0.3 * Math.sin(elapsedTime * 3.2) + harvest * 2.2;

      vis.beaconRing.rotation.z = elapsedTime * (1.2 + harvest * 5.0);
      vis.beaconRing.position.y = 1.48 + Math.sin(elapsedTime * 2.6) * 0.16;
      const ringScale = 1.0 + harvest * 0.35;
      vis.beaconRing.scale.set(ringScale, ringScale, 1);

      // Animate Venus fumarole rising amber vapor puffs
      if (vis.vaporPuffs) {
        for (let p = 0; p < vis.vaporPuffs.length; p++) {
          const cycle = (elapsedTime * 0.55 + p / vis.vaporPuffs.length) % 1;
          const puff = vis.vaporPuffs[p];
          puff.position.set(
            Math.sin(elapsedTime * 1.4 + p * 2.1) * 0.22 * cycle,
            1.15 + cycle * 1.45,
            Math.cos(elapsedTime * 1.2 + p * 1.7) * 0.22 * cycle
          );
          puff.scale.setScalar(0.55 + cycle * 1.15);
        }
      }
    }

    for (const [id, vis] of this.crystalMap.entries()) {
      if (!liveIds.has(id)) {
        this.group.remove(vis.group);
        this.disposeObjectTree(vis.group);
        this.crystalMap.delete(id);
      }
    }
  }

  public syncFlags(planetId: PlanetId, pos: Vec3Tuple, normal: Vec3Tuple): void {
    let flag = this.flagMap.get(planetId);
    if (!flag) {
      flag = createFlagVisual(this.flagTexture);
      this.group.add(flag.group);
      this.flagMap.set(planetId, flag);
    }

    flag.group.visible = true;
    flag.group.position.set(pos.x, pos.y, pos.z);
    this.tmpNormal.set(normal.x, normal.y, normal.z).normalize();
    if (this.tmpNormal.y < -0.9999) {
      flag.group.quaternion.setFromAxisAngle(this.tmpAxisX, Math.PI);
    } else {
      flag.group.quaternion.setFromUnitVectors(this.tmpUp, this.tmpNormal);
    }
  }

  private updateWeather(
    ship: ShipPhysicsState,
    eva: EvaState,
    dt: number,
    elapsedTime: number
  ): void {
    const activePlanetId = eva.active ? eva.planetId : ship.dominantPlanet;
    if (!activePlanetId) {
      this.weatherPoints.visible = false;
      return;
    }

    const cfg = PLANETS[activePlanetId];
    if (cfg.atmoHeight <= 0 || cfg.weatherType === 'vacuum' || cfg.weatherType === 'solar') {
      this.weatherPoints.visible = false;
      return;
    }

    if (eva.active) {
      this.tmpAnchor.set(eva.position.x, eva.position.y, eva.position.z);
    } else {
      this.tmpAnchor.set(ship.position.x, ship.position.y, ship.position.z);
    }

    this.tmpPlanetPos.set(cfg.position.x, cfg.position.y, cfg.position.z);
    this.tmpNormal.copy(this.tmpAnchor).sub(this.tmpPlanetPos);
    const dist = this.tmpNormal.length();
    const alt = dist - cfg.radius;

    if (alt > cfg.atmoHeight * 1.15 || dist < 1e-3) {
      this.weatherPoints.visible = false;
      return;
    }

    this.tmpNormal.divideScalar(dist);
    const atmoDensity = THREE.MathUtils.clamp(1.0 - alt / (cfg.atmoHeight * 1.1), 0, 1);
    this.weatherPoints.visible = true;

    if (this.weatherActivePlanet !== activePlanetId) {
      this.weatherActivePlanet = activePlanetId;
      switch (cfg.weatherType) {
        case 'dust':
          this.weatherMat.color.set('#FF9058');
          this.weatherMat.size = 0.72;
          break;
        case 'gale':
          this.weatherMat.color.set('#FFD06B');
          this.weatherMat.size = 0.95;
          break;
        case 'rain':
          this.weatherMat.color.set('#FFA73B');
          this.weatherMat.size = 0.65;
          break;
        default:
          this.weatherMat.color.set('#E2F4FF');
          this.weatherMat.size = 0.85;
          break;
      }
    }

    const baseOpacity =
      cfg.weatherType === 'gale'
        ? 0.72
        : cfg.weatherType === 'dust'
          ? 0.62
          : cfg.weatherType === 'rain'
            ? 0.68
            : 0.24;
    this.weatherMat.opacity = baseOpacity * Math.pow(atmoDensity, 0.75);

    const gustWave = 1.0 + 0.35 * Math.sin(elapsedTime * 1.4);
    if (cfg.weatherType === 'rain') {
      this.tmpWind.set(cfg.windBase.x, cfg.windBase.y, cfg.windBase.z);
      this.tmpVel
        .copy(this.tmpNormal)
        .multiplyScalar(-28.0)
        .addScaledVector(this.tmpWind, 1.4);
    } else if (cfg.weatherType === 'gale') {
      this.tmpVel.set(cfg.windBase.x * 3.1 * gustWave, -3.5, cfg.windBase.z * 3.1 * gustWave);
    } else if (cfg.weatherType === 'dust') {
      this.tmpVel.set(cfg.windBase.x * 2.5 * gustWave, -1.8, cfg.windBase.z * 2.5 * gustWave);
    } else {
      this.tmpVel.set(cfg.windBase.x * 1.2, 0.2, cfg.windBase.z * 1.2);
    }

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const span = WEATHER_BOX_HALF * 2;
    const vx = this.tmpVel.x * safeDt;
    const vy = this.tmpVel.y * safeDt;
    const vz = this.tmpVel.z * safeDt;

    for (let i = 0; i < WEATHER_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      let ox = this.weatherOffsets[i3] + vx;
      let oy = this.weatherOffsets[i3 + 1] + vy;
      let oz = this.weatherOffsets[i3 + 2] + vz;

      if (ox > WEATHER_BOX_HALF) ox -= span;
      else if (ox < -WEATHER_BOX_HALF) ox += span;
      if (oy > WEATHER_BOX_HALF) oy -= span;
      else if (oy < -WEATHER_BOX_HALF) oy += span;
      if (oz > WEATHER_BOX_HALF) oz -= span;
      else if (oz < -WEATHER_BOX_HALF) oz += span;

      this.weatherOffsets[i3] = ox;
      this.weatherOffsets[i3 + 1] = oy;
      this.weatherOffsets[i3 + 2] = oz;

      this.weatherPositions[i3] = this.tmpAnchor.x + ox;
      this.weatherPositions[i3 + 1] = this.tmpAnchor.y + oy;
      this.weatherPositions[i3 + 2] = this.tmpAnchor.z + oz;
    }

    const posAttr = this.weatherGeo.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  /**
   * Drives each deployed WALL-E explorer robot smoothly along the curved planet surface:
   * - Normal Mode: cozy 11.7–21.3 m patrol loop around its Space Station, pausing periodically to scan.
   * - Called Mode (`robotCall.active && robotCall.planetId === id && eva.active`): drives briskly
   *   at 6.5 m/s to a stopping spot 2.6 m in front of the astronaut, pivots to face them, and waves
   *   joyfully (`excitedGreeting = true`)! Smoothly rolls back to its patrol loop when dismissed.
   */
  public syncRobots(
    robots: Partial<Record<PlanetId, DeployedRobotState>> | undefined,
    stationLocations: Partial<Record<PlanetId, StationLocation>> | undefined,
    robotCall: RobotCallState | null | undefined,
    eva: EvaState,
    elapsedTime: number,
    dt: number
  ): void {
    const activeIds = new Set<PlanetId>();
    if (robots) {
      for (const id of PLANET_ORDER) {
        if (robots[id]) {
          activeIds.add(id);
        }
      }
    }

    // Remove & dispose rovers that were deleted or reset
    for (const [id, entry] of this.rovers.entries()) {
      if (!activeIds.has(id)) {
        this.group.remove(entry.model.group);
        entry.model.dispose();
        this.rovers.delete(id);
      }
    }

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    for (const id of activeIds) {
      let entry = this.rovers.get(id);
      if (!entry) {
        const model = new RoverModel(id);
        this.group.add(model.group);
        entry = {
          model,
          phaseOffset: PLANET_ORDER.indexOf(id) * 1.15,
          patrolClock: PLANET_ORDER.indexOf(id) * 2.4,
          initialized: false,
          currentPos: new THREE.Vector3(),
          currentFwd: new THREE.Vector3(0, 0, 1),
        };
        this.rovers.set(id, entry);
      }

      const cfg = PLANETS[id];
      this.tmpPlanetPos.set(cfg.position.x, cfg.position.y, cfg.position.z);
      const customLoc = stationLocations?.[id];

      // Station center anchor & canonical local tangent basis (east, north)
      if (customLoc) {
        this.tmpAnchor.set(customLoc.position.x, customLoc.position.y, customLoc.position.z);
        this.tmpNormal.set(customLoc.normal.x, customLoc.normal.y, customLoc.normal.z).normalize();
      } else {
        this.tmpAnchor.set(cfg.position.x, cfg.position.y + cfg.radius, cfg.position.z);
        this.tmpNormal.set(0, 1, 0);
      }

      if (Math.abs(this.tmpNormal.z) < 0.92) {
        this.tmpRoverRef.set(0, 0, -1);
      } else {
        this.tmpRoverRef.set(0, 1, 0);
      }
      this.tmpRoverEast.crossVectors(this.tmpRoverRef, this.tmpNormal).normalize();
      this.tmpRoverNorth.crossVectors(this.tmpNormal, this.tmpRoverEast).normalize();

      const evalLoop = (ang: number, out: THREE.Vector3) => {
        const r = 16.5 + 4.8 * Math.sin(2.0 * ang);
        const ex = Math.cos(ang) * r;
        const nz = Math.sin(ang) * r;
        out
          .copy(this.tmpAnchor)
          .addScaledVector(this.tmpRoverEast, ex)
          .addScaledVector(this.tmpRoverNorth, nz);
        // Project loop point cleanly onto exact planet sphere surface
        this.tmpWind.copy(out).sub(this.tmpPlanetPos).normalize();
        out.copy(this.tmpPlanetPos).addScaledVector(this.tmpWind, cfg.radius);
      };

      if (!entry.initialized) {
        evalLoop(entry.patrolClock, entry.currentPos);
        evalLoop(entry.patrolClock + 0.03, this.tmpRoverFwd);
        entry.currentFwd.copy(this.tmpRoverFwd).sub(entry.currentPos).normalize();
        entry.initialized = true;
      }

      const isCalledHere = Boolean(robotCall && robotCall.active && robotCall.planetId === id && eva.active);

      let isScanning = false;
      let excitedGreeting = false;
      let moveSpeed = 0;

      if (isCalledHere) {
        // Compute target stopping spot 2.6 m in front of the astronaut along rover's approach vector
        this.tmpVel.set(eva.position.x, eva.position.y, eva.position.z);
        this.tmpRoverPos.copy(entry.currentPos).sub(this.tmpVel);
        // Project approach vector tangent to planet at astronaut position
        this.tmpNormal.copy(this.tmpVel).sub(this.tmpPlanetPos).normalize();
        this.tmpRoverPos.addScaledVector(this.tmpNormal, -this.tmpRoverPos.dot(this.tmpNormal));
        if (this.tmpRoverPos.lengthSq() < 1e-4) {
          this.tmpRoverPos.copy(this.tmpRoverEast);
        } else {
          this.tmpRoverPos.normalize();
        }
        // Target spot = astronaut + approachDir * 2.6 m projected onto planet surface
        this.tmpRoverPos.multiplyScalar(2.6).add(this.tmpVel);
        this.tmpWind.copy(this.tmpRoverPos).sub(this.tmpPlanetPos).normalize();
        this.tmpRoverPos.copy(this.tmpPlanetPos).addScaledVector(this.tmpWind, cfg.radius);

        // Travel vector from rover's currentPos toward stopping spot
        this.tmpRoverFwd.copy(this.tmpRoverPos).sub(entry.currentPos);
        const distToStop = this.tmpRoverFwd.length();

        if (distToStop > 0.45) {
          const step = Math.min(distToStop, 6.5 * safeDt);
          this.tmpRoverFwd.divideScalar(distToStop);
          entry.currentPos.addScaledVector(this.tmpRoverFwd, step);
          // Re-project onto exact curved planet surface
          this.tmpNormal.copy(entry.currentPos).sub(this.tmpPlanetPos).normalize();
          entry.currentPos.copy(this.tmpPlanetPos).addScaledVector(this.tmpNormal, cfg.radius);

          entry.currentFwd.lerp(this.tmpRoverFwd, 1 - Math.exp(-safeDt * 10)).normalize();
          moveSpeed = 6.5;
        } else {
          // Arrived! Halt cleanly, pivot to face directly toward astronaut, and greet joyfully!
          this.tmpRoverFwd.copy(this.tmpVel).sub(entry.currentPos);
          this.tmpNormal.copy(entry.currentPos).sub(this.tmpPlanetPos).normalize();
          this.tmpRoverFwd.addScaledVector(this.tmpNormal, -this.tmpRoverFwd.dot(this.tmpNormal));
          if (this.tmpRoverFwd.lengthSq() > 1e-5) {
            this.tmpRoverFwd.normalize();
            entry.currentFwd.lerp(this.tmpRoverFwd, 1 - Math.exp(-safeDt * 9)).normalize();
          }
          moveSpeed = 0;
          excitedGreeting = true;
        }
      } else {
        // Normal patrol mode: alternate 7.0s rolling exploration with 3.5s curious scan pauses
        const cycle = (elapsedTime + entry.phaseOffset * 2.1) % 10.5;
        const cycleScan = cycle >= 7.0;
        let speedFactor = 0;
        if (!cycleScan) {
          const rampUp = THREE.MathUtils.smoothstep(cycle, 0.0, 0.65);
          const rampDown = THREE.MathUtils.smoothstep(7.0 - cycle, 0.0, 0.65);
          speedFactor = rampUp * rampDown;
        }

        const angularRate = 0.185;
        entry.patrolClock += safeDt * angularRate * speedFactor;

        evalLoop(entry.patrolClock, this.tmpRoverPos);
        const distToPatrol = entry.currentPos.distanceTo(this.tmpRoverPos);

        if (distToPatrol > 1.2) {
          // Smoothly roll back toward station patrol loop (e.g., after returning from a player call!)
          this.tmpRoverFwd.copy(this.tmpRoverPos).sub(entry.currentPos).divideScalar(distToPatrol);
          const step = Math.min(distToPatrol, 5.2 * safeDt);
          entry.currentPos.addScaledVector(this.tmpRoverFwd, step);
          this.tmpNormal.copy(entry.currentPos).sub(this.tmpPlanetPos).normalize();
          entry.currentPos.copy(this.tmpPlanetPos).addScaledVector(this.tmpNormal, cfg.radius);
          entry.currentFwd.lerp(this.tmpRoverFwd, 1 - Math.exp(-safeDt * 8)).normalize();
          moveSpeed = 5.2;
          isScanning = false;
        } else {
          entry.currentPos.copy(this.tmpRoverPos);
          evalLoop(entry.patrolClock + 0.03, this.tmpRoverFwd);
          this.tmpRoverFwd.sub(entry.currentPos);
          if (this.tmpRoverFwd.lengthSq() > 1e-6) {
            this.tmpRoverFwd.normalize();
            entry.currentFwd.lerp(this.tmpRoverFwd, 1 - Math.exp(-safeDt * 10)).normalize();
          }
          isScanning = cycleScan;
          moveSpeed = speedFactor * 3.0;
        }
      }

      // Build exact surface-hugging orthonormal frame on planet sphere
      this.tmpNormal.copy(entry.currentPos).sub(this.tmpPlanetPos).normalize();
      this.tmpRoverFwd
        .copy(entry.currentFwd)
        .addScaledVector(this.tmpNormal, -entry.currentFwd.dot(this.tmpNormal));
      if (this.tmpRoverFwd.lengthSq() > 1e-6) {
        this.tmpRoverFwd.normalize();
      } else {
        this.tmpRoverFwd.copy(this.tmpRoverEast);
      }

      this.tmpRoverBasisX.crossVectors(this.tmpNormal, this.tmpRoverFwd).normalize();
      this.tmpRoverMat.makeBasis(this.tmpRoverBasisX, this.tmpNormal, this.tmpRoverFwd);

      entry.model.group.position.copy(entry.currentPos);
      entry.model.group.quaternion.setFromRotationMatrix(this.tmpRoverMat);
      entry.model.update(safeDt, elapsedTime + entry.phaseOffset, isScanning, moveSpeed, excitedGreeting);
    }
  }

  public update(
    ship: ShipPhysicsState,
    eva: EvaState,
    outposts: PlanetId[],
    crystals: CrystalNode[],
    elapsedTime: number,
    dt: number,
    activeConstruction?: StationConstructionState | null,
    stationLocations?: Partial<Record<PlanetId, StationLocation>>,
    robots?: Partial<Record<PlanetId, DeployedRobotState>>,
    robotCall?: RobotCallState | null,
    lastToyEvent?: ToyInteractionEvent | null
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    // Animate star twinkle & sun corona
    this.starMat.uniforms.uTime.value = elapsedTime;
    this.sunCoronaMat.uniforms.uTime.value = elapsedTime;
    this.sunTexture.offset.x = (elapsedTime * 0.008) % 1;
    this.sunMesh.rotation.y = elapsedTime * 0.02;

    // Pulse Earth gantry beacon & sweep tracking radar dish
    const beaconPulse = 0.55 + 0.45 * Math.sin(elapsedTime * 4.5);
    this.earthBeaconMat.color.setRGB(1.0 * beaconPulse, 0.36 * beaconPulse, 0.14 * beaconPulse);
    this.earthRadarDish.rotation.y = Math.sin(elapsedTime * 0.45) * 0.85;

    // Rotate concentric global cloud shells & drift 3D volumetric cloud decks smoothly
    for (const entry of this.planetEntries.values()) {
      for (const shell of entry.cloudShells) {
        shell.mesh.rotation.y += shell.speed * safeDt;
      }
      if (entry.cloudDeck3D && entry.cloudDeck3D.group.visible) {
        entry.cloudDeck3D.group.rotation.y += entry.cloudDeck3D.driftSpeed * safeDt;
      }
    }

    // Sync bespoke planet stations (custom built locations) & animate their dishes/rings/beacons
    this.syncOutposts(outposts, stationLocations);
    for (const station of this.outposts.values()) {
      if (station.group.visible) {
        station.update(elapsedTime, safeDt);
      }
    }

    // Sync deployed WALL-E style planet explorer robots (patrolling & Call-to-Astronaut)
    this.syncRobots(robots, stationLocations, robotCall, eva, elapsedTime, safeDt);

    // Sync robot-built planet attractions, mini holographic blueprints & laser/bounce/firework VFX
    this.toysManager.sync(robots, stationLocations, lastToyEvent, elapsedTime, safeDt);

    // Sync live 4-stage autonomous drone construction site
    this.syncConstruction(activeConstruction ?? null, elapsedTime, safeDt);

    this.syncCrystals(crystals, elapsedTime);

    if (eva.flagPlanted && eva.planetId && eva.flagPosition && eva.flagNormal) {
      this.syncFlags(eva.planetId, eva.flagPosition, eva.flagNormal);
    }

    for (const flag of this.flagMap.values()) {
      flag.cloth.rotation.y = Math.sin(elapsedTime * 3.1) * 0.12;
    }

    this.updateWeather(ship, eva, safeDt, elapsedTime);
    this.updateLocalDetailPatch(ship, eva);
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        obj.dispose();
      }
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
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

  public dispose(): void {
    this.disposeConstructionRig();
    this.toysManager.dispose();
    for (const entry of this.rovers.values()) {
      this.group.remove(entry.model.group);
      entry.model.dispose();
    }
    this.rovers.clear();

    this.disposeObjectTree(this.group);
    this.skyTexture.dispose();
    this.sunTexture.dispose();
    this.saturnTextures.planetMap.dispose();
    this.saturnTextures.ringMap.dispose();
    this.flagTexture.dispose();
    this.weatherSprite.dispose();

    for (const entry of this.planetEntries.values()) {
      entry.textures.map.dispose();
      entry.textures.bumpMap.dispose();
      entry.textures.emissiveMap?.dispose();
      entry.textures.cloudMap?.dispose();
      if (entry.textures.highCloudMap && entry.textures.highCloudMap !== entry.textures.cloudMap) {
        entry.textures.highCloudMap.dispose();
      }
    }
    this.planetEntries.clear();
    this.outposts.clear();
    this.crystalMap.clear();
    this.flagMap.clear();
  }
}
