import type { PlayerMovementState, RenderQualityId } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';
import type { EngineEventMap, EventBus } from '../core/EventBus';
import type { QaPlayerSnapshot } from '../core/QaBridge';
import {
  HERO_SPRITE_DIMENSIONS,
  HeroSpriteRenderer,
  type HeroFacing,
  type HeroRenderPose,
} from '../render/HeroSpriteRenderer';
import { BAYER_2X2 } from '../render/ParallaxRenderer';

export type FloorPadMaterial = 'ancient_stone' | 'regime_plated_stone';

export type LowCrownTileVariant =
  | 'top_stone'
  | 'top_regime'
  | 'mid_stone'
  | 'mid_regime'
  | 'bottom_stone';

export interface SolidFloorPad {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isSolid: true;
  isOneWay: boolean;
  isAncientProtected: boolean;
  material: FloorPadMaterial;
}

export interface HeroBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface HeroEntityOptions {
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  facing?: HeroFacing;
  grounded?: boolean;
  state?: PlayerMovementState;
  hp?: number;
  maxHp?: number;
  stamina?: number;
  maxStamina?: number;
  isStaminaLocked?: boolean;
  spriteRenderer?: HeroSpriteRenderer;
  bus?: EventBus<EngineEventMap> | null;
}

export const HERO_ENTITY_DEFAULTS = {
  HITBOX_WIDTH: ENGINE_CONSTANTS.HERO_HITBOX_WIDTH,
  HITBOX_HEIGHT: ENGINE_CONSTANTS.HERO_HITBOX_HEIGHT,
  SPRITE_SIZE: HERO_SPRITE_DIMENSIONS.SIZE,
  BASE_MAX_HP: 100,
  BASE_MAX_STAMINA: 100,
  INITIAL_FACING: 1 as HeroFacing,
  INITIAL_STATE: 'GroundIdle' as PlayerMovementState,
} as const;

export const LOW_CROWN_FLOOR_PAD: Readonly<SolidFloorPad> = {
  id: 'low_crown_0a_stone_pad',
  x: 64,
  y: 240,
  width: 512,
  height: 48,
  isSolid: true,
  isOneWay: false,
  isAncientProtected: true,
  material: 'regime_plated_stone',
};

export const LOW_CROWN_FLOOR_PALETTE = {
  OUTLINE: '#1A1E33',
  STONE_HIGHLIGHT: '#D8C7A8',
  STONE_LIGHT: '#A89F91',
  STONE_MID: '#7C7267',
  STONE_SHADOW: '#4A433D',
  ANCIENT_ACCENT: '#5CA4A9',
  REGIME_METAL: '#4F5D75',
  REGIME_HIGHLIGHT: '#9FB1C8',
  REGIME_LED: '#E07A5F',
  AMBER_GLOW: '#F2CC8F',
} as const;

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

export function createLowCrownFloorPad(
  overrides: Partial<Omit<SolidFloorPad, 'isSolid'>> = {}
): SolidFloorPad {
  return {
    id: overrides.id ?? LOW_CROWN_FLOOR_PAD.id,
    x: finiteOr(overrides.x, LOW_CROWN_FLOOR_PAD.x),
    y: finiteOr(overrides.y, LOW_CROWN_FLOOR_PAD.y),
    width: Math.max(
      ENGINE_CONSTANTS.TILE_SIZE,
      finiteOr(overrides.width, LOW_CROWN_FLOOR_PAD.width)
    ),
    height: Math.max(
      ENGINE_CONSTANTS.TILE_SIZE,
      finiteOr(overrides.height, LOW_CROWN_FLOOR_PAD.height)
    ),
    isSolid: true,
    isOneWay: overrides.isOneWay ?? LOW_CROWN_FLOOR_PAD.isOneWay,
    isAncientProtected:
      overrides.isAncientProtected ?? LOW_CROWN_FLOOR_PAD.isAncientProtected,
    material: overrides.material ?? LOW_CROWN_FLOOR_PAD.material,
  };
}

