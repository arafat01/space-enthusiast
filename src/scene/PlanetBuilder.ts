import * as THREE from 'three';
import { PLANETS, PLANET_ORDER, RESOURCE_META, SATURN_BACKDROP, SUN_CONFIG } from '../data/planets';
import type { CrystalNode, EvaState, PlanetConfig, PlanetId, ShipPhysicsState, Vec3Tuple } from '../types/game';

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
  const w = 1024;
  const h = 512;
  const [canvas, ctx] = createCanvas(w, h);

  // Deep space navy base (#0B1020)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070B18');
  bg.addColorStop(0.5, '#0B1020');
  bg.addColorStop(1, '#060A15');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(4207);

  // Subtle diagonal Milky Way cosmic dust band
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 65; i++) {
    const t = i / 65;
    const x = t * w;
    const y = h * 0.5 + Math.sin(t * Math.PI * 2 + 0.6) * h * 0.22 + (rand() - 0.5) * 70;
    const rad = 55 + rand() * 115;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, rad);
    const palettePick = i % 3;
    if (palettePick === 0) {
      grad.addColorStop(0, 'rgba(56, 108, 178, 0.085)');
      grad.addColorStop(0.5, 'rgba(34, 60, 118, 0.035)');
      grad.addColorStop(1, 'rgba(11, 16, 32, 0)');
    } else if (palettePick === 1) {
      grad.addColorStop(0, 'rgba(44, 198, 224, 0.055)');
      grad.addColorStop(0.5, 'rgba(30, 72, 112, 0.025)');
      grad.addColorStop(1, 'rgba(11, 16, 32, 0)');
    } else {
      grad.addColorStop(0, 'rgba(165, 105, 175, 0.055)');
      grad.addColorStop(0.5, 'rgba(85, 58, 118, 0.02)');
      grad.addColorStop(1, 'rgba(11, 16, 32, 0)');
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
  // Banded golden-tan Saturn body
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
    const t = x / 511; // 0 = inner, 1 = outer
    let alpha = 0;
    let r = 236;
    let g = 212;
    let b = 165;

    if (t < 0.16) {
      // Translucent C-ring
      alpha = THREE.MathUtils.smoothstep(t, 0.02, 0.12) * 0.32;
      r = 175;
      g = 152;
      b = 122;
    } else if (t < 0.58) {
      // Bright dense creamy B-ring with fine ringlets
      const ringlet = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 78);
      alpha = (0.72 + 0.2 * Math.sin((t - 0.16) * Math.PI * 2.2)) * ringlet;
      r = 245;
      g = 222;
      b = 178;
    } else if (t < 0.65) {
      // Famous Cassini Division gap
      alpha = 0.05;
      r = 90;
      g = 80;
      b = 70;
    } else if (t < 0.94) {
      // Dusty golden A-ring + Encke gap near 0.86
      const encke = Math.abs(t - 0.86) < 0.014 ? 0.15 : 1.0;
      const ringlet = 0.88 + 0.12 * Math.sin(t * 175);
      alpha = 0.56 * encke * ringlet;
      r = 224;
      g = 196;
      b = 150;
    } else {
      // Soft outer F-ring fade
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
}

