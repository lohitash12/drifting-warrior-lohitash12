import type { DifficultyId, GameModeId, RenderQualityId } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';
import {
  CAMERA_DEFAULTS,
  Camera,
  type CameraTarget,
  type CameraWorldBounds,
  type CameraZoomMode,
} from './Camera';
import { eventBus, type EngineEventMap, type EventBus } from './EventBus';
import { GameLoop, type GameLoopSnapshot } from './GameLoop';
import type { QaSnapshot } from './QaBridge';

export interface CanvasDisplayMetrics {
  width: number;
  height: number;
  scale: number;
  isIntegerScaled: boolean;
}

export interface PixelCanvasEngineOptions {
  bus?: EventBus<EngineEventMap> | null;
  initialMode?: GameModeId;
  initialRegionId?: number;
  initialSubZoneId?: string;
  initialDifficulty?: DifficultyId;
  initialRenderQuality?: RenderQualityId;
}

interface TwinkleStar {
  x: number;
  y: number;
  phaseOffset: number;
  color: string;
}

const LOW_CROWN_SKY_BANDS = [
  '#2B3359',
  '#38436E',
  '#475685',
  '#596B96',
  '#6A7AA6',
] as const;

const HORIZON_MIST_BANDS = ['#526087', '#364063', '#1D223D'] as const;

const TWINKLE_STARS: readonly TwinkleStar[] = [
  { x: 92, y: 42, phaseOffset: 0, color: '#E8E2D4' },
  { x: 248, y: 28, phaseOffset: 11, color: '#9AD1C8' },
  { x: 416, y: 54, phaseOffset: 23, color: '#F2CC8F' },
  { x: 548, y: 36, phaseOffset: 37, color: '#E8E2D4' },
];

export function computeCanvasDisplayMetrics(
  viewportWidth: number,
  viewportHeight: number,
  virtualWidth: number = ENGINE_CONSTANTS.VIRTUAL_WIDTH,
  virtualHeight: number = ENGINE_CONSTANTS.VIRTUAL_HEIGHT
): CanvasDisplayMetrics {
  const safeVw =
    Number.isFinite(viewportWidth) && viewportWidth > 0
      ? viewportWidth
      : virtualWidth;
  const safeVh =
    Number.isFinite(viewportHeight) && viewportHeight > 0
      ? viewportHeight
      : virtualHeight;

  if (safeVw >= virtualWidth && safeVh >= virtualHeight) {
    const scale = Math.max(
      1,
      Math.floor(Math.min(safeVw / virtualWidth, safeVh / virtualHeight))
    );
    return {
      width: virtualWidth * scale,
      height: virtualHeight * scale,
      scale,
      isIntegerScaled: true,
    };
  }

  const fitScale = Math.max(
    0.25,
    Math.min(safeVw / virtualWidth, safeVh / virtualHeight)
  );
  return {
    width: Math.max(1, Math.floor(virtualWidth * fitScale)),
    height: Math.max(1, Math.floor(virtualHeight * fitScale)),
    scale: fitScale,
    isIntegerScaled: false,
  };
}

function buildPrebakedBackdrop(
  width: number,
  height: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return null;
  }
  ctx.imageSmoothingEnabled = false;

  const skyHeight = Math.floor(height * 0.72);
  const bandHeight = Math.ceil(skyHeight / LOW_CROWN_SKY_BANDS.length);
  for (let i = 0; i < LOW_CROWN_SKY_BANDS.length; i += 1) {
    const bandY = i * bandHeight;
    ctx.fillStyle = LOW_CROWN_SKY_BANDS[i];
    ctx.fillRect(0, bandY, width, bandHeight);

    if (i < LOW_CROWN_SKY_BANDS.length - 1) {
      const seamY = bandY + bandHeight - 2;
      ctx.fillStyle = LOW_CROWN_SKY_BANDS[i + 1];
      for (let x = 0; x < width; x += 2) {
        ctx.fillRect(x, seamY, 1, 1);
        ctx.fillRect(x + 1, seamY + 1, 1, 1);
      }
    }
  }

  let mistY = skyHeight;
  const mistHeights = [22, 26, height - skyHeight - 48];
  for (let i = 0; i < HORIZON_MIST_BANDS.length; i += 1) {
    const h = Math.max(1, mistHeights[i]);
    ctx.fillStyle = HORIZON_MIST_BANDS[i];
    ctx.fillRect(0, mistY, width, h);
    mistY += h;
  }

  let seed = 295150;
  const nextRand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const starColors = ['#E8E2D4', '#9AD1C8', '#F2CC8F'];
  for (let i = 0; i < 42; i += 1) {
    const sx = Math.floor(nextRand() * width);
    const sy = Math.floor(nextRand() * (skyHeight - 24));
    ctx.fillStyle = starColors[i % starColors.length];
    ctx.fillRect(sx, sy, 1, 1);
  }

  return offscreen;
}

