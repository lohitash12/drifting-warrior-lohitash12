import { ENGINE_CONSTANTS } from '../constants';
import type { EngineEventMap, EventBus } from './EventBus';
import type { QaCameraSnapshot } from './QaBridge';

export type CameraZoomMode =
  | 'exploration'
  | 'boss'
  | 'gauntlet'
  | 'dialogue'
  | 'custom';

export interface CameraTarget {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
}

export interface CameraWorldBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export interface CameraViewportBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface CameraOptions {
  viewportWidth?: number;
  viewportHeight?: number;
  worldBounds?: Partial<CameraWorldBounds>;
  initialZoom?: number;
  initialMode?: CameraZoomMode;
  initialPosition?: { x: number; y: number };
  deadzoneWidth?: number;
  deadzoneHeight?: number;
  lookAheadMaxX?: number;
  lookAheadMaxY?: number;
  lookAheadSmoothSpeed?: number;
  followDamping?: number;
  zoomDamping?: number;
  bus?: EventBus<EngineEventMap> | null;
}

export const CAMERA_DEFAULTS = {
  EXPLORATION_ZOOM: ENGINE_CONSTANTS.DEFAULT_EXPLORATION_ZOOM,
  BOSS_ZOOM: ENGINE_CONSTANTS.BOSS_ARENA_ZOOM,
  GAUNTLET_ZOOM: ENGINE_CONSTANTS.BOSS_ARENA_ZOOM,
  DIALOGUE_ZOOM: 1.5,
  MIN_ZOOM: ENGINE_CONSTANTS.MIN_CAMERA_ZOOM,
  MAX_ZOOM: ENGINE_CONSTANTS.MAX_CAMERA_ZOOM,
  DEADZONE_WIDTH: 28,
  DEADZONE_HEIGHT: 18,
  LOOK_AHEAD_VX_FACTOR: 0.24,
  LOOK_AHEAD_VY_FACTOR: 0.2,
  LOOK_AHEAD_MAX_X: 36,
  LOOK_AHEAD_MAX_Y: 22,
  LOOK_AHEAD_SMOOTH_SPEED: 4.0,
  FOLLOW_DAMPING: 6.5,
  ZOOM_DAMPING: 5.5,
  DEFAULT_WORLD_WIDTH: 12 * 16 * ENGINE_CONSTANTS.TILE_SIZE,
  DEFAULT_WORLD_HEIGHT: 8 * 16 * ENGINE_CONSTANTS.TILE_SIZE,
} as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function normalizeWorldBounds(
  bounds?: Partial<CameraWorldBounds>
): CameraWorldBounds {
  return {
    minX: finiteOr(bounds?.minX, 0),
    minY: finiteOr(bounds?.minY, 0),
    width: Math.max(1, finiteOr(bounds?.width, CAMERA_DEFAULTS.DEFAULT_WORLD_WIDTH)),
    height: Math.max(1, finiteOr(bounds?.height, CAMERA_DEFAULTS.DEFAULT_WORLD_HEIGHT)),
  };
}

function zoomForMode(mode: CameraZoomMode, fallback: number): number {
  switch (mode) {
    case 'exploration':
      return CAMERA_DEFAULTS.EXPLORATION_ZOOM;
    case 'boss':
      return CAMERA_DEFAULTS.BOSS_ZOOM;
    case 'gauntlet':
      return CAMERA_DEFAULTS.GAUNTLET_ZOOM;
    case 'dialogue':
      return CAMERA_DEFAULTS.DIALOGUE_ZOOM;
    case 'custom':
      return fallback;
  }
}

export class Camera {
  private viewportWidth: number;
  private viewportHeight: number;
  private worldBounds: CameraWorldBounds;
  private readonly deadzoneWidth: number;
  private readonly deadzoneHeight: number;
  private readonly lookAheadMaxX: number;
  private readonly lookAheadMaxY: number;
  private readonly lookAheadSmoothSpeed: number;
  private readonly followDamping: number;
  private readonly zoomDamping: number;
  private readonly bus: EventBus<EngineEventMap> | null;

  private mode: CameraZoomMode;
  private zoom: number;
  private targetZoom: number;
  private lastEmittedZoom: number;