function createOffscreenCanvas(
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

function paintAshlarBase(
  ctx: CanvasRenderingContext2D,
  tileSize: number,
  startY: number,
  endY: number,
  rowOffset: number
): void {
  for (let y = startY; y < endY; y += 1) {
    const localRow = y < 10 ? 0 : 1;
    const seamOffset = (localRow + rowOffset) % 2 === 0 ? 0 : 8;
    const bayerRow = BAYER_2X2[y & 1];
    for (let x = 0; x < tileSize; x += 1) {
      const shiftedX = (x + seamOffset) % tileSize;
      let color: string = LOW_CROWN_FLOOR_PALETTE.STONE_MID;
      if (y === 9 || shiftedX === 15) {
        color = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
      } else if (y === startY || y === 10 || shiftedX === 0) {
        color = LOW_CROWN_FLOOR_PALETTE.STONE_LIGHT;
      } else if (y === 8 || y === endY - 1 || shiftedX === 14) {
        color = LOW_CROWN_FLOOR_PALETTE.STONE_SHADOW;
      } else if (bayerRow[x & 1] === 0 && (x + y) % 5 === 0) {
        color = LOW_CROWN_FLOOR_PALETTE.STONE_SHADOW;
      }
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function bakeTileVariant(
  variant: LowCrownTileVariant
): HTMLCanvasElement | null {
  const tileSize = ENGINE_CONSTANTS.TILE_SIZE;
  const offscreen = createOffscreenCanvas(tileSize, tileSize);
  if (!offscreen) {
    return null;
  }
  const { canvas, ctx } = offscreen;

  if (variant === 'top_stone' || variant === 'top_regime') {
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
    ctx.fillRect(0, 0, tileSize, 1);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_HIGHLIGHT;
    ctx.fillRect(0, 1, tileSize, 1);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_LIGHT;
    ctx.fillRect(0, 2, tileSize, 1);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_SHADOW;
    ctx.fillRect(0, 3, tileSize, 1);
    ctx.fillRect(7, 1, 1, 2);
    ctx.fillRect(15, 1, 1, 2);
    paintAshlarBase(ctx, tileSize, 4, tileSize, 0);

    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.ANCIENT_ACCENT;
    ctx.fillRect(2, 2, 3, 1);
    ctx.fillRect(3, 3, 2, 1);
    ctx.fillRect(11, 11, 2, 1);

    if (variant === 'top_regime') {
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
      ctx.fillRect(2, 2, 12, 10);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.REGIME_METAL;
      ctx.fillRect(3, 3, 10, 8);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.REGIME_HIGHLIGHT;
      ctx.fillRect(3, 3, 10, 1);
      ctx.fillRect(4, 4, 1, 1);
      ctx.fillRect(11, 4, 1, 1);
      ctx.fillRect(4, 9, 1, 1);
      ctx.fillRect(11, 9, 1, 1);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.REGIME_LED;
      ctx.fillRect(6, 6, 4, 2);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.AMBER_GLOW;
      ctx.fillRect(7, 6, 2, 1);
    }
    return canvas;
  }

  if (variant === 'mid_stone' || variant === 'mid_regime') {
    paintAshlarBase(ctx, tileSize, 0, tileSize, 1);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_HIGHLIGHT;
    ctx.fillRect(1, 1, 4, 1);
    ctx.fillRect(9, 11, 3, 1);
    if (variant === 'mid_regime') {
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
      ctx.fillRect(3, 1, 10, 14);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.REGIME_METAL;
      ctx.fillRect(4, 2, 8, 12);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.REGIME_HIGHLIGHT;
      ctx.fillRect(5, 3, 1, 1);
      ctx.fillRect(10, 3, 1, 1);
      ctx.fillRect(5, 12, 1, 1);
      ctx.fillRect(10, 12, 1, 1);
      ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.ANCIENT_ACCENT;
      ctx.fillRect(7, 6, 2, 4);
    }
    return canvas;
  }

  paintAshlarBase(ctx, tileSize, 0, tileSize - 2, 0);
  ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_SHADOW;
  ctx.fillRect(0, tileSize - 3, tileSize, 2);
  ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
  ctx.fillRect(0, tileSize - 1, tileSize, 1);
  ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.ANCIENT_ACCENT;
  ctx.fillRect(4, tileSize - 2, 2, 1);
  ctx.fillRect(11, tileSize - 2, 1, 1);
  return canvas;
}

export class LowCrownFloorPadRenderer {
  private readonly tileCanvases = new Map<
    LowCrownTileVariant,
    HTMLCanvasElement | null
  >();
  private readonly padCache = new Map<string, HTMLCanvasElement>();
  private readonly variants: readonly LowCrownTileVariant[] = [
    'top_stone',
    'top_regime',
    'mid_stone',
    'mid_regime',
    'bottom_stone',
  ];

  public constructor() {
    for (const variant of this.variants) {
      this.tileCanvases.set(variant, bakeTileVariant(variant));
    }
  }

  public getTileVariantCount(): number {
    return this.variants.length;
  }

  public getPaletteHexes(): string[] {
    return Object.values(LOW_CROWN_FLOOR_PALETTE);
  }

  public hasPureBlackPixels(): boolean {
    return this.getPaletteHexes().some(
      (hex) => hex.toUpperCase() === '#000000'
    );
  }

  public renderPad(
    ctx: CanvasRenderingContext2D,
    pad: SolidFloorPad,
    _quality: RenderQualityId = 'High'
  ): void {
    const drawX = Math.round(pad.x);
    const drawY = Math.round(pad.y);
    const cached = this.getOrBakePadCanvas(pad);
    if (cached) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cached, drawX, drawY);
      return;
    }
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_MID;
    ctx.fillRect(drawX, drawY, pad.width, pad.height);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_HIGHLIGHT;
    ctx.fillRect(drawX, drawY, pad.width, 2);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
    ctx.fillRect(drawX, drawY + pad.height - 1, pad.width, 1);
  }

  private resolveTileVariant(
    pad: SolidFloorPad,
    col: number,
    row: number,
    totalRows: number
  ): LowCrownTileVariant {
    const hasRegimeLayer =
      pad.material === 'regime_plated_stone' &&
      (col % 5 === 2 || col % 7 === 4);
    if (row === 0) {
      return hasRegimeLayer ? 'top_regime' : 'top_stone';
    }
    if (row === totalRows - 1) {
      return 'bottom_stone';
    }
    return hasRegimeLayer ? 'mid_regime' : 'mid_stone';
  }

  private getOrBakePadCanvas(pad: SolidFloorPad): HTMLCanvasElement | null {
    const cacheKey = `${pad.id}:${pad.width}x${pad.height}:${pad.material}`;
    const existing = this.padCache.get(cacheKey);
    if (existing) {
      return existing;
    }
    const target = createOffscreenCanvas(pad.width, pad.height);
    if (!target) {
      return null;
    }
    const { canvas, ctx } = target;
    const tileSize = ENGINE_CONSTANTS.TILE_SIZE;
    const cols = Math.max(1, Math.ceil(pad.width / tileSize));
    const rows = Math.max(1, Math.ceil(pad.height / tileSize));

    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const variant = this.resolveTileVariant(pad, col, row, rows);
        const tileCanvas = this.tileCanvases.get(variant) ?? null;
        const tx = col * tileSize;
        const ty = row * tileSize;
        if (tileCanvas) {
          ctx.drawImage(tileCanvas, tx, ty);
        }
      }
    }

    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
    ctx.fillRect(0, 0, 1, pad.height);
    ctx.fillRect(pad.width - 1, 0, 1, pad.height);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_LIGHT;
    ctx.fillRect(1, 1, 1, Math.max(1, pad.height - 2));
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.STONE_SHADOW;
    ctx.fillRect(pad.width - 2, 1, 1, Math.max(1, pad.height - 2));

    ctx.clearRect(0, 0, 2, 2);
    ctx.clearRect(pad.width - 2, 0, 2, 2);
    ctx.clearRect(0, pad.height - 2, 2, 2);
    ctx.clearRect(pad.width - 2, pad.height - 2, 2, 2);
    ctx.fillStyle = LOW_CROWN_FLOOR_PALETTE.OUTLINE;
    ctx.fillRect(1, 1, 1, 1);
    ctx.fillRect(pad.width - 2, 1, 1, 1);
    ctx.fillRect(1, pad.height - 2, 1, 1);
    ctx.fillRect(pad.width - 2, pad.height - 2, 1, 1);

    this.padCache.set(cacheKey, canvas);
    return canvas;
  }
}

