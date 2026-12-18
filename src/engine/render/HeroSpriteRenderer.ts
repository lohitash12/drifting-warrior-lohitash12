import type { PlayerMovementState } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';

export const HERO_SPRITE_DIMENSIONS = {
  SIZE: ENGINE_CONSTANTS.HERO_SPRITE_SIZE,
  BODY_WIDTH: 20,
  BODY_HEIGHT: 20,
  HAT_WIDTH: 24,
  HAT_HEIGHT: 9,
  NOZZLE_WIDTH: 6,
  NOZZLE_HEIGHT: 5,
  HITBOX_WIDTH: ENGINE_CONSTANTS.HERO_HITBOX_WIDTH,
  HITBOX_HEIGHT: ENGINE_CONSTANTS.HERO_HITBOX_HEIGHT,
} as const;

export const HERO_SPRITE_PALETTE = {
  OUTLINE: '#1A1E33',
  HAT_HIGHLIGHT: '#F2CC8F',
  HAT_MID: '#B88B58',
  HAT_SHADOW: '#735138',
  HAT_BAND: '#5CA4A9',
  HAT_GEM: '#90E0EF',
  BODY_HIGHLIGHT: '#F2E9D8',
  BODY_MID: '#D8C7A8',
  BODY_SHADOW: '#7C7267',
  BODY_DEEP_SHADOW: '#4A433D',
  SCARF_MID: '#E07A5F',
  SCARF_SHADOW: '#9E4738',
  EYE_GLOW: '#FFF3B0',
  NOZZLE_HIGHLIGHT: '#9FB1C8',
  NOZZLE_MID: '#4F5D75',
  NOZZLE_SHADOW: '#2D3548',
} as const;

export type HeroFacing = 1 | -1;

export interface HeroRenderPose {
  x: number;
  y: number;
  facing: HeroFacing;
  state: PlayerMovementState;
  tickCount: number;
}

type PixelGrid = Array<string | null>;

const IDLE_FRAME_COUNT = 4;
const IDLE_TICKS_PER_FRAME = 10;

function setPixel(
  grid: PixelGrid,
  x: number,
  y: number,
  color: string
): void {
  const size = HERO_SPRITE_DIMENSIONS.SIZE;
  if (x < 0 || x >= size || y < 0 || y >= size) {
    return;
  }
  grid[y * size + x] = color;
}

function drawThrusterNozzle(
  grid: PixelGrid,
  leftX: number,
  topY: number,
  pilotBright: boolean
): void {
  const w = HERO_SPRITE_DIMENSIONS.NOZZLE_WIDTH;
  const h = HERO_SPRITE_DIMENSIONS.NOZZLE_HEIGHT;
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      const isCorner =
        (dx === 0 || dx === w - 1) && (dy === 0 || dy === h - 1);
      if (isCorner) {
        continue;
      }
      const isBorder = dx === 0 || dx === w - 1 || dy === 0 || dy === h - 1;
      let color: string = HERO_SPRITE_PALETTE.NOZZLE_MID;
      if (isBorder) {
        color = HERO_SPRITE_PALETTE.OUTLINE;
      } else if (dy === 1) {
        color = HERO_SPRITE_PALETTE.NOZZLE_HIGHLIGHT;
      } else if (dy === h - 2) {
        color = HERO_SPRITE_PALETTE.NOZZLE_SHADOW;
      }
      setPixel(grid, leftX + dx, topY + dy, color);
    }
  }
  const glowColor = pilotBright
    ? HERO_SPRITE_PALETTE.HAT_GEM
    : HERO_SPRITE_PALETTE.HAT_BAND;
  setPixel(grid, leftX + 2, topY + h - 1, glowColor);
  setPixel(grid, leftX + 3, topY + h - 1, glowColor);
}