  private x: number;
  private y: number;
  private anchorX: number;
  private anchorY: number;
  private lookAheadX = 0;
  private lookAheadY = 0;

  public constructor(options: CameraOptions = {}) {
    this.viewportWidth = Math.max(
      1,
      finiteOr(options.viewportWidth, ENGINE_CONSTANTS.VIRTUAL_WIDTH)
    );
    this.viewportHeight = Math.max(
      1,
      finiteOr(options.viewportHeight, ENGINE_CONSTANTS.VIRTUAL_HEIGHT)
    );
    this.worldBounds = normalizeWorldBounds(options.worldBounds);
    this.deadzoneWidth = Math.max(
      0,
      finiteOr(options.deadzoneWidth, CAMERA_DEFAULTS.DEADZONE_WIDTH)
    );
    this.deadzoneHeight = Math.max(
      0,
      finiteOr(options.deadzoneHeight, CAMERA_DEFAULTS.DEADZONE_HEIGHT)
    );
    this.lookAheadMaxX = Math.max(
      0,
      finiteOr(options.lookAheadMaxX, CAMERA_DEFAULTS.LOOK_AHEAD_MAX_X)
    );
    this.lookAheadMaxY = Math.max(
      0,
      finiteOr(options.lookAheadMaxY, CAMERA_DEFAULTS.LOOK_AHEAD_MAX_Y)
    );
    this.lookAheadSmoothSpeed = Math.max(
      0.1,
      finiteOr(options.lookAheadSmoothSpeed, CAMERA_DEFAULTS.LOOK_AHEAD_SMOOTH_SPEED)
    );
    this.followDamping = Math.max(
      0.1,
      finiteOr(options.followDamping, CAMERA_DEFAULTS.FOLLOW_DAMPING)
    );
    this.zoomDamping = Math.max(
      0.1,
      finiteOr(options.zoomDamping, CAMERA_DEFAULTS.ZOOM_DAMPING)
    );
    this.bus = options.bus ?? null;

    this.mode = options.initialMode ?? 'exploration';
    const defaultZoom = zoomForMode(this.mode, CAMERA_DEFAULTS.EXPLORATION_ZOOM);
    const initialZoom = clamp(
      finiteOr(options.initialZoom, defaultZoom),
      CAMERA_DEFAULTS.MIN_ZOOM,
      CAMERA_DEFAULTS.MAX_ZOOM
    );
    this.zoom = initialZoom;
    this.targetZoom = initialZoom;
    this.lastEmittedZoom = initialZoom;

    const startX = finiteOr(
      options.initialPosition?.x,
      this.worldBounds.minX + this.viewportWidth * 0.5
    );
    const startY = finiteOr(
      options.initialPosition?.y,
      this.worldBounds.minY + this.viewportHeight * 0.5
    );
    this.anchorX = startX;
    this.anchorY = startY;
    const clamped = this.clampCenterToWorld(startX, startY, this.zoom);
    this.x = clamped.x;
    this.y = clamped.y;
  }

  public update(dt: number, target?: CameraTarget): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (safeDt > 0 && this.zoom !== this.targetZoom) {
      const zoomAlpha = 1 - Math.exp(-this.zoomDamping * safeDt);
      this.zoom = clamp(
        this.zoom + (this.targetZoom - this.zoom) * zoomAlpha,
        CAMERA_DEFAULTS.MIN_ZOOM,
        CAMERA_DEFAULTS.MAX_ZOOM
      );
      if (Math.abs(this.targetZoom - this.zoom) <= 0.0005) {
        this.zoom = this.targetZoom;
      }
      this.maybeEmitZoomChanged();
    }