export class HeroEntity {
  public x: number;
  public y: number;
  public vx: number;
  public vy: number;
  public readonly width: number = HERO_ENTITY_DEFAULTS.HITBOX_WIDTH;
  public readonly height: number = HERO_ENTITY_DEFAULTS.HITBOX_HEIGHT;
  public readonly spriteSize: number = HERO_ENTITY_DEFAULTS.SPRITE_SIZE;
  public grounded: boolean;
  public state: PlayerMovementState;
  public facing: HeroFacing;
  public hp: number;
  public maxHp: number;
  public stamina: number;
  public maxStamina: number;
  public isStaminaLocked: boolean;

  private readonly spriteRenderer: HeroSpriteRenderer;
  private readonly bus: EventBus<EngineEventMap> | null;

  public constructor(options: HeroEntityOptions = {}) {
    const defaultX = LOW_CROWN_FLOOR_PAD.x + LOW_CROWN_FLOOR_PAD.width * 0.5;
    const defaultY =
      LOW_CROWN_FLOOR_PAD.y - HERO_ENTITY_DEFAULTS.HITBOX_HEIGHT * 0.5;

    this.x = finiteOr(options.x, defaultX);
    this.y = finiteOr(options.y, defaultY);
    this.vx = finiteOr(options.vx, 0);
    this.vy = finiteOr(options.vy, 0);
    this.facing = options.facing === -1 ? -1 : HERO_ENTITY_DEFAULTS.INITIAL_FACING;
    this.grounded = options.grounded ?? true;
    this.state = options.state ?? HERO_ENTITY_DEFAULTS.INITIAL_STATE;
    this.maxHp = Math.max(
      1,
      finiteOr(options.maxHp, HERO_ENTITY_DEFAULTS.BASE_MAX_HP)
    );
    this.hp = Math.min(
      this.maxHp,
      Math.max(0, finiteOr(options.hp, this.maxHp))
    );
    this.maxStamina = Math.max(
      1,
      finiteOr(options.maxStamina, HERO_ENTITY_DEFAULTS.BASE_MAX_STAMINA)
    );
    this.stamina = Math.min(
      this.maxStamina,
      Math.max(0, finiteOr(options.stamina, this.maxStamina))
    );
    this.isStaminaLocked = options.isStaminaLocked ?? false;
    this.spriteRenderer = options.spriteRenderer ?? new HeroSpriteRenderer();
    this.bus = options.bus ?? null;
  }

