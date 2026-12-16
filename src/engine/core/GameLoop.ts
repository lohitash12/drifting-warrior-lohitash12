import { eventBus, type EngineEventMap, type EventBus } from './EventBus';

export const FIXED_TIMESTEP_SEC = 1 / 60;
export const MAX_FRAME_DELTA_SEC = 0.05;
export const DEFAULT_MAX_SUB_STEPS = 5;

export interface GameLoopSnapshot {
  running: boolean;
  paused: boolean;
  pauseReason: string | null;
  tickCount: number;
  frameCount: number;
  fps: number;
  fixedDt: number;
  maxFrameDelta: number;
  elapsedSimSec: number;
  lastFrameDeltaSec: number;
  accumulatorSec: number;
}

export interface GameLoopCallbacks {
  onUpdate?: (dt: number, tickCount: number) => void;
  onRender?: (interpolationAlpha: number, snapshot: GameLoopSnapshot) => void;
}

export interface GameLoopOptions extends GameLoopCallbacks {
  fixedDt?: number;
  maxFrameDelta?: number;
  maxSubSteps?: number;
  bus?: EventBus<EngineEventMap> | null;
  emitTickEvents?: boolean;
}

export class GameLoop {
  private readonly fixedDt: number;
  private readonly maxFrameDelta: number;
  private readonly maxSubSteps: number;
  private readonly bus: EventBus<EngineEventMap> | null;
  private readonly emitTickEvents: boolean;
  private readonly frameSamplesMs: number[] = [];
  private readonly maxFpsSamples = 60;
  private readonly fpsWindowMs = 1000;
  private readonly maxFpsSampleDeltaMs = 1000;

  private onUpdate?: (dt: number, tickCount: number) => void;
  private onRender?: (
    interpolationAlpha: number,
    snapshot: GameLoopSnapshot
  ) => void;

  private running = false;
  private paused = false;
  private pauseReason: string | null = null;
  private rafId: number | null = null;
  private lastTimestampMs: number | null = null;
  private accumulatorSec = 0;
  private tickCount = 0;
  private frameCount = 0;
  private elapsedSimSec = 0;
  private lastFrameDeltaSec = 0;
  private fps = 0;
  private frameSamplesSumMs = 0;

  public constructor(options: GameLoopOptions = {}) {
    this.fixedDt =
      options.fixedDt !== undefined &&
      Number.isFinite(options.fixedDt) &&
      options.fixedDt > 0
        ? options.fixedDt
        : FIXED_TIMESTEP_SEC;
    this.maxFrameDelta =
      options.maxFrameDelta !== undefined &&
      Number.isFinite(options.maxFrameDelta) &&
      options.maxFrameDelta > 0
        ? options.maxFrameDelta
        : MAX_FRAME_DELTA_SEC;
    this.maxSubSteps =
      options.maxSubSteps !== undefined &&
      Number.isInteger(options.maxSubSteps) &&
      options.maxSubSteps >= 1
        ? options.maxSubSteps
        : DEFAULT_MAX_SUB_STEPS;
    this.bus = options.bus === undefined ? eventBus : options.bus;
    this.emitTickEvents = options.emitTickEvents ?? true;
    this.onUpdate = options.onUpdate;
    this.onRender = options.onRender;
  }

  public setCallbacks(callbacks: GameLoopCallbacks): void {
    if (callbacks.onUpdate !== undefined) {
      this.onUpdate = callbacks.onUpdate;
    }
    if (callbacks.onRender !== undefined) {
      this.onRender = callbacks.onRender;
    }
  }