    if (target) {
      const targetX = finiteOr(target.x, this.anchorX);
      const targetY = finiteOr(target.y, this.anchorY);
      const halfDzW = this.deadzoneWidth * 0.5;
      const halfDzH = this.deadzoneHeight * 0.5;

      if (targetX > this.anchorX + halfDzW) {
        this.anchorX = targetX - halfDzW;
      } else if (targetX < this.anchorX - halfDzW) {
        this.anchorX = targetX + halfDzW;
      }

      if (targetY > this.anchorY + halfDzH) {
        this.anchorY = targetY - halfDzH;
      } else if (targetY < this.anchorY - halfDzH) {
        this.anchorY = targetY + halfDzH;
      }

      const vx = finiteOr(target.vx, 0);
      const vy = finiteOr(target.vy, 0);
      const targetLookX = clamp(
        vx * CAMERA_DEFAULTS.LOOK_AHEAD_VX_FACTOR,
        -this.lookAheadMaxX,
        this.lookAheadMaxX
      );
      const targetLookY = clamp(
        vy * CAMERA_DEFAULTS.LOOK_AHEAD_VY_FACTOR,
        -this.lookAheadMaxY,
        this.lookAheadMaxY
      );
      if (safeDt > 0) {
        const lookAlpha = 1 - Math.exp(-this.lookAheadSmoothSpeed * safeDt);
        this.lookAheadX += (targetLookX - this.lookAheadX) * lookAlpha;
        this.lookAheadY += (targetLookY - this.lookAheadY) * lookAlpha;
      }
    }

    const desired = this.clampCenterToWorld(
      this.anchorX + this.lookAheadX,
      this.anchorY + this.lookAheadY,
      this.zoom
    );