function drawRoundBody(
  grid: PixelGrid,
  bobY: number
): void {
  const cx = 15.5;
  const cy = 21.5 + bobY * 0.4;
  for (let y = 12; y <= 31; y += 1) {
    for (let x = 6; x <= 25; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq > 96) {
        continue;
      }
      if (distSq > 74 || y === 31) {
        setPixel(grid, x, y, HERO_SPRITE_PALETTE.OUTLINE);
        continue;
      }
      const shadeBias = dx + dy;
      let color: string = HERO_SPRITE_PALETTE.BODY_MID;
      if (shadeBias < -3.5) {
        color = HERO_SPRITE_PALETTE.BODY_HIGHLIGHT;
      } else if (shadeBias > 8.5) {
        color = HERO_SPRITE_PALETTE.BODY_DEEP_SHADOW;
      } else if (shadeBias > 3.8) {
        color = HERO_SPRITE_PALETTE.BODY_SHADOW;
      }
      setPixel(grid, x, y, color);
    }
  }

  const scarfTop = 19 + bobY;
  for (let y = scarfTop; y <= scarfTop + 2; y += 1) {
    for (let x = 8; x <= 23; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > 70) {
        continue;
      }
      const color =
        x >= 18
          ? HERO_SPRITE_PALETTE.SCARF_SHADOW
          : HERO_SPRITE_PALETTE.SCARF_MID;
      setPixel(grid, x, y, color);
    }
  }

  const eyeY = 15 + bobY;
  for (let dy = 0; dy < 2; dy += 1) {
    setPixel(grid, 14, eyeY + dy, HERO_SPRITE_PALETTE.EYE_GLOW);
    setPixel(grid, 15, eyeY + dy, HERO_SPRITE_PALETTE.EYE_GLOW);
    setPixel(grid, 19, eyeY + dy, HERO_SPRITE_PALETTE.EYE_GLOW);
    setPixel(grid, 20, eyeY + dy, HERO_SPRITE_PALETTE.EYE_GLOW);
  }
}

function drawWideHat(grid: PixelGrid, bobY: number): void {
  const topY = 4 + bobY;
  for (let row = 0; row < HERO_SPRITE_DIMENSIONS.HAT_HEIGHT; row += 1) {
    const y = topY + row;
    if (row === 0) {
      for (let x = 11; x <= 20; x += 1) {
        setPixel(grid, x, y, HERO_SPRITE_PALETTE.OUTLINE);
      }
    } else if (row >= 1 && row <= 4) {
      const inset = row === 1 ? 10 : 9;
      const right = 31 - inset;
      setPixel(grid, inset, y, HERO_SPRITE_PALETTE.OUTLINE);
      setPixel(grid, right, y, HERO_SPRITE_PALETTE.OUTLINE);
      for (let x = inset + 1; x < right; x += 1) {
        let color: string = HERO_SPRITE_PALETTE.HAT_MID;
        if (row <= 2 && x <= 14) {
          color = HERO_SPRITE_PALETTE.HAT_HIGHLIGHT;
        } else if (x >= 19) {
          color = HERO_SPRITE_PALETTE.HAT_SHADOW;
        }
        setPixel(grid, x, y, color);
      }
    } else if (row === 5) {
      setPixel(grid, 8, y, HERO_SPRITE_PALETTE.OUTLINE);
      setPixel(grid, 23, y, HERO_SPRITE_PALETTE.OUTLINE);
      for (let x = 9; x <= 22; x += 1) {
        const color =
          x === 15 || x === 16
            ? HERO_SPRITE_PALETTE.HAT_GEM
            : HERO_SPRITE_PALETTE.HAT_BAND;
        setPixel(grid, x, y, color);
      }
    } else if (row === 6 || row === 7) {
      const leftX = 4;
      const rightX = 27;
      setPixel(grid, leftX, y, HERO_SPRITE_PALETTE.OUTLINE);
      setPixel(grid, rightX, y, HERO_SPRITE_PALETTE.OUTLINE);
      for (let x = leftX + 1; x < rightX; x += 1) {
        let color: string = HERO_SPRITE_PALETTE.HAT_MID;
        if (row === 6 && x <= 13) {
          color = HERO_SPRITE_PALETTE.HAT_HIGHLIGHT;
        } else if (row === 7 && x >= 16) {
          color = HERO_SPRITE_PALETTE.HAT_SHADOW;
        }
        setPixel(grid, x, y, color);
      }
    } else if (row === 8) {
      for (let x = 5; x <= 26; x += 1) {
        setPixel(grid, x, y, HERO_SPRITE_PALETTE.OUTLINE);
      }
    }
  }
}

