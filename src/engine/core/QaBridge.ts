import type {
  DifficultyId,
  GameModeId,
  HatState,
  PlayerMovementState,
  RenderQualityId,
} from '../../state';
import { ENGINE_CONSTANTS } from '../constants';

export interface QaCameraSnapshot {
  x: number;
  y: number;
  zoom: number;
}

export interface QaPlayerSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  grounded: boolean;
  state: PlayerMovementState;
  facing?: 1 | -1;
  stamina?: number;
  maxStamina?: number;
  isStaminaLocked?: boolean;
  hp?: number;
  maxHp?: number;
}

export interface QaHatSnapshot {
  state: HatState;
  x: number;
  y: number;
}

export interface QaWorldBoundsSnapshot {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
}

export interface QaSnapshot {
  fps: number;
  tickCount: number;
  activeMode: GameModeId;
  regionId?: number;
  subZoneId?: string;
  canvasWidth: number;
  canvasHeight: number;
  camera?: QaCameraSnapshot;
  heroSpriteSize?: number;
  floorY?: number;
  player?: QaPlayerSnapshot;
  hat?: QaHatSnapshot;
  worldBounds?: QaWorldBoundsSnapshot;
  renderQuality?: RenderQualityId;
  difficulty?: DifficultyId;
}

export type QaSnapshotProvider = () => QaSnapshot;

export interface QaBridgeApi {
  getSnapshot: () => QaSnapshot;
}

declare global {
  interface Window {
    __DW_QA__?: QaBridgeApi;
  }
}

function finiteOrFallback(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function sanitizePlayerSnapshot(
  raw: QaPlayerSnapshot
): QaPlayerSnapshot {
  const sanitized: QaPlayerSnapshot = {
    x: finiteOrFallback(raw.x, 0),
    y: finiteOrFallback(raw.y, 0),
    vx: finiteOrFallback(raw.vx, 0),
    vy: finiteOrFallback(raw.vy, 0),
    width: Math.max(
      1,
      finiteOrFallback(raw.width, ENGINE_CONSTANTS.HERO_HITBOX_WIDTH)
    ),
    height: Math.max(
      1,
      finiteOrFallback(raw.height, ENGINE_CONSTANTS.HERO_HITBOX_HEIGHT)
    ),
    grounded: Boolean(raw.grounded),
    state: raw.state ?? 'GroundIdle',
  };
  if (raw.facing === 1 || raw.facing === -1) {
    sanitized.facing = raw.facing;
  }
  if (raw.stamina !== undefined) {
    sanitized.stamina = finiteOrFallback(raw.stamina, 0);
  }
  if (raw.maxStamina !== undefined) {
    sanitized.maxStamina = Math.max(1, finiteOrFallback(raw.maxStamina, 100));
  }
  if (raw.isStaminaLocked !== undefined) {
    sanitized.isStaminaLocked = Boolean(raw.isStaminaLocked);
  }
  if (raw.hp !== undefined) {
    sanitized.hp = finiteOrFallback(raw.hp, 0);
  }
  if (raw.maxHp !== undefined) {
    sanitized.maxHp = Math.max(1, finiteOrFallback(raw.maxHp, 100));
  }
  return sanitized;
}

function sanitizeWorldBounds(
  raw: QaWorldBoundsSnapshot
): QaWorldBoundsSnapshot {
  const minX = finiteOrFallback(raw.minX, 0);
  const minY = finiteOrFallback(raw.minY, 0);
  const fallbackWidth = Number.isFinite(raw.maxX)
    ? raw.maxX - minX
    : ENGINE_CONSTANTS.VIRTUAL_WIDTH;
  const fallbackHeight = Number.isFinite(raw.maxY)
    ? raw.maxY - minY
    : ENGINE_CONSTANTS.VIRTUAL_HEIGHT;
  const width = Math.max(1, finiteOrFallback(raw.width, fallbackWidth));
  const height = Math.max(1, finiteOrFallback(raw.height, fallbackHeight));
  const maxX = finiteOrFallback(raw.maxX, minX + width);
  const maxY = finiteOrFallback(raw.maxY, minY + height);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
  };
}

function sanitizeSnapshot(raw: QaSnapshot): QaSnapshot {
  const sanitized: QaSnapshot = {
    ...raw,
    fps: finiteOrFallback(raw.fps, 0),
    tickCount: Math.max(0, Math.floor(finiteOrFallback(raw.tickCount, 0))),
    canvasWidth: Math.max(
      1,
      Math.floor(finiteOrFallback(raw.canvasWidth, ENGINE_CONSTANTS.VIRTUAL_WIDTH))
    ),
    canvasHeight: Math.max(
      1,
      Math.floor(
        finiteOrFallback(raw.canvasHeight, ENGINE_CONSTANTS.VIRTUAL_HEIGHT)
      )
    ),
    camera: raw.camera
      ? {
          x: finiteOrFallback(raw.camera.x, 0),
          y: finiteOrFallback(raw.camera.y, 0),
          zoom: finiteOrFallback(
            raw.camera.zoom,
            ENGINE_CONSTANTS.DEFAULT_EXPLORATION_ZOOM
          ),
        }
      : undefined,
    heroSpriteSize:
      raw.heroSpriteSize !== undefined
        ? Math.max(
            1,
            Math.floor(
              finiteOrFallback(
                raw.heroSpriteSize,
                ENGINE_CONSTANTS.HERO_SPRITE_SIZE
              )
            )
          )
        : undefined,
    floorY:
      raw.floorY !== undefined ? finiteOrFallback(raw.floorY, 0) : undefined,
    player: raw.player ? sanitizePlayerSnapshot(raw.player) : undefined,
    worldBounds: raw.worldBounds
      ? sanitizeWorldBounds(raw.worldBounds)
      : undefined,
  };
  return sanitized;
}

export class QaBridge {
  private provider: QaSnapshotProvider | null = null;
  private readonly api: QaBridgeApi;

  public constructor() {
    this.api = {
      getSnapshot: () => this.getSnapshot(),
    };
  }

  public registerSnapshotProvider(provider: QaSnapshotProvider): () => void {
    this.provider = provider;
    return () => {
      if (this.provider === provider) {
        this.provider = null;
      }
    };
  }

  public getSnapshot(): QaSnapshot {
    if (this.provider) {
      return sanitizeSnapshot(this.provider());
    }
    return {
      fps: 0,
      tickCount: 0,
      activeMode: 'menu',
      canvasWidth: ENGINE_CONSTANTS.VIRTUAL_WIDTH,
      canvasHeight: ENGINE_CONSTANTS.VIRTUAL_HEIGHT,
    };
  }

  public getApi(): QaBridgeApi {
    return this.api;
  }

  public attachToWindow(): () => void {
    if (typeof window === 'undefined') {
      return () => undefined;
    }
    window.__DW_QA__ = this.api;
    return () => {
      if (window.__DW_QA__ === this.api && this.provider === null) {
        delete window.__DW_QA__;
      }
    };
  }
}

export const qaBridge = new QaBridge();

export function attachQaBridge(provider: QaSnapshotProvider): () => void {
  const unregisterProvider = qaBridge.registerSnapshotProvider(provider);
  const detachWindow = qaBridge.attachToWindow();
  return () => {
    unregisterProvider();
    detachWindow();
  };
}

export function getQaSnapshot(): QaSnapshot {
  return qaBridge.getSnapshot();
}