  public start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTimestampMs = null;
    this.scheduleNextFrame();
  }

  public stop(): void {
    if (!this.running && this.rafId === null) {
      return;
    }
    this.running = false;
    this.lastTimestampMs = null;
    if (
      this.rafId !== null &&
      typeof globalThis.cancelAnimationFrame === 'function'
    ) {
      globalThis.cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
  }

  public pause(reason = 'manual'): void {
    if (this.paused) {
      return;
    }
    this.paused = true;
    this.pauseReason = reason;
    if (this.bus) {
      this.bus.emit('engine:paused', { paused: true, reason });
    }
  }

  public resume(reason = 'manual'): void {
    if (!this.paused) {
      return;
    }
    this.paused = false;
    this.pauseReason = null;
    this.lastTimestampMs = null;
    if (this.bus) {
      this.bus.emit('engine:paused', { paused: false, reason });
    }
  }

  public togglePause(reason = 'manual'): boolean {
    if (this.paused) {
      this.resume(reason);
    } else {
      this.pause(reason);
    }
    return this.paused;
  }

  public stepTick(): void {
    this.executeFixedStep();
  }

  public reset(): void {
    this.lastTimestampMs = null;
    this.accumulatorSec = 0;
    this.tickCount = 0;
    this.frameCount = 0;
    this.elapsedSimSec = 0;
    this.lastFrameDeltaSec = 0;
    this.fps = 0;
    this.frameSamplesMs.length = 0;
    this.frameSamplesSumMs = 0;
  }

  public advance(rawDeltaSec: number): void {
    const safeRawDelta =
      Number.isFinite(rawDeltaSec) && rawDeltaSec > 0 ? rawDeltaSec : 0;
    const clampedDelta = Math.min(safeRawDelta, this.maxFrameDelta);
    this.lastFrameDeltaSec = clampedDelta;
    this.frameCount += 1;

    const wasRunning = this.running;
    if (!this.paused) {
      this.accumulatorSec += clampedDelta;
      let subSteps = 0;
      while (
        this.accumulatorSec >= this.fixedDt &&
        subSteps < this.maxSubSteps &&
        !this.paused
      ) {
        this.accumulatorSec -= this.fixedDt;
        subSteps += 1;
        this.executeFixedStep();
        if (wasRunning && !this.running) {
          break;
        }
      }
      if (this.accumulatorSec >= this.fixedDt) {
        this.accumulatorSec = this.accumulatorSec % this.fixedDt;
      }
      if (this.accumulatorSec < 0) {
        this.accumulatorSec = 0;
      }
    }

    const alpha = Math.min(1, Math.max(0, this.accumulatorSec / this.fixedDt));
    if (this.onRender) {
      this.onRender(alpha, this.getSnapshot());
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public getTickCount(): number {
    return this.tickCount;
  }

  public getFps(): number {
    return this.fps;
  }

  public getSnapshot(): GameLoopSnapshot {
    return {
      running: this.running,
      paused: this.paused,
      pauseReason: this.pauseReason,
      tickCount: this.tickCount,
      frameCount: this.frameCount,
      fps: this.fps,
      fixedDt: this.fixedDt,
      maxFrameDelta: this.maxFrameDelta,
      elapsedSimSec: this.elapsedSimSec,
      lastFrameDeltaSec: this.lastFrameDeltaSec,
      accumulatorSec: this.accumulatorSec,
    };
  }

  private readonly handleAnimationFrame = (timestampMs: number): void => {
    this.rafId = null;
    if (!this.running) {
      return;
    }

    this.processTimestamp(timestampMs);

    if (this.running) {
      this.scheduleNextFrame();
    }
  };

  private processTimestamp(timestampMs: number): void {
    const validTimestampMs = Number.isFinite(timestampMs) ? timestampMs : 0;
    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = validTimestampMs;
      this.advance(0);
      return;
    }

    const rawDeltaMs = Math.max(0, validTimestampMs - this.lastTimestampMs);
    this.lastTimestampMs = validTimestampMs;
    this.recordFrameSample(rawDeltaMs);
    this.advance(rawDeltaMs / 1000);
  }

  private recordFrameSample(rawDeltaMs: number): void {
    if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) {
      return;
    }
    if (rawDeltaMs > this.maxFpsSampleDeltaMs) {
      this.frameSamplesMs.length = 0;
      this.frameSamplesSumMs = 0;
      return;
    }

    this.frameSamplesMs.push(rawDeltaMs);
    this.frameSamplesSumMs += rawDeltaMs;

    while (
      this.frameSamplesMs.length > this.maxFpsSamples ||
      (this.frameSamplesSumMs > this.fpsWindowMs &&
        this.frameSamplesMs.length > 10)
    ) {
      const oldest = this.frameSamplesMs.shift();
      if (oldest !== undefined) {
        this.frameSamplesSumMs -= oldest;
      }
    }

    if (this.frameSamplesSumMs > 0) {
      const measuredFps =
        (this.frameSamplesMs.length * 1000) / this.frameSamplesSumMs;
      this.fps = Number.isFinite(measuredFps)
        ? Math.round(measuredFps * 10) / 10
        : 0;
    }
  }

  private executeFixedStep(): void {
    this.tickCount += 1;
    this.elapsedSimSec += this.fixedDt;
    if (this.onUpdate) {
      this.onUpdate(this.fixedDt, this.tickCount);
    }
    if (this.bus && this.emitTickEvents) {
      this.bus.emit('engine:tick', {
        tickCount: this.tickCount,
        dt: this.fixedDt,
        fps: this.fps,
      });
    }
  }

  private scheduleNextFrame(): void {
    if (!this.running || this.rafId !== null) {
      return;
    }
    if (typeof globalThis.requestAnimationFrame === 'function') {
      this.rafId = globalThis.requestAnimationFrame(this.handleAnimationFrame);
    }
  }
}