function buildHeroPixelGrid(
  frameIndex: number,
  facing: HeroFacing
): PixelGrid {
  const size = HERO_SPRITE_DIMENSIONS.SIZE;
  const grid: PixelGrid = new Array<string | null>(size * size).fill(null);
  const bobY = frameIndex === 2 ? 1 : 0;
  const pilotBright = frameIndex === 1 || frameIndex === 2;

  drawThrusterNozzle(grid, 2, 23 + bobY, pilotBright);
  drawThrusterNozzle(grid, 24, 23 + bobY, pilotBright);
  drawRoundBody(grid, bobY);
  drawWideHat(grid, bobY);

  if (facing === 1) {
    return grid;
  }
  const mirrored: PixelGrid = new Array<string | null>(size * size).fill(null);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      mirrored[y * size + (size - 1 - x)] = grid[y * size + x];
    }
  }
  return mirrored;
}

function bakeGridToCanvas(grid: PixelGrid): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const size = HERO_SPRITE_DIMENSIONS.SIZE;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const color = grid[y * size + x];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

export class HeroSpriteRenderer {
  private readonly rightFrames: Array<HTMLCanvasElement | null> = [];
  private readonly leftFrames: Array<HTMLCanvasElement | null> = [];
  private readonly paletteUsed: string[];

  public constructor() {
    const toneSet = new Set<string>();
    for (let i = 0; i < IDLE_FRAME_COUNT; i += 1) {
      const rightGrid = buildHeroPixelGrid(i, 1);
      const leftGrid = buildHeroPixelGrid(i, -1);
      for (const hex of rightGrid) {
        if (hex) {
          toneSet.add(hex);
        }
      }
      this.rightFrames.push(bakeGridToCanvas(rightGrid));
      this.leftFrames.push(bakeGridToCanvas(leftGrid));
    }
    this.paletteUsed = Array.from(toneSet);
  }

  public getSpriteSize(): number {
    return HERO_SPRITE_DIMENSIONS.SIZE;
  }

  public getPaletteHexes(): string[] {
    return [...this.paletteUsed];
  }

  public hasPureBlackPixels(): boolean {
    return this.paletteUsed.some((hex) => hex.toUpperCase() === '#000000');
  }

  public getDrawOrigin(hitboxCenterX: number, hitboxCenterY: number): {
    x: number;
    y: number;
  } {
    const halfW = HERO_SPRITE_DIMENSIONS.SIZE * 0.5;
    const halfHitH = HERO_SPRITE_DIMENSIONS.HITBOX_HEIGHT * 0.5;
    return {
      x: Math.round(hitboxCenterX - halfW),
      y: Math.round(hitboxCenterY + halfHitH - HERO_SPRITE_DIMENSIONS.SIZE),
    };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    pose: HeroRenderPose
  ): void {
    const frameIndex =
      Math.floor(Math.max(0, pose.tickCount) / IDLE_TICKS_PER_FRAME) %
      IDLE_FRAME_COUNT;
    const frames = pose.facing === -1 ? this.leftFrames : this.rightFrames;
    const frameCanvas = frames[frameIndex];
    const origin = this.getDrawOrigin(pose.x, pose.y);
    if (frameCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frameCanvas, origin.x, origin.y);
      return;
    }
    ctx.fillStyle = HERO_SPRITE_PALETTE.BODY_MID;
    ctx.fillRect(
      Math.round(pose.x - HERO_SPRITE_DIMENSIONS.HITBOX_WIDTH * 0.5),
      Math.round(pose.y - HERO_SPRITE_DIMENSIONS.HITBOX_HEIGHT * 0.5),
      HERO_SPRITE_DIMENSIONS.HITBOX_WIDTH,
      HERO_SPRITE_DIMENSIONS.HITBOX_HEIGHT
    );
  }
}

export function createHeroSpriteRenderer(): HeroSpriteRenderer {
  return new HeroSpriteRenderer();
}
