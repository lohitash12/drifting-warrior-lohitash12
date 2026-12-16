import type { RenderQualityId } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';
import type { Camera } from '../core/Camera';

export const PARALLAX_FACTORS = {
  SKY_CELESTIAL: 0.05,
  FAR_SILHOUETTE: 0.15,
  MID_ARCH: 0.35,
  NEAR_RUINS: 0.65,
  WORLD: 1.0,
  FOREGROUND_ACCENT: 1.15,
} as const;

export const BAYER_2X2: readonly [
  readonly [number, number],
  readonly [number, number],
] = [
  [0, 2],
  [3, 1],
];

export interface ParallaxPalette {
  regionId: number;
  skyTop: string;
  skyHorizon: string;
  terrainLight: string;
  terrainMid: string;
  terrainShadow: string;
  ancientStone: string;
  ancientAccent: string;
  regimeMetal: string;
  ambientGlow: string;
}

export interface ParallaxLayerSpec {
  layerIndex: number;
  name: string;
  factor: number;
  aerialHorizonTint: number;
}

export const LOW_CROWN_PARALLAX_PALETTE: ParallaxPalette = {
  regionId: 0,
  skyTop: '#2B3359',
  skyHorizon: '#6A7AA6',
  terrainLight: '#A89F91',
  terrainMid: '#7C7267',
  terrainShadow: '#4A433D',
  ancientStone: '#D8C7A8',
  ancientAccent: '#5CA4A9',
  regimeMetal: '#4F5D75',
  ambientGlow: '#F2CC8F',
};

export const PARALLAX_LAYER_SPECS: readonly ParallaxLayerSpec[] = [
  { layerIndex: 0, name: 'Sky & Celestial', factor: PARALLAX_FACTORS.SKY_CELESTIAL, aerialHorizonTint: 0 },
  { layerIndex: 1, name: 'Far Horizon Silhouettes', factor: PARALLAX_FACTORS.FAR_SILHOUETTE, aerialHorizonTint: 0.45 },
  { layerIndex: 2, name: 'Mid-Far Architecture', factor: PARALLAX_FACTORS.MID_ARCH, aerialHorizonTint: 0.25 },
  { layerIndex: 3, name: 'Near-Background Ruins', factor: PARALLAX_FACTORS.NEAR_RUINS, aerialHorizonTint: 0.08 },
  { layerIndex: 4, name: 'Gameplay World', factor: PARALLAX_FACTORS.WORLD, aerialHorizonTint: 0 },
];

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgb(hex: string): RgbColor {
  const cleaned = hex.startsWith('#') ? hex.slice(1) : hex;
  if (cleaned.length !== 6) {
    return { r: 43, g: 51, b: 89 };
  }
  const num = Number.parseInt(cleaned, 16);
  if (!Number.isFinite(num)) {
    return { r: 43, g: 51, b: 89 };
  }
  return {
    r: (num >> 16) & 0xff,
    g: (num >> 8) & 0xff,
    b: num & 0xff,
  };
}

function toHexByte(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
}