export class PixelCanvasEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly bus: EventBus<EngineEventMap> | null;
  private readonly loop: GameLoop;
  private readonly camera: Camera;
  private readonly backdropCanvas: HTMLCanvasElement | null;

  private activeMode: GameModeId;
  private regionId: number;
  private subZoneId: string;
  private difficulty: DifficultyId;
  private renderQuality: RenderQualityId;
  private cameraTarget: CameraTarget;
  private lastTickCount = 0;
  private destroyed = false;

  public constructor(
    canvas: HTMLCanvasElement,
    options: PixelCanvasEngineOptions = {}
  ) {
    this.canvas = canvas;
    this.canvas.width = ENGINE_CONSTANTS.VIRTUAL_WIDTH;
    this.canvas.height = ENGINE_CONSTANTS.VIRTUAL_HEIGHT;
    this.ctx = this.canvas.getContext('2d');
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }
    this.bus = options.bus === undefined ? eventBus : options.bus;
    this.activeMode = options.initialMode ?? 'story';
    this.regionId = options.initialRegionId ?? 0;
    this.subZoneId = options.initialSubZoneId ?? '0A';
    this.difficulty = options.initialDifficulty ?? 'Balanced';
    this.renderQuality = options.initialRenderQuality ?? 'High';
    this.cameraTarget = {
      x: this.canvas.width * 0.5,
      y: this.canvas.height * 0.5,
      vx: 0,
      vy: 0,
    };
    this.camera = new Camera({
      viewportWidth: this.canvas.width,
      viewportHeight: this.canvas.height,
      worldBounds: {
        minX: 0,
        minY: 0,
        width: CAMERA_DEFAULTS.DEFAULT_WORLD_WIDTH,
        height: CAMERA_DEFAULTS.DEFAULT_WORLD_HEIGHT,
      },
      initialMode: 'exploration',
      initialZoom: ENGINE_CONSTANTS.DEFAULT_EXPLORATION_ZOOM,
      initialPosition: {
        x: this.cameraTarget.x,
        y: this.cameraTarget.y,
      },
      bus: this.bus,
    });
    this.backdropCanvas = buildPrebakedBackdrop(
      this.canvas.width,
      this.canvas.height
    );

    this.loop = new GameLoop({
      fixedDt: ENGINE_CONSTANTS.FIXED_TIMESTEP_SEC,
      maxFrameDelta: ENGINE_CONSTANTS.MAX_FRAME_DELTA_SEC,
      bus: this.bus,
      onUpdate: (dt, tickCount) => {
        this.lastTickCount = tickCount;
        this.camera.update(dt, this.cameraTarget);
      },
      onRender: (_alpha, snapshot) => {
        this.renderFrame(snapshot);
      },
    });
  }

  public start(): void {
    if (this.destroyed) {
      return;
    }
    this.renderFrame(this.loop.getSnapshot());
    this.loop.start();
  }

  public stop(): void {
    this.loop.stop();
  }

  public pause(reason = 'manual'): void {
    this.loop.pause(reason);
  }

  public resume(reason = 'manual'): void {
    this.loop.resume(reason);
  }

  public destroy(): void {
    this.destroyed = true;
    this.loop.stop();
  }

  public getCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public getContext(): CanvasRenderingContext2D | null {
    return this.ctx;
  }

  public getLoop(): GameLoop {
    return this.loop;
  }

  public getLoopSnapshot(): GameLoopSnapshot {
    return this.loop.getSnapshot();
  }

  public getCamera(): Camera {
    return this.camera;
  }

  public setCameraTarget(target: CameraTarget, snap = false): void {
    this.cameraTarget = { ...target };
    if (snap) {
      this.camera.snapTo(target.x, target.y, target.vx ?? 0, target.vy ?? 0);
    }
  }

  public setCameraMode(mode: CameraZoomMode, immediate = false): void {
    this.camera.setMode(mode, immediate);
  }

  public setWorldBounds(bounds: Partial<CameraWorldBounds>): void {
    this.camera.setWorldBounds(bounds);
  }

  public setMode(mode: GameModeId): void {
    if (this.activeMode === mode) {
      return;
    }
    this.activeMode = mode;
    if (this.bus) {
      this.bus.emit('engine:modeChanged', { mode });
    }
  }

  public setDifficulty(difficulty: DifficultyId): void {
    if (this.difficulty === difficulty) {
      return;
    }
    this.difficulty = difficulty;
    if (this.bus) {
      this.bus.emit('settings:difficultyChanged', { difficulty });
    }
  }

  public setRenderQuality(
    quality: RenderQualityId,
    autoAdapted = false
  ): void {
    if (this.renderQuality === quality) {
      return;
    }
    this.renderQuality = quality;
    if (this.bus) {
      this.bus.emit('render:qualityChanged', { quality, autoAdapted });
    }
  }

  public getQaSnapshot(): QaSnapshot {
    const bounds = this.camera.getWorldBounds();
    return {
      fps: this.loop.getFps(),
      tickCount: this.loop.getTickCount(),
      activeMode: this.activeMode,
      regionId: this.regionId,
      subZoneId: this.subZoneId,
      canvasWidth: this.canvas.width,
      canvasHeight: this.canvas.height,
      camera: this.camera.getSnapshot(),
      worldBounds: {
        width: bounds.width,
        height: bounds.height,
      },
      renderQuality: this.renderQuality,
      difficulty: this.difficulty,
    };
  }

  private renderFrame(snapshot: GameLoopSnapshot): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    ctx.imageSmoothingEnabled = false;
    const width = this.canvas.width;
    const height = this.canvas.height;

    if (this.backdropCanvas) {
      ctx.drawImage(this.backdropCanvas, 0, 0);
    } else {
      ctx.fillStyle = LOW_CROWN_SKY_BANDS[0];
      ctx.fillRect(0, 0, width, height);
    }

    const tick = snapshot.tickCount || this.lastTickCount;
    for (const star of TWINKLE_STARS) {
      const phase = Math.floor((tick + star.phaseOffset) / 28) % 3;
      ctx.fillStyle = star.color;
      if (phase === 0) {
        ctx.fillRect(star.x, star.y, 1, 1);
      } else if (phase === 1) {
        ctx.fillRect(star.x - 1, star.y, 3, 1);
        ctx.fillRect(star.x, star.y - 1, 1, 3);
      } else {
        ctx.fillRect(star.x, star.y, 2, 2);
      }
    }

    this.camera.applyTransform(ctx);
    this.camera.restoreTransform(ctx);
  }
}
