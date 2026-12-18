import type { DifficultyId, GameModeId, RenderQualityId } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';
import {
  HERO_ENTITY_DEFAULTS,
  HeroEntity,
  LowCrownFloorPadRenderer,
  createLowCrownFloorPad,
  type SolidFloorPad,
} from '../entities/HeroEntity';
import { CollisionSolver } from '../physics/CollisionSolver';
import { PlayerController } from '../physics/PlayerController';
import {
  LOW_CROWN_PARALLAX_PALETTE,
  ParallaxRenderer,
  type ParallaxPalette,
} from '../render/ParallaxRenderer';
import {
  CAMERA_DEFAULTS,
  Camera,
  type CameraTarget,
  type CameraWorldBounds,
  type CameraZoomMode,
} from './Camera';
import { eventBus, type EngineEventMap, type EventBus } from './EventBus';
import { GameLoop, type GameLoopSnapshot } from './GameLoop';
import { InputBuffer } from './InputBuffer';
import { InputManager, type ThrustAimVector } from './InputManager';
import type { QaSnapshot } from './QaBridge';
import { resolveSafeThrustAim } from './Vector2';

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
  initialParallaxPalette?: ParallaxPalette;
  initialFloorPad?: Partial<Omit<SolidFloorPad, 'isSolid'>>;
}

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