function generatePlanetTextures(id: PlanetId): PlanetTextureBundle {
  const w = 512;
  const h = 256;
  const [albedoC, albedoCtx] = createCanvas(w, h);
  const [bumpC, bumpCtx] = createCanvas(w, h);

  const albedoImg = albedoCtx.createImageData(w, h);
  const bumpImg = bumpCtx.createImageData(w, h);
  const ad = albedoImg.data;
  const bd = bumpImg.data;

  const setPixel = (idx: number, r: number, g: number, b: number, bumpVal: number) => {
    ad[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
    ad[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
    ad[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
    ad[idx + 3] = 255;

    const bv = THREE.MathUtils.clamp(Math.round(bumpVal), 0, 255);
    bd[idx] = bv;
    bd[idx + 1] = bv;
    bd[idx + 2] = bv;
    bd[idx + 3] = 255;
  };

  if (id === 'earth') {
    const fbm = createTileableNoise(101, 14, 7);
    const detail = createTileableNoise(202, 28, 14);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const lat = Math.abs(v - 0.5) * 2; // 0 equator, 1 pole
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = fbm(u * 1.4, v * 1.4, 4);
        const d = detail(u * 3.0, v * 3.0, 3);
        const elev = n * 0.78 + d * 0.22;
        const idx = (y * w + x) * 4;

        // Keep a nice lush coastal launch plateau right at the +Y north pole (v < 0.085)
        if (v < 0.08) {
          setPixel(idx, 82 + d * 24, 166 + d * 22, 108 + d * 18, 148 + d * 25);
        } else if (v > 0.90 - n * 0.06) {
          // South polar ice cap
          setPixel(idx, 236, 242, 248, 170);
        } else if (elev < 0.48) {
          // Deep ocean -> vibrant turquoise coastal shallows
          const shallow = THREE.MathUtils.smoothstep(elev, 0.36, 0.48);
          setPixel(
            idx,
            THREE.MathUtils.lerp(18, 48, shallow),
            THREE.MathUtils.lerp(72, 164, shallow),
            THREE.MathUtils.lerp(136, 188, shallow),
            92
          );
        } else if (elev < 0.52) {
          // Warm coastal beach
          setPixel(idx, 212, 198, 152, 128);
        } else if (elev < 0.68) {
          // Stylized Pixar lush green & warm ochre biomes
          const arid = THREE.MathUtils.smoothstep(d, 0.52, 0.8) * (1 - lat * 0.7);
          setPixel(
            idx,
            THREE.MathUtils.lerp(66, 186, arid),
            THREE.MathUtils.lerp(156, 154, arid),
            THREE.MathUtils.lerp(94, 96, arid),
            142 + (elev - 0.52) * 260
          );
        } else {
          // Mountain highlands & snow tips
          const peak = THREE.MathUtils.smoothstep(elev, 0.68, 0.84);
          setPixel(
            idx,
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

    // Puffy stylized cloud canopy texture
    const [cCanvas, cCtx] = createCanvas(512, 256);
    const cNoise = createTileableNoise(303, 18, 9);
    const cImg = cCtx.createImageData(512, 256);
    const cd = cImg.data;
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      for (let x = 0; x < 512; x++) {
        const u = x / 512;
        const c = cNoise(u * 2.2, v * 2.2, 4);
        const alpha = THREE.MathUtils.smoothstep(c, 0.53, 0.76) * 225;
        const idx = (y * 512 + x) * 4;
        cd[idx] = 250;
        cd[idx + 1] = 248;
        cd[idx + 2] = 244;
        cd[idx + 3] = Math.round(alpha);
      }
    }
    cCtx.putImageData(cImg, 0, 0);
    const cloudMap = new THREE.CanvasTexture(cCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    return { map, bumpMap, cloudMap };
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
        const idx = (y * w + x) * 4;
        if (isMercury) {
          // Sun-scorched dark charcoal-bronze metallic rock
          setPixel(
            idx,
            THREE.MathUtils.lerp(72, 134, maria),
            THREE.MathUtils.lerp(66, 124, maria),
            THREE.MathUtils.lerp(62, 118, maria),
            110 + maria * 55
          );
        } else {
          // Crisp silvery-slate lunar highlands & maria
          setPixel(
            idx,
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

    // Chunky stylized Outer-Wilds-style craters painted onto both albedo & bump
    const craterCount = isMercury ? 75 : 68;
    for (let i = 0; i < craterCount; i++) {
      const cx = rand() * w;
      const cy = 22 + rand() * (h - 44);
      const r = 4 + Math.pow(rand(), 1.9) * 26;

      // Wrap across seam if near horizontal edge
      const offsets = cx < r ? [0, w] : cx > w - r ? [0, -w] : [0];
      for (const ox of offsets) {
        const px = cx + ox;
        // Bright outer rim
        const rimGrad = albedoCtx.createRadialGradient(px, cy, r * 0.65, px, cy, r * 1.18);
        rimGrad.addColorStop(0, isMercury ? 'rgba(182, 176, 168, 0.42)' : 'rgba(220, 228, 240, 0.45)');
        rimGrad.addColorStop(0.6, 'rgba(150, 155, 165, 0.1)');
        rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
        albedoCtx.fillStyle = rimGrad;
        albedoCtx.beginPath();
        albedoCtx.arc(px, cy, r * 1.18, 0, Math.PI * 2);
        albedoCtx.fill();

        // Dark recessed crater floor
        albedoCtx.fillStyle = isMercury ? 'rgba(38, 34, 32, 0.56)' : 'rgba(66, 74, 88, 0.52)';
        albedoCtx.beginPath();
        albedoCtx.arc(px, cy, r * 0.78, 0, Math.PI * 2);
        albedoCtx.fill();

        // Bump rim + dark depression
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
        const idx = (y * w + x) * 4;

        if (v > 0.93) {
          // Subtle southern CO2 polar cap
          setPixel(idx, 234, 224, 214, 155);
        } else {
          const rust = THREE.MathUtils.clamp(n * 0.8 + canyon * 0.25, 0, 1);
          setPixel(
            idx,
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

    // Mars impact craters & canyon scars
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

    // Swirling dusty terracotta storm veil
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
        dd[idx] = 245;
        dd[idx + 1] = 148;
        dd[idx + 2] = 98;
        dd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(streak, 0.5, 0.82) * 110);
      }
    }
    dCtx.putImageData(dImg, 0, 0);
    const cloudMap = new THREE.CanvasTexture(dCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    return { map, bumpMap, cloudMap };
  }

  if (id === 'venus') {
    const fbm = createTileableNoise(707, 14, 7);
    const fissure = createTileableNoise(708, 22, 11);
    const [emC, emCtx] = createCanvas(w, h);
    const emImg = emCtx.createImageData(w, h);
    const ed = emImg.data;

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const swirl = fbm(u * 1.5 + Math.sin(v * Math.PI * 5) * 0.14, v * 2.4, 4);
        const crack = Math.abs(fissure(u * 3.2, v * 3.2, 3) - 0.5) * 2;
        const vent = 1.0 - THREE.MathUtils.smoothstep(crack, 0.0, 0.09);
        const idx = (y * w + x) * 4;

        setPixel(
          idx,
          THREE.MathUtils.lerp(168, 242, swirl),
          THREE.MathUtils.lerp(104, 186, swirl),
          THREE.MathUtils.lerp(36, 92, swirl),
          115 + swirl * 80 - vent * 50
        );

        // Glowing volcanic magma vents beneath sulfuric clouds
        ed[idx] = Math.round(vent * 255);
        ed[idx + 1] = Math.round(vent * 112);
        ed[idx + 2] = Math.round(vent * 24);
        ed[idx + 3] = 255;
      }
    }
    albedoCtx.putImageData(albedoImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    emCtx.putImageData(emImg, 0, 0);

    // Dense swirling sulfuric cream-gold cloud shell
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
        cd[idx] = 252;
        cd[idx + 1] = 216;
        cd[idx + 2] = 128;
        cd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(band, 0.34, 0.78) * 175);
      }
    }
    cCtx.putImageData(cImg, 0, 0);

    const map = new THREE.CanvasTexture(albedoC);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    const emissiveMap = new THREE.CanvasTexture(emC);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.wrapS = THREE.RepeatWrapping;
    const cloudMap = new THREE.CanvasTexture(cCanvas);
    cloudMap.colorSpace = THREE.SRGBColorSpace;
    cloudMap.wrapS = THREE.RepeatWrapping;

    return { map, bumpMap, emissiveMap, cloudMap };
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
      const idx = (y * w + x) * 4;

      if (lake < 0.34 && v > 0.1) {
        // Dark teal-navy methane lakes
        const depth = THREE.MathUtils.smoothstep(lake, 0.16, 0.34);
        setPixel(
          idx,
          THREE.MathUtils.lerp(24, 54, depth),
          THREE.MathUtils.lerp(48, 76, depth),
          THREE.MathUtils.lerp(56, 72, depth),
          82
        );
      } else {
        // Warm hazy amber-ochre dune land
        setPixel(
          idx,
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

  // Swirling amber methane cloud haze layer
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
      hd[idx] = 246;
      hd[idx + 1] = 166;
      hd[idx + 2] = 68;
      hd[idx + 3] = Math.round(THREE.MathUtils.smoothstep(haz, 0.25, 0.85) * 135);
    }
  }
  hCtx.putImageData(hImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.wrapS = THREE.RepeatWrapping;
  const cloudMap = new THREE.CanvasTexture(hCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  return { map, bumpMap, cloudMap };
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
      uniform vec3 uSunPos;
      void main() {
        // BackSide normal faces inward; rim occurs where dot approaches 0
        float ndv = clamp(dot(-normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, uPower);
        vec3 sunDir = normalize(uSunPos - vWorldPos);
        float dayWrap = smoothstep(-0.35, 0.55, dot(normalize(vWorldNormal), sunDir));
        float lightFactor = mix(0.26, 1.15, dayWrap);
        float alpha = clamp(rim * uIntensity * lightFactor, 0.0, 0.92);
        gl_FragColor = vec4(uColor * (1.1 + rim * 0.45), alpha);
        #include <logdepthbuf_fragment>
      }
    `,
  });
}

function createEarthSpaceportMesh(): { group: THREE.Group; beaconMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#394356', roughness: 0.78, metalness: 0.2 });
  const padDarkMat = new THREE.MeshStandardMaterial({ color: '#1A2234', roughness: 0.65, metalness: 0.35 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.38, metalness: 0.14 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: COLOR_CERAMIC, roughness: 0.42, metalness: 0.12 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: '#8A98B0', roughness: 0.35, metalness: 0.78 });
  const cyanMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });

  // Broad circular blast pad seated flush onto planet curvature
  const basePad = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.0, 1.4, 24), concreteMat);
  basePad.position.y = -0.58;
  group.add(basePad);

  // Inner dark flame-trench launch ring
  const innerPad = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.5, 0.25, 24), padDarkMat);
  innerPad.position.y = 0.06;
  group.add(innerPad);

  // Bold international-orange perimeter safety ring
  const safetyRing = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.28, 10, 32), orangeMat);
  safetyRing.rotation.x = Math.PI / 2;
  safetyRing.position.y = 0.14;
  group.add(safetyRing);

  // 4 glowing cyan guidance bollards around launchpad
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.2, 10), ceramicMat);
    bollard.position.set(Math.cos(ang) * 10.2, 0.65, Math.sin(ang) * 10.2);
    group.add(bollard);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), cyanMat);
    lamp.position.set(Math.cos(ang) * 10.2, 1.32, Math.sin(ang) * 10.2);
    group.add(lamp);
  }

  // Iconic Retro-NASA Gantry Tower offset cleanly at x = -7.8
  const gantry = new THREE.Group();
  gantry.position.set(-7.8, 0, 0);
  group.add(gantry);

  // 4 truss vertical columns
  const colGeo = new THREE.CylinderGeometry(0.14, 0.16, 13.6, 8);
  for (const cx of [-0.9, 0.9]) {
    for (const cz of [-0.9, 0.9]) {
      const col = new THREE.Mesh(colGeo, orangeMat);
      col.position.set(cx, 6.8, cz);
      gantry.add(col);
    }
  }

  // Horizontal truss platforms
  const platGeo = new THREE.BoxGeometry(2.15, 0.22, 2.15);
  for (const py of [3.2, 6.8, 10.4, 13.5]) {
    const plat = new THREE.Mesh(platGeo, titaniumMat);
    plat.position.y = py;
    gantry.add(plat);
  }

  // Upper umbilical swing arm extending halfway toward rocket capsule (clears rocket radius)
  const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.34, 0.42), ceramicMat);
  arm.position.set(2.8, 9.6, 0);
  gantry.add(arm);

  // Top lightning mast + pulsing aviation beacon
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 2.2, 8), ceramicMat);
  mast.position.y = 14.6;
  gantry.add(mast);

  const beaconMat = new THREE.MeshBasicMaterial({ color: COLOR_ORANGE });
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), beaconMat);
  beaconOrb.position.y = 15.8;
  gantry.add(beaconOrb);

  return { group, beaconMat };
}

function createOutpostMesh(planetId: PlanetId): { group: THREE.Group; dish: THREE.Object3D } {
  const group = new THREE.Group();

  const padMat = new THREE.MeshStandardMaterial({ color: '#2B3650', roughness: 0.65, metalness: 0.4 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: COLOR_CERAMIC, roughness: 0.38, metalness: 0.14 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: COLOR_ORANGE, roughness: 0.38, metalness: 0.12 });
  const titaniumMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.32, metalness: 0.8 });
  const cyanMat = new THREE.MeshBasicMaterial({ color: COLOR_CYAN });
  const windowMat = new THREE.MeshBasicMaterial({ color: '#FFD27A' });
  const solarMat = new THREE.MeshStandardMaterial({
    color: '#1D4ED8',
    emissive: '#0C2461',
    emissiveIntensity: 0.4,
    roughness: 0.22,
    metalness: 0.72,
  });

  // Circular landing pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 10.5, 1.2, 24), padMat);
  pad.position.y = -0.5;
  group.add(pad);

  // Glowing cyan landing beacon ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.22, 10, 32), cyanMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  group.add(ring);

  // Retro-NASA Habitat Dome offset at x = 10.5 (clear of landing pad center)
  const hab = new THREE.Group();
  hab.position.set(10.5, 0, -2.5);
  group.add(hab);

  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 1.1, 20), titaniumMat);
  domeBase.position.y = 0.45;
  hab.add(domeBase);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    ceramicMat
  );
  dome.position.y = 0.85;
  hab.add(dome);

  const domeStripe = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.14, 8, 24), orangeMat);
  domeStripe.rotation.x = Math.PI / 2;
  domeStripe.position.y = 1.65;
  hab.add(domeStripe);

  // Lit habitat portholes
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), windowMat);
    win.position.set(Math.cos(a) * 3.05, 1.55, Math.sin(a) * 3.05);
    win.lookAt(Math.cos(a) * 6, 1.55, Math.sin(a) * 6);
    hab.add(win);
  }

  // Solar wing panels (or glowing thermal radiator wings on distant Titan)
  const wingMat = planetId === 'titan' ? orangeMat : solarMat;
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 4.2), wingMat);
    wing.position.set(0, 1.8, side * 5.2);
    wing.rotation.z = 0.35;
    hab.add(wing);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2, 8), titaniumMat);
    mast.rotation.x = Math.PI / 2;
    mast.position.set(0, 1.6, side * 3.6);
    hab.add(mast);
  }

  // Rotating communications dish on roof
  const dishPivot = new THREE.Group();
  dishPivot.position.set(0, 4.05, 0);
  hab.add(dishPivot);

  const dishStem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 8), titaniumMat);
  dishPivot.add(dishStem);

  const dishCone = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.38),
    ceramicMat
  );
  dishCone.position.set(0, 0.72, 0.25);
  dishCone.rotation.x = Math.PI * 0.65;
  dishPivot.add(dishCone);

  const dishTip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), cyanMat);
  dishTip.position.set(0, 0.95, 0.78);
  dishPivot.add(dishTip);

  group.visible = false;
  return { group, dish: dishPivot };
}

interface CrystalVisual {
  group: THREE.Group;
  shardsGroup: THREE.Group;
  beaconRing: THREE.Mesh;
  shardMat: THREE.MeshStandardMaterial;
}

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

  // Dark mineral rock pedestal
  const baseMat = new THREE.MeshStandardMaterial({
    color: '#283044',
    roughness: 0.85,
    metalness: 0.18,
  });
  const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 0), baseMat);
  baseRock.scale.set(1.2, 0.45, 1.2);
  baseRock.position.y = 0.14;
  group.add(baseRock);

  const shardsGroup = new THREE.Group();
  group.add(shardsGroup);

  const shardMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.2,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.92,
  });

  // 5 dramatic faceted hexagonal crystal prisms radiating upward
  const shardSpecs: Array<[number, number, number, number, number, number]> = [
    [0, 1.15, 0, 0.28, 2.35, 0.04],
    [0.42, 0.78, 0.25, 0.2, 1.65, 0.34],
    [-0.38, 0.85, 0.28, 0.22, 1.75, -0.32],
    [0.18, 0.68, -0.44, 0.18, 1.45, 0.28],
    [-0.34, 0.62, -0.32, 0.17, 1.32, -0.4],
  ];

  for (let i = 0; i < shardSpecs.length; i++) {
    const [sx, sy, sz, rad, h, tilt] = shardSpecs[i];
    const shard = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), shardMat);
    shard.position.set(sx, sy, sz);
    shard.rotation.z = tilt;
    shard.rotation.x = i % 2 === 0 ? tilt * 0.6 : -tilt * 0.6;
    shardsGroup.add(shard);
  }

  // Rotating holographic beacon ring hovering around crystal cluster
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beaconRing = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.05, 8, 28), ringMat);
  beaconRing.rotation.x = Math.PI / 2;
  beaconRing.position.y = 1.45;
  group.add(beaconRing);

  return { group, shardsGroup, beaconRing, shardMat };
}

function makeFlagTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 160);
  // Deep space navy background
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, 256, 160);

  // Retro-NASA bold diagonal international-orange & ceramic-white stripes
  ctx.fillStyle = COLOR_ORANGE;
  ctx.fillRect(0, 108, 256, 28);
  ctx.fillStyle = COLOR_CERAMIC;
  ctx.fillRect(0, 136, 256, 24);

  // Golden sun emblem & cyan orbital arc
  ctx.beginPath();
  ctx.arc(82, 58, 28, 0, Math.PI * 2);
  ctx.fillStyle = COLOR_GOLD;
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(122, 62, 68, 22, -0.25, 0, Math.PI * 2);
  ctx.strokeStyle = COLOR_CYAN;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Crisp stars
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

  // Ground anchor collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.22, 12), orangeMat);
  collar.position.y = 0.08;
  group.add(collar);

  // Vertical titanium pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 10), titaniumMat);
  pole.position.y = 1.6;
  group.add(pole);

  // Apollo-style horizontal top spreader bar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.75, 8), titaniumMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0.86, 3.12, 0);
  group.add(bar);

  // Golden finial orb on top of pole
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: COLOR_GOLD, metalness: 0.88, roughness: 0.18 })
  );
  finial.position.y = 3.24;
  group.add(finial);

  // Flag cloth anchored along pole edge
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

interface PlanetEntry {
  config: PlanetConfig;
  group: THREE.Group;
  cloudLayer?: THREE.Mesh;
  cloudSpeed: number;
  textures: PlanetTextureBundle;
}

const WEATHER_PARTICLE_COUNT = 360;
const WEATHER_BOX_HALF = 44;

export class SolarSystemWorld {
  public readonly group: THREE.Group;

  private readonly sunMesh: THREE.Mesh;
  private readonly sunTexture: THREE.CanvasTexture;
  private readonly sunCoronaMat: THREE.ShaderMaterial;
  private readonly sunLight: THREE.PointLight;

  private readonly skyTexture: THREE.CanvasTexture;
  private readonly starMat: THREE.ShaderMaterial;
  private readonly saturnTextures: { planetMap: THREE.CanvasTexture; ringMap: THREE.CanvasTexture };

  private readonly planetEntries = new Map<PlanetId, PlanetEntry>();
  private readonly earthBeaconMat: THREE.MeshBasicMaterial;
  private readonly outposts = new Map<PlanetId, { group: THREE.Group; dish: THREE.Object3D }>();

  private readonly crystalMap = new Map<string, CrystalVisual>();
  private readonly flagTexture: THREE.CanvasTexture;
  private readonly flagMap = new Map<PlanetId, FlagVisual>();

  // GPU-friendly local weather particle system
  private readonly weatherPoints: THREE.Points;
  private readonly weatherGeo: THREE.BufferGeometry;
  private readonly weatherMat: THREE.PointsMaterial;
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

  constructor() {
    this.group = new THREE.Group();
    this.flagTexture = makeFlagTexture();

    // =========================================================================
    // 1. MILKY-WAY NEBULA SKY DOME + 4,500-STAR MULTI-TINTED STARFIELD
    // =========================================================================
    this.skyTexture = makeNebulaSkyTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(58000, 32, 20),
      new THREE.MeshBasicMaterial({
        map: this.skyTexture,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    skyDome.renderOrder = -2;
    this.group.add(skyDome);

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
      const r = 46000 + starRand() * 8000;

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
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float glow = pow(1.0 - d, 2.2);
          gl_FragColor = vec4(vColor * (1.2 + glow * 0.4), glow * vTwinkle);
          #include <logdepthbuf_fragment>
        }
      `,
    });

    const starField = new THREE.Points(starGeo, this.starMat);
    starField.frustumCulled = false;
    starField.renderOrder = -1;
    this.group.add(starField);

    // =========================================================================
    // 2. RADIANT SUN AT (0, 0, 0) WITH ANIMATED CORONA HALO & POINT SUNLIGHT
    // =========================================================================
    this.sunTexture = makeSunTexture();
    const sunMat = new THREE.MeshBasicMaterial({
      map: this.sunTexture,
      color: '#FFF4D8',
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
      })
    );
    saturnGroup.add(saturnBody);

    // Custom radial UVs for Saturn rings so our 1D multi-band ring texture maps radially inner->outer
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
      })
    );
    ringMesh.rotation.x = Math.PI / 2;
    saturnGroup.add(ringMesh);

    // =========================================================================
    // 4. ALL 6 SPHERICAL PLANETS + FRESNEL ATMOSPHERES + LAUNCHPADS / OUTPOSTS
    // =========================================================================
    let earthBeaconMatRef: THREE.MeshBasicMaterial | null = null;

    for (const id of PLANET_ORDER) {
      const cfg = PLANETS[id];
      const pGroup = new THREE.Group();
      pGroup.position.set(cfg.position.x, cfg.position.y, cfg.position.z);
      this.group.add(pGroup);

      const textures = generatePlanetTextures(id);

      const surfaceMat = new THREE.MeshStandardMaterial({
        map: textures.map,
        bumpMap: textures.bumpMap,
        bumpScale: id === 'moon' || id === 'mercury' ? 1.8 : 0.9,
        roughness: id === 'earth' ? 0.58 : id === 'titan' ? 0.52 : 0.82,
        metalness: id === 'mercury' ? 0.25 : 0.05,
      });

      if (textures.emissiveMap) {
        surfaceMat.emissiveMap = textures.emissiveMap;
        surfaceMat.emissive = new THREE.Color('#FF6A1A');
        surfaceMat.emissiveIntensity = 1.15;
      }

      const sphere = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius, 72, 54), surfaceMat);
      pGroup.add(sphere);

      // Rotating cloud / dust / haze layer for atmospheric worlds
      let cloudLayer: THREE.Mesh | undefined;
      let cloudSpeed = 0;
      if (textures.cloudMap) {
        const cloudRadius = cfg.radius * (id === 'titan' ? 1.024 : id === 'venus' ? 1.02 : 1.016);
        cloudLayer = new THREE.Mesh(
          new THREE.SphereGeometry(cloudRadius, 48, 36),
          new THREE.MeshStandardMaterial({
            map: textures.cloudMap,
            transparent: true,
            opacity: id === 'venus' ? 0.82 : id === 'titan' ? 0.72 : 0.86,
            depthWrite: false,
            roughness: 0.9,
            metalness: 0.0,
          })
        );
        pGroup.add(cloudLayer);
        cloudSpeed = id === 'venus' ? 0.055 : id === 'mars' ? 0.032 : id === 'titan' ? 0.022 : 0.015;
      }

      // Custom Fresnel Atmospheric Glow Shell (Earth, Mars, Venus, Titan + Golden Solar Rim on Mercury)
      if (id !== 'moon') {
        const atmoScale =
          id === 'venus' ? 1.24 : id === 'titan' ? 1.26 : id === 'earth' ? 1.18 : id === 'mars' ? 1.16 : 1.11;
        const atmoPower = id === 'mercury' ? 4.4 : id === 'venus' || id === 'titan' ? 2.5 : 3.0;
        const atmoIntensity = id === 'mercury' ? 0.65 : id === 'venus' || id === 'titan' ? 1.15 : 1.05;
        const atmoMat = createFresnelAtmosphereMaterial(cfg.atmosphereColor, atmoPower, atmoIntensity);
        const atmoShell = new THREE.Mesh(new THREE.SphereGeometry(cfg.radius * atmoScale, 48, 36), atmoMat);
        pGroup.add(atmoShell);
      }

      this.planetEntries.set(id, {
        config: cfg,
        group: pGroup,
        cloudLayer,
        cloudSpeed,
        textures,
      });

      // Launchpad / Outpost at planet's +Y pole
      if (id === 'earth') {
        const spaceport = createEarthSpaceportMesh();
        spaceport.group.position.set(0, cfg.radius, 0);
        pGroup.add(spaceport.group);
        earthBeaconMatRef = spaceport.beaconMat;
      } else {
        const outpost = createOutpostMesh(id);
        outpost.group.position.set(0, cfg.radius, 0);
        pGroup.add(outpost.group);
        this.outposts.set(id, outpost);
      }
    }

    if (!earthBeaconMatRef) {
      throw new Error('Earth spaceport beacon failed to initialize');
    }
    this.earthBeaconMat = earthBeaconMatRef;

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
    const weatherSprite = new THREE.CanvasTexture(spriteCanvas);

    this.weatherMat = new THREE.PointsMaterial({
      color: '#FF9A5C',
      size: 0.75,
      map: weatherSprite,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.weatherPoints = new THREE.Points(this.weatherGeo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.visible = false;
    this.group.add(this.weatherPoints);
  }

  public syncOutposts(outposts: PlanetId[]): void {
    const activeSet = new Set<PlanetId>(outposts);
    for (const [planetId, entry] of this.outposts.entries()) {
      entry.group.visible = activeSet.has(planetId);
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
      vis.shardMat.emissiveIntensity = 1.15 + 0.35 * Math.sin(elapsedTime * 3.2) + harvest * 2.4;

      vis.beaconRing.rotation.z = elapsedTime * (1.2 + harvest * 5.0);
      vis.beaconRing.position.y = 1.45 + Math.sin(elapsedTime * 2.6) * 0.16;
      const ringScale = 1.0 + harvest * 0.35;
      vis.beaconRing.scale.set(ringScale, ringScale, 1);
    }

    // Remove crystals that no longer exist in state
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

    // Configure weather particle appearance when switching planets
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
            : 0.28;
    this.weatherMat.opacity = baseOpacity * Math.pow(atmoDensity, 0.75);

    // Compute local weather particle drift velocity
    const gustWave = 1.0 + 0.35 * Math.sin(elapsedTime * 1.4);
    if (cfg.weatherType === 'rain') {
      // Titan methane rain falls radially downward toward planet center + mild crosswind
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

      // Wrap smoothly inside local moving volume around player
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

  public update(
    ship: ShipPhysicsState,
    eva: EvaState,
    outposts: PlanetId[],
    crystals: CrystalNode[],
    elapsedTime: number,
    dt: number
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);

    // Animate star twinkle & sun corona
    this.starMat.uniforms.uTime.value = elapsedTime;
    this.sunCoronaMat.uniforms.uTime.value = elapsedTime;
    this.sunTexture.offset.x = (elapsedTime * 0.008) % 1;
    this.sunMesh.rotation.y = elapsedTime * 0.02;

    // Pulse Earth gantry beacon
    const beaconPulse = 0.55 + 0.45 * Math.sin(elapsedTime * 4.5);
    this.earthBeaconMat.color.setRGB(1.0 * beaconPulse, 0.36 * beaconPulse, 0.14 * beaconPulse);

    // Rotate atmospheric cloud/dust layers smoothly (keep solid terrain static for surface anchors!)
    for (const entry of this.planetEntries.values()) {
      if (entry.cloudLayer) {
        entry.cloudLayer.rotation.y += entry.cloudSpeed * safeDt;
      }
    }

    // Spin outpost communications dishes
    for (const outpost of this.outposts.values()) {
      if (outpost.group.visible) {
        outpost.dish.rotation.y = elapsedTime * 0.65;
      }
    }

    // Sync outposts, EVA crystals, and any active EVA planted flag
    this.syncOutposts(outposts);
    this.syncCrystals(crystals, elapsedTime);

    if (eva.flagPlanted && eva.planetId && eva.flagPosition && eva.flagNormal) {
      this.syncFlags(eva.planetId, eva.flagPosition, eva.flagNormal);
    }

    // Gentle wave ripple on planted explorer flags
    for (const flag of this.flagMap.values()) {
      flag.cloth.rotation.y = Math.sin(elapsedTime * 3.1) * 0.12;
    }

    // Update GPU local weather particles around player/ship
    this.updateWeather(ship, eva, safeDt, elapsedTime);
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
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
    this.disposeObjectTree(this.group);
    this.skyTexture.dispose();
    this.sunTexture.dispose();
    this.saturnTextures.planetMap.dispose();
    this.saturnTextures.ringMap.dispose();
    this.flagTexture.dispose();

    for (const entry of this.planetEntries.values()) {
      entry.textures.map.dispose();
      entry.textures.bumpMap.dispose();
      entry.textures.emissiveMap?.dispose();
      entry.textures.cloudMap?.dispose();
    }
    this.planetEntries.clear();
    this.crystalMap.clear();
    this.flagMap.clear();
  }
}