  public getSpriteRenderer(): HeroSpriteRenderer {
    return this.spriteRenderer;
  }

  public getBounds(): HeroBounds {
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
      left: this.x - halfW,
      right: this.x + halfW,
      top: this.y - halfH,
      bottom: this.y + halfH,
    };
  }

  public placeFeetOnFloor(floorY: number): void {
    if (!Number.isFinite(floorY)) {
      return;
    }
    this.y = floorY - this.height * 0.5;
    this.vy = 0;
    this.grounded = true;
  }

  public setState(nextState: PlayerMovementState): void {
    if (this.state === nextState) {
      return;
    }
    const prevState = this.state;
    this.state = nextState;
    this.bus?.emit('player:stateChanged', { prevState, nextState });
  }

  public getRenderPose(tickCount: number): HeroRenderPose {
    return {
      x: this.x,
      y: this.y,
      facing: this.facing,
      state: this.state,
      tickCount,
    };
  }

  public render(ctx: CanvasRenderingContext2D, tickCount: number): void {
    this.spriteRenderer.render(ctx, this.getRenderPose(tickCount));
  }

  public getQaPlayerSnapshot(): QaPlayerSnapshot {
    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      width: this.width,
      height: this.height,
      grounded: this.grounded,
      state: this.state,
      facing: this.facing,
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      isStaminaLocked: this.isStaminaLocked,
      hp: this.hp,
      maxHp: this.maxHp,
    };
  }
}