export class PixelCanvasEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly bus: EventBus<EngineEventMap> | null;
  private readonly loop: GameLoop;
  private readonly camera: Camera;
  private readonly inputManager: InputManager;
  private readonly inputBuffer: InputBuffer;
  private readonly parallaxRenderer: ParallaxRenderer;
  private readonly lowCrownFloorPad: SolidFloorPad;
  private readonly worldColliders: SolidFloorPad[];
  private readonly floorPadRenderer: LowCrownFloorPadRenderer;
  private readonly collisionSolver: CollisionSolver;
  private readonly hero: HeroEntity;
  private readonly playerController: PlayerController;

  private activeMode: GameModeId;
  private regionId: number;
  private subZoneId: string;
  private difficulty: DifficultyId;
  private renderQuality: RenderQualityId;
  private lastStandardRenderQuality: Exclude<RenderQualityId, 'LowRender'>;
  private cameraTarget: CameraTarget;
  private cameraFollowsHero = true;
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
    this.lastStandardRenderQuality =
      this.renderQuality === 'LowRender' ? 'High' : this.renderQuality;

    this.lowCrownFloorPad = createLowCrownFloorPad(options.initialFloorPad);
    this.worldColliders = [this.lowCrownFloorPad];
    this.floorPadRenderer = new LowCrownFloorPadRenderer();
    this.collisionSolver = new CollisionSolver();
    this.hero = new HeroEntity({
      x: this.lowCrownFloorPad.x + this.lowCrownFloorPad.width * 0.5,
      y:
        this.lowCrownFloorPad.y -
        HERO_ENTITY_DEFAULTS.HITBOX_HEIGHT * 0.5,
      grounded: true,
      bus: this.bus,
    });
    this.collisionSolver.resolveMovement(this.hero, 0, this.worldColliders);

    this.cameraTarget = {
      x: this.hero.x,
      y: this.hero.y,
      vx: this.hero.vx,
      vy: this.hero.vy,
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
    this.inputManager = new InputManager({
      canvas: this.canvas,
      camera: this.camera,
      virtualWidth: this.canvas.width,
      virtualHeight: this.canvas.height,
    });
    this.inputBuffer = new InputBuffer();
    this.playerController = new PlayerController({
      hero: this.hero,
      inputManager: this.inputManager,
      inputBuffer: this.inputBuffer,
      collisionSolver: this.collisionSolver,
      bus: this.bus,
    });
    this.parallaxRenderer = new ParallaxRenderer(
      options.initialParallaxPalette ?? LOW_CROWN_PARALLAX_PALETTE,
      this.canvas.width,
      this.canvas.height
    );

    this.loop = new GameLoop({
      fixedDt: ENGINE_CONSTANTS.FIXED_TIMESTEP_SEC,
      maxFrameDelta: ENGINE_CONSTANTS.MAX_FRAME_DELTA_SEC,
      bus: this.bus,
      onUpdate: (dt, tickCount) => {
        this.lastTickCount = tickCount;
        this.inputManager.update(dt);
        this.inputBuffer.update(dt, this.inputManager);
        if (this.inputManager.wasActionJustPressed('toggleLowRender')) {
          const nextQuality: RenderQualityId =
            this.renderQuality === 'LowRender'
              ? this.lastStandardRenderQuality
              : 'LowRender';
          this.setRenderQuality(nextQuality, false);
        }

        const worldBounds = this.camera.getWorldBounds();
        this.playerController.update(dt, this.worldColliders, {
          minX: worldBounds.minX,
          maxX: worldBounds.minX + worldBounds.width,
          minY: worldBounds.minY,
          clampBottom: false,
        });
        if (this.hero.y > worldBounds.minY + worldBounds.height + 64) {
          this.hero.x = this.lowCrownFloorPad.x + this.lowCrownFloorPad.width * 0.5;
          this.hero.vx = 0;
          this.hero.placeFeetOnFloor(this.lowCrownFloorPad.y);
          this.hero.setState('GroundIdle');
          this.playerController.resetMotionState();
        }

        if (this.cameraFollowsHero) {
          this.cameraTarget = {
            x: this.hero.x,
            y: this.hero.y,
            vx: this.hero.vx,
            vy: this.hero.vy,
          };
        }
        this.camera.update(dt, this.cameraTarget);
        this.inputManager.endStep();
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
    this.inputBuffer.clear();
  }

  public resume(reason = 'manual'): void {
    this.loop.resume(reason);
  }

  public destroy(): void {
    this.destroyed = true;
    this.loop.stop();
    this.inputBuffer.clear();
    this.inputManager.destroy();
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

  public getInputManager(): InputManager {
    return this.inputManager;
  }

  public getInputBuffer(): InputBuffer {
    return this.inputBuffer;
  }

  public getCollisionSolver(): CollisionSolver {
    return this.collisionSolver;
  }

  public getPlayerController(): PlayerController {
    return this.playerController;
  }

  public getHero(): HeroEntity {
    return this.hero;
  }

  public getLowCrownFloorPad(): SolidFloorPad {
    return { ...this.lowCrownFloorPad };
  }

  public getFloorPads(): readonly SolidFloorPad[] {
    return [...this.worldColliders];
  }

  public addFloorPad(pad: SolidFloorPad): void {
    this.worldColliders.push(pad);
  }

  public setWorldColliders(colliders: readonly SolidFloorPad[]): void {
    this.worldColliders.length = 0;
    for (const col of colliders) {
      this.worldColliders.push(col);
    }
  }

  public getSafeThrustAimVector(
    originWorldX: number,
    originWorldY: number,
    facing: 1 | -1 = 1
  ): ThrustAimVector {
    const rawAim = this.inputManager.getThrustAimVector(
      originWorldX,
      originWorldY,
      facing
    );
    return resolveSafeThrustAim(rawAim, facing);
  }

  public getParallaxRenderer(): ParallaxRenderer {
    return this.parallaxRenderer;
  }

  public setParallaxPalette(palette: ParallaxPalette): void {
    this.parallaxRenderer.setPalette(palette);
  }

  public setCameraFollowHero(follow: boolean): void {
    this.cameraFollowsHero = follow;
  }

  public setCameraTarget(target: CameraTarget, snap = false): void {
    this.cameraFollowsHero = false;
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

  public getMode(): GameModeId {
    return this.activeMode;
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

  public getDifficulty(): DifficultyId {
    return this.difficulty;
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

  public getRenderQuality(): RenderQualityId {
    return this.renderQuality;
  }

  public setRenderQuality(
    quality: RenderQualityId,
    autoAdapted = false
  ): void {
    if (quality !== 'LowRender') {
      this.lastStandardRenderQuality = quality;
    }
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
      heroSpriteSize: this.hero.spriteSize,
      floorY: this.lowCrownFloorPad.y,
      player: this.hero.getQaPlayerSnapshot(),
      worldBounds: {
        minX: bounds.minX,
        maxX: bounds.minX + bounds.width,
        minY: bounds.minY,
        maxY: bounds.minY + bounds.height,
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
    const tick = snapshot.tickCount || this.lastTickCount;

    this.parallaxRenderer.renderBackground(
      ctx,
      this.camera,
      this.renderQuality,
      tick
    );

    this.camera.applyTransform(ctx);
    for (let i = 0; i < this.worldColliders.length; i += 1) {
      this.floorPadRenderer.renderPad(
        ctx,
        this.worldColliders[i],
        this.renderQuality
      );
    }
    this.hero.render(ctx, tick);
    this.camera.restoreTransform(ctx);

    this.parallaxRenderer.renderForegroundAccents(
      ctx,
      this.camera,
      this.renderQuality
    );
  }
}