    if (safeDt > 0) {
      const followAlpha = 1 - Math.exp(-this.followDamping * safeDt);
      const nextX = this.x + (desired.x - this.x) * followAlpha;
      const nextY = this.y + (desired.y - this.y) * followAlpha;
      const clamped = this.clampCenterToWorld(nextX, nextY, this.zoom);
      this.x = clamped.x;
      this.y = clamped.y;
    } else {
      const clamped = this.clampCenterToWorld(this.x, this.y, this.zoom);
      this.x = clamped.x;
      this.y = clamped.y;
    }
  }

  public snapTo(x: number, y: number, vx = 0, vy = 0): void {
    const safeX = finiteOr(x, this.x);
    const safeY = finiteOr(y, this.y);
    const safeVx = finiteOr(vx, 0);
    const safeVy = finiteOr(vy, 0);
    this.anchorX = safeX;
    this.anchorY = safeY;
    this.lookAheadX = clamp(
      safeVx * CAMERA_DEFAULTS.LOOK_AHEAD_VX_FACTOR,
      -this.lookAheadMaxX,
      this.lookAheadMaxX
    );
    this.lookAheadY = clamp(
      safeVy * CAMERA_DEFAULTS.LOOK_AHEAD_VY_FACTOR,
      -this.lookAheadMaxY,
      this.lookAheadMaxY
    );
    const clamped = this.clampCenterToWorld(
      this.anchorX + this.lookAheadX,
      this.anchorY + this.lookAheadY,
      this.zoom
    );
    this.x = clamped.x;
    this.y = clamped.y;
  }

  public setMode(mode: CameraZoomMode, immediate = false): void {
    this.mode = mode;
    const nextZoom = zoomForMode(mode, this.targetZoom);
    if (immediate) {
      this.setZoomImmediate(nextZoom, mode);
    } else {
      this.targetZoom = clamp(
        nextZoom,
        CAMERA_DEFAULTS.MIN_ZOOM,
        CAMERA_DEFAULTS.MAX_ZOOM
      );
    }
  }

  public setTargetZoom(zoom: number): void {
    this.mode = 'custom';
    this.targetZoom = clamp(
      finiteOr(zoom, this.targetZoom),
      CAMERA_DEFAULTS.MIN_ZOOM,
      CAMERA_DEFAULTS.MAX_ZOOM
    );
  }

  public setZoomImmediate(zoom: number, mode: CameraZoomMode = 'custom'): void {
    this.mode = mode;
    const clampedZoom = clamp(
      finiteOr(zoom, this.zoom),
      CAMERA_DEFAULTS.MIN_ZOOM,
      CAMERA_DEFAULTS.MAX_ZOOM
    );
    this.zoom = clampedZoom;
    this.targetZoom = clampedZoom;
    const clamped = this.clampCenterToWorld(this.x, this.y, this.zoom);
    this.x = clamped.x;
    this.y = clamped.y;
    if (this.zoom !== this.lastEmittedZoom) {
      this.lastEmittedZoom = this.zoom;
      this.bus?.emit('camera:zoomChanged', { zoom: this.zoom });
    }
  }

  public setWorldBounds(bounds: Partial<CameraWorldBounds>): void {
    this.worldBounds = normalizeWorldBounds({
      ...this.worldBounds,
      ...bounds,
    });
    const clamped = this.clampCenterToWorld(this.x, this.y, this.zoom);
    this.x = clamped.x;
    this.y = clamped.y;
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, finiteOr(width, this.viewportWidth));
    this.viewportHeight = Math.max(1, finiteOr(height, this.viewportHeight));
    const clamped = this.clampCenterToWorld(this.x, this.y, this.zoom);
    this.x = clamped.x;
    this.y = clamped.y;
  }

  public getWorldBounds(): CameraWorldBounds {
    return { ...this.worldBounds };
  }

  public getMode(): CameraZoomMode {
    return this.mode;
  }

  public getZoom(): number {
    return this.zoom;
  }

  public getTargetZoom(): number {
    return this.targetZoom;
  }

  public getDrawCenter(): { x: number; y: number } {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
    };
  }

  public getViewportWorldBounds(): CameraViewportBounds {
    const width = this.viewportWidth / this.zoom;
    const height = this.viewportHeight / this.zoom;
    const left = this.x - width * 0.5;
    const top = this.y - height * 0.5;
    return {
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
    };
  }

  public screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const sx = finiteOr(screenX, this.viewportWidth * 0.5);
    const sy = finiteOr(screenY, this.viewportHeight * 0.5);
    return {
      x: (sx - this.viewportWidth * 0.5) / this.zoom + this.x,
      y: (sy - this.viewportHeight * 0.5) / this.zoom + this.y,
    };
  }

  public worldToScreen(worldX: number, worldY: number): { x: number; y: number } {
    const wx = finiteOr(worldX, this.x);
    const wy = finiteOr(worldY, this.y);
    return {
      x: (wx - this.x) * this.zoom + this.viewportWidth * 0.5,
      y: (wy - this.y) * this.zoom + this.viewportHeight * 0.5,
    };
  }

  public applyTransform(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(
      Math.round(this.viewportWidth * 0.5),
      Math.round(this.viewportHeight * 0.5)
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.x), -Math.round(this.y));
  }

  public restoreTransform(ctx: CanvasRenderingContext2D): void {
    ctx.restore();
  }

  public getSnapshot(): QaCameraSnapshot {
    return {
      x: this.x,
      y: this.y,
      zoom: this.zoom,
    };
  }

  private clampCenterToWorld(
    cx: number,
    cy: number,
    zoom: number
  ): { x: number; y: number } {
    const viewWidth = this.viewportWidth / zoom;
    const viewHeight = this.viewportHeight / zoom;
    const halfViewW = viewWidth * 0.5;
    const halfViewH = viewHeight * 0.5;

    let clampedX: number;
    if (this.worldBounds.width <= viewWidth) {
      clampedX = this.worldBounds.minX + this.worldBounds.width * 0.5;
    } else {
      const minX = this.worldBounds.minX + halfViewW;
      const maxX = this.worldBounds.minX + this.worldBounds.width - halfViewW;
      clampedX = clamp(cx, minX, maxX);
    }

    let clampedY: number;
    if (this.worldBounds.height <= viewHeight) {
      clampedY = this.worldBounds.minY + this.worldBounds.height * 0.5;
    } else {
      const minY = this.worldBounds.minY + halfViewH;
      const maxY = this.worldBounds.minY + this.worldBounds.height - halfViewH;
      clampedY = clamp(cy, minY, maxY);
    }

    return { x: clampedX, y: clampedY };
  }

  private maybeEmitZoomChanged(): void {
    const settled = this.zoom === this.targetZoom && this.zoom !== this.lastEmittedZoom;
    if (settled || Math.abs(this.zoom - this.lastEmittedZoom) >= 0.01) {
      this.lastEmittedZoom = this.zoom;
      this.bus?.emit('camera:zoomChanged', { zoom: this.zoom });
    }
  }
}
