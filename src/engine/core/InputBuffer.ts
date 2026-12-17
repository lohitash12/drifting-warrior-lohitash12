import type { InputAction, InputManager } from './InputManager';

export const INPUT_BUFFER_WINDOW_MS = 120;
export const INPUT_BUFFER_WINDOW_SEC = INPUT_BUFFER_WINDOW_MS / 1000;
const EXPIRY_EPSILON_SEC = 1e-6;

export const CORE_BUFFERED_ACTIONS = [
  'groundJump',
  'pulseThrust',
  'hatThrow',
  'interact',
] as const satisfies readonly InputAction[];

export const DEFAULT_BUFFERED_ACTIONS = [
  'groundJump',
  'pulseThrust',
  'hatThrow',
  'interact',
  'attack',
  'artResonance',
  'artAirDash',
  'artShieldAura',
  'heal',
] as const satisfies readonly InputAction[];

export interface InputBufferOptions {
  windowMs?: number;
  windowSec?: number;
  actions?: readonly InputAction[];
}

export interface BufferedActionSnapshot {
  action: InputAction;
  remainingSec: number;
  elapsedSec: number;
  durationSec: number;
}

interface BufferedActionEntry {
  remainingSec: number;
  elapsedSec: number;
  durationSec: number;
}

function resolveDefaultWindowSec(options: InputBufferOptions): number {
  if (
    options.windowSec !== undefined &&
    Number.isFinite(options.windowSec) &&
    options.windowSec > 0
  ) {
    return options.windowSec;
  }
  if (
    options.windowMs !== undefined &&
    Number.isFinite(options.windowMs) &&
    options.windowMs > 0
  ) {
    return options.windowMs / 1000;
  }
  return INPUT_BUFFER_WINDOW_SEC;
}

export class InputBuffer {
  private readonly defaultWindowSec: number;
  private readonly trackedActions: Set<InputAction>;
  private readonly entries = new Map<InputAction, BufferedActionEntry>();

  public constructor(options: InputBufferOptions = {}) {
    this.defaultWindowSec = resolveDefaultWindowSec(options);
    const initialActions = options.actions ?? DEFAULT_BUFFERED_ACTIONS;
    this.trackedActions = new Set<InputAction>(initialActions);
  }

  public update(
    dt: number,
    input?: Pick<InputManager, 'wasActionJustPressed'> | null
  ): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (safeDt > 0 && this.entries.size > 0) {
      for (const [action, entry] of this.entries.entries()) {
        entry.remainingSec -= safeDt;
        entry.elapsedSec += safeDt;
        if (entry.remainingSec <= EXPIRY_EPSILON_SEC) {
          this.entries.delete(action);
        }
      }
    }

    if (input) {
      for (const action of this.trackedActions) {
        if (input.wasActionJustPressed(action)) {
          this.bufferAction(action);
        }
      }
    }
  }

  public bufferAction(action: InputAction, durationSec?: number): void {
    const safeDuration =
      durationSec !== undefined &&
      Number.isFinite(durationSec) &&
      durationSec > 0
        ? durationSec
        : this.defaultWindowSec;
    this.entries.set(action, {
      remainingSec: safeDuration,
      elapsedSec: 0,
      durationSec: safeDuration,
    });
  }

  public hasBuffered(action: InputAction, maxAgeSec?: number): boolean {
    const entry = this.entries.get(action);
    if (!entry || entry.remainingSec <= EXPIRY_EPSILON_SEC) {
      return false;
    }
    if (maxAgeSec !== undefined) {
      if (!Number.isFinite(maxAgeSec) || maxAgeSec <= EXPIRY_EPSILON_SEC) {
        return false;
      }
      if (entry.elapsedSec >= maxAgeSec - EXPIRY_EPSILON_SEC) {
        return false;
      }
    }
    return true;
  }

  public consumeBuffered(action: InputAction, maxAgeSec?: number): boolean {
    if (!this.hasBuffered(action, maxAgeSec)) {
      return false;
    }
    this.entries.delete(action);
    return true;
  }

  public consumeFirstBuffered(
    actions: readonly InputAction[],
    maxAgeSec?: number
  ): InputAction | null {
    for (const action of actions) {
      if (this.consumeBuffered(action, maxAgeSec)) {
        return action;
      }
    }
    return null;
  }

  public getRemainingTimeSec(action: InputAction): number {
    const entry = this.entries.get(action);
    if (!entry || entry.remainingSec <= EXPIRY_EPSILON_SEC) {
      return 0;
    }
    return entry.remainingSec;
  }

  public getElapsedTimeSec(action: InputAction): number {
    const entry = this.entries.get(action);
    if (!entry || entry.remainingSec <= EXPIRY_EPSILON_SEC) {
      return 0;
    }
    return entry.elapsedSec;
  }

  public clear(action?: InputAction): void {
    if (action !== undefined) {
      this.entries.delete(action);
      return;
    }
    this.entries.clear();
  }

  public getDefaultWindowSec(): number {
    return this.defaultWindowSec;
  }

  public getDefaultWindowMs(): number {
    return Math.round(this.defaultWindowSec * 1000);
  }

  public getTrackedActions(): InputAction[] {
    return Array.from(this.trackedActions);
  }

  public getSnapshot(): BufferedActionSnapshot[] {
    const snapshot: BufferedActionSnapshot[] = [];
    for (const [action, entry] of this.entries.entries()) {
      if (entry.remainingSec > EXPIRY_EPSILON_SEC) {
        snapshot.push({
          action,
          remainingSec: entry.remainingSec,
          elapsedSec: entry.elapsedSec,
          durationSec: entry.durationSec,
        });
      }
    }
    return snapshot;
  }
}