export function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const t = clamp(Number.isFinite(ratioB) ? ratioB : 0, 0, 1);
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const r = a.r + (b.r - a.r) * t;
  const g = a.g + (b.g - a.g) * t;
  const bl = a.b + (b.b - a.b) * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(bl)}`;
}

export function computeParallaxOffsetX(
  cameraX: number,
  factor: number,
  spanWidth: number
): number {
  const safeSpan = Math.max(1, spanWidth);
  const raw = (Number.isFinite(cameraX) ? cameraX : 0) * factor;
  const wrapped = ((raw % safeSpan) + safeSpan) % safeSpan;
  return Math.round(wrapped);
}

export function computeParallaxOffsetY(
  cameraY: number,
  factor: number,
  maxShiftY: number,
  referenceY = 180
): number {
  const safeY = Number.isFinite(cameraY) ? cameraY : referenceY;
  const shift = (referenceY - safeY) * factor * 0.25;
  return Math.round(clamp(shift, -maxShiftY, maxShiftY));
}

function createOffscreen(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function bakeSkyCanvas(
  width: number,
  height: number,
  palette: ParallaxPalette
): HTMLCanvasElement | null {
  const target = createOffscreen(width, height);
  if (!target) {
    return null;
  }
  const { canvas, ctx } = target;
  const horizonY = Math.floor(height * 0.76);
  const stops = [
    palette.skyTop,
    mixHexColors(palette.skyTop, palette.skyHorizon, 0.22),
    mixHexColors(palette.skyTop, palette.skyHorizon, 0.48),
    mixHexColors(palette.skyTop, palette.skyHorizon, 0.74),
    palette.skyHorizon,
  ];
  const stopRgb = stops.map(hexToRgb);
  const img = ctx.createImageData(width, horizonY);
  const data = img.data;
  const bandSpan = horizonY / (stops.length - 1);

  for (let y = 0; y < horizonY; y += 1) {
    const exactBand = y / Math.max(1, bandSpan);
    const idxA = Math.min(stops.length - 2, Math.floor(exactBand));
    const frac = exactBand - idxA;
    const cA = stopRgb[idxA];
    const cB = stopRgb[idxA + 1];
    const bayerRow = BAYER_2X2[y & 1];

    for (let x = 0; x < width; x += 1) {
      const threshold = (bayerRow[x & 1] + 0.5) / 4;
      const chosen = frac > threshold ? cB : cA;
      const offset = (y * width + x) * 4;
      data[offset] = chosen.r;
      data[offset + 1] = chosen.g;
      data[offset + 2] = chosen.b;
      data[offset + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const mistTop = mixHexColors(palette.skyHorizon, palette.regimeMetal, 0.35);
  const mistMid = mixHexColors(palette.skyTop, '#1A1E33', 0.3);
  const mistDeep = '#1D223D';
  ctx.fillStyle = mistTop;
  ctx.fillRect(0, horizonY, width, 24);
  ctx.fillStyle = mistMid;
  ctx.fillRect(0, horizonY + 24, width, 30);
  ctx.fillStyle = mistDeep;
  ctx.fillRect(0, horizonY + 54, width, Math.max(1, height - horizonY - 54));
  return canvas;
}

function bakeCelestialCanvas(
  width: number,
  height: number,
  palette: ParallaxPalette
): HTMLCanvasElement | null {
  const target = createOffscreen(width, height);
  if (!target) {
    return null;
  }
  const { canvas, ctx } = target;
  let seed = 295150;
  const nextRand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const starTones = ['#E8E2D4', '#9AD1C8', palette.ambientGlow];
  for (let i = 0; i < 48; i += 1) {
    const sx = Math.floor(nextRand() * width);
    const sy = Math.floor(nextRand() * (height - 40));
    ctx.fillStyle = starTones[i % starTones.length];
    ctx.fillRect(sx, sy, 1, 1);
  }

  const moonX = Math.floor(width * 0.78);
  const moonY = 56;
  const haloColor = mixHexColors(palette.skyTop, palette.ambientGlow, 0.25);
  ctx.fillStyle = haloColor;
  for (let dy = -13; dy <= 13; dy += 1) {
    for (let dx = -13; dx <= 13; dx += 1) {
      const distSq = dx * dx + dy * dy;
      if (distSq <= 169 && distSq > 81 && ((dx + dy) & 1) === 0) {
        ctx.fillRect(moonX + dx, moonY + dy, 1, 1);
      }
    }
  }
  ctx.fillStyle = palette.ancientStone;
  for (let dy = -9; dy <= 9; dy += 1) {
    for (let dx = -9; dx <= 9; dx += 1) {
      if (dx * dx + dy * dy <= 81) {
        ctx.fillRect(moonX + dx, moonY + dy, 1, 1);
      }
    }
  }
  ctx.fillStyle = palette.ambientGlow;
  for (let dy = -7; dy <= 6; dy += 1) {
    for (let dx = -7; dx <= 5; dx += 1) {
      if (dx * dx + dy * dy <= 49) {
        ctx.fillRect(moonX + dx, moonY + dy, 1, 1);
      }
    }
  }
  return canvas;
}

function bakeFarSilhouetteCanvas(
  width: number,
  height: number,
  palette: ParallaxPalette
): HTMLCanvasElement | null {
  const target = createOffscreen(width, height);
  if (!target) {
    return null;
  }
  const { canvas, ctx } = target;
  const ridgeTone = mixHexColors('#343D60', palette.skyHorizon, 0.45);
  const ridgeHi = mixHexColors(palette.ancientStone, palette.skyHorizon, 0.55);

  for (let x = 0; x < width; x += 2) {
    const waveA = Math.sin((x / width) * Math.PI * 2 * 2) * 26;
    const waveB = Math.cos((x / width) * Math.PI * 2 * 3 + 0.8) * 14;
    const spire = (x % 160 >= 58 && x % 160 <= 74) ? 26 : 0;
    const topY = Math.round(78 - waveA - waveB - spire);
    ctx.fillStyle = ridgeTone;
    ctx.fillRect(x, topY, 2, height - topY);
    ctx.fillStyle = ridgeHi;
    ctx.fillRect(x, topY, 2, 1);
  }
  return canvas;
}

function bakeMidArchitectureCanvas(
  width: number,
  height: number,
  palette: ParallaxPalette
): HTMLCanvasElement | null {
  const target = createOffscreen(width, height);
  if (!target) {
    return null;
  }
  const { canvas, ctx } = target;
  const baseColor = mixHexColors(palette.regimeMetal, palette.skyHorizon, 0.25);
  const stoneTrim = mixHexColors(palette.ancientStone, palette.skyHorizon, 0.25);
  const shadowBand = mixHexColors('#252B47', palette.skyHorizon, 0.25);

  const deckY = 122;
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, deckY, width, height - deckY);
  ctx.fillStyle = stoneTrim;
  ctx.fillRect(0, deckY, width, 2);

  for (let px = 0; px < width; px += 64) {
    ctx.fillStyle = shadowBand;
    ctx.fillRect(px + 14, deckY + 12, 36, 48);
    ctx.fillStyle = baseColor;
    ctx.fillRect(px + 16, deckY + 14, 32, 44);
    ctx.fillStyle = shadowBand;
    ctx.fillRect(px + 22, deckY + 20, 20, 38);
  }

  const towers = [42, 196, 368, 520];
  for (let i = 0; i < towers.length; i += 1) {
    const tx = towers[i];
    const th = i % 2 === 0 ? 74 : 56;
    const tw = i % 2 === 0 ? 34 : 44;
    const ty = deckY - th;
    ctx.fillStyle = baseColor;
    ctx.fillRect(tx, ty, tw, th);
    ctx.fillStyle = stoneTrim;
    ctx.fillRect(tx, ty, tw, 2);
    ctx.fillRect(tx + 2, ty - 6, tw - 4, 6);
    ctx.fillStyle = palette.ambientGlow;
    ctx.fillRect(tx + 8, ty + 14, 4, 6);
    ctx.fillRect(tx + tw - 12, ty + 14, 4, 6);
  }
  return canvas;
}

function bakeNearRuinsCanvas(
  width: number,
  height: number,
  palette: ParallaxPalette
): HTMLCanvasElement | null {
  const target = createOffscreen(width, height);
  if (!target) {
    return null;
  }
  const { canvas, ctx } = target;
  const wallShadow = mixHexColors(palette.terrainShadow, palette.skyHorizon, 0.08);
  const wallMid = mixHexColors(palette.terrainMid, palette.skyHorizon, 0.08);
  const parapetTop = palette.ancientStone;
  const mossAccent = palette.ancientAccent;

  const baseLine = 148;
  ctx.fillStyle = wallShadow;
  ctx.fillRect(0, baseLine, width, height - baseLine);
  ctx.fillStyle = wallMid;
  ctx.fillRect(0, baseLine, width, 12);
  ctx.fillStyle = parapetTop;
  ctx.fillRect(0, baseLine, width, 2);

  for (let rx = 18; rx < width; rx += 128) {
    ctx.fillStyle = wallMid;
    ctx.fillRect(rx, baseLine - 28, 22, 28);
    ctx.fillStyle = parapetTop;
    ctx.fillRect(rx - 2, baseLine - 30, 26, 3);
    ctx.fillStyle = palette.regimeMetal;
    ctx.fillRect(rx + 2, baseLine - 18, 18, 6);
    ctx.fillStyle = mossAccent;
    ctx.fillRect(rx + 6, baseLine - 10, 10, 4);
    ctx.fillRect(rx + 48, baseLine + 2, 16, 4);
  }
  return canvas;
}

function drawWrappedTile(
  ctx: CanvasRenderingContext2D,
  tile: HTMLCanvasElement,
  offsetX: number,
  y: number
): void {
  const drawX = offsetX === 0 ? 0 : -offsetX;
  ctx.drawImage(tile, drawX, y);
  if (drawX < 0) {
    ctx.drawImage(tile, drawX + tile.width, y);
  }
}

export class ParallaxRenderer {
  private readonly width: number;
  private readonly height: number;
  private palette: ParallaxPalette;
  private skyCanvas: HTMLCanvasElement | null = null;
  private celestialCanvas: HTMLCanvasElement | null = null;
  private farCanvas: HTMLCanvasElement | null = null;
  private midCanvas: HTMLCanvasElement | null = null;
  private nearCanvas: HTMLCanvasElement | null = null;

  public constructor(
    palette: ParallaxPalette = LOW_CROWN_PARALLAX_PALETTE,
    width: number = ENGINE_CONSTANTS.VIRTUAL_WIDTH,
    height: number = ENGINE_CONSTANTS.VIRTUAL_HEIGHT
  ) {
    this.palette = { ...palette };
    this.width = width;
    this.height = height;
    this.rebuildLayers();
  }

  public setPalette(palette: ParallaxPalette): void {
    if (this.palette.regionId === palette.regionId && this.palette.skyTop === palette.skyTop) {
      return;
    }
    this.palette = { ...palette };
    this.rebuildLayers();
  }

  public getPalette(): ParallaxPalette {
    return { ...this.palette };
  }

  public getLayerSpecs(): readonly ParallaxLayerSpec[] {
    return PARALLAX_LAYER_SPECS;
  }

  public renderBackground(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    quality: RenderQualityId,
    tickCount: number
  ): void {
    ctx.imageSmoothingEnabled = false;
    const center = camera.getDrawCenter();

    if (this.skyCanvas) {
      ctx.drawImage(this.skyCanvas, 0, 0);
    } else {
      ctx.fillStyle = this.palette.skyTop;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (quality === 'LowRender') {
      if (this.midCanvas) {
        const midX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.MID_ARCH, this.width);
        drawWrappedTile(ctx, this.midCanvas, midX, 146);
      }
      return;
    }

    if (this.celestialCanvas) {
      const skyX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.SKY_CELESTIAL, this.width);
      const skyY = computeParallaxOffsetY(center.y, PARALLAX_FACTORS.SKY_CELESTIAL, 8);
      drawWrappedTile(ctx, this.celestialCanvas, skyX, skyY);
    }

    if (quality === 'High') {
      const starPulse = Math.floor(tickCount / 28) % 3;
      const twinkleX = (118 - computeParallaxOffsetX(center.x, PARALLAX_FACTORS.SKY_CELESTIAL, this.width) + this.width) % this.width;
      ctx.fillStyle = this.palette.ambientGlow;
      if (starPulse === 1) {
        ctx.fillRect(twinkleX - 1, 44, 3, 1);
        ctx.fillRect(twinkleX, 43, 1, 3);
      } else {
        ctx.fillRect(twinkleX, 44, 1, 1);
      }
    }

    if (this.farCanvas) {
      const farX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.FAR_SILHOUETTE, this.width);
      const farY = 152 + computeParallaxOffsetY(center.y, PARALLAX_FACTORS.FAR_SILHOUETTE, 12);
      drawWrappedTile(ctx, this.farCanvas, farX, farY);
    }

    if (this.midCanvas) {
      const midX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.MID_ARCH, this.width);
      const midY = 166 + computeParallaxOffsetY(center.y, PARALLAX_FACTORS.MID_ARCH, 18);
      drawWrappedTile(ctx, this.midCanvas, midX, midY);
    }

    if (this.nearCanvas) {
      const nearX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.NEAR_RUINS, this.width);
      const nearY = 182 + computeParallaxOffsetY(center.y, PARALLAX_FACTORS.NEAR_RUINS, 24);
      drawWrappedTile(ctx, this.nearCanvas, nearX, nearY);
    }
  }

  public renderForegroundAccents(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    quality: RenderQualityId
  ): void {
    if (quality !== 'High') {
      return;
    }
    const center = camera.getDrawCenter();
    const offsetX = computeParallaxOffsetX(center.x, PARALLAX_FACTORS.FOREGROUND_ACCENT, 320);
    ctx.save();
    ctx.fillStyle = mixHexColors(this.palette.terrainShadow, '#14182B', 0.55);
    ctx.globalAlpha = 0.28;
    for (let x = -offsetX; x < this.width; x += 320) {
      ctx.fillRect(x + 28, 0, 12, this.height);
      ctx.fillRect(x + 40, 0, 2, this.height);
    }
    ctx.restore();
  }

  private rebuildLayers(): void {
    this.skyCanvas = bakeSkyCanvas(this.width, this.height, this.palette);
    this.celestialCanvas = bakeCelestialCanvas(this.width, 220, this.palette);
    this.farCanvas = bakeFarSilhouetteCanvas(this.width, 220, this.palette);
    this.midCanvas = bakeMidArchitectureCanvas(this.width, 218, this.palette);
    this.nearCanvas = bakeNearRuinsCanvas(this.width, 206, this.palette);
  }
}
