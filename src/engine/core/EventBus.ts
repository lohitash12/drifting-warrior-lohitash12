export type Unsubscribe = () => void;

export type EventHandler<TPayload = unknown> = (payload: TPayload) => void;

export type EmitArgs<TPayload> = [TPayload] extends [void]
  ? [payload?: TPayload]
  : [payload: TPayload];

export interface EngineEventMap {
  'engine:tick': { tickCount: number; dt: number; fps: number };
  'engine:paused': { paused: boolean; reason: string };
  'engine:modeChanged': { mode: string };
  'render:qualityChanged': {
    quality: 'High' | 'Balanced' | 'LowRender';
    autoAdapted: boolean;
  };
  'settings:difficultyChanged': {
    difficulty: 'Explorer' | 'Balanced' | 'Veteran' | 'Timeless';
  };
  'camera:zoomChanged': { zoom: number };
  'player:stateChanged': { prevState: string; nextState: string };
  'player:staminaChanged': {
    stamina: number;
    maxStamina: number;
    locked: boolean;
  };
  'player:damaged': {
    amount: number;
    hp: number;
    maxHp: number;
    source: string;
  };
  'player:healed': { amount: number; hp: number; maxHp: number };
  'player:respawned': { sanctuaryId: string; x: number; y: number };
  'hat:stateChanged': { state: string; targetId?: string };
  'world:regionChanged': { regionId: number; subZoneId: string };
  'audio:beat': { beatIndex: number; isHalfBeat: boolean; bpm: number };
  'narrative:dialogueOpen': { npcId: string; treeId: string };
  'narrative:dialogueClosed': Record<string, never>;
  'narrative:questUpdated': {
    questId: string;
    status: 'Available' | 'Active' | 'Completed';
  };
  'narrative:fragmentCollected': {
    fragmentId: string;
    genuineCount: number;
    countsTowardSeven: boolean;
  };
  'narrative:aiAwarenessChanged': { stage: 0 | 1 | 2 | 3 | 4 };
  'ui:toast': {
    message: string;
    kind: 'info' | 'warning' | 'achievement' | 'lore';
  };
  'save:completed': { slotId: 1 | 2 | 3; savedAtIso: string };
}

type StoredHandler = (payload: never) => void;

export class EventBus<TEvents extends object = EngineEventMap> {
  private readonly listeners = new Map<
    keyof TEvents,
    Map<StoredHandler, boolean>
  >();

  public on<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>
  ): Unsubscribe {
    return this.subscribe(event, handler, false);
  }

  public once<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>
  ): Unsubscribe {
    return this.subscribe(event, handler, true);
  }

  public off<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>
  ): void {
    const listenersMap = this.listeners.get(event);
    if (!listenersMap) {
      return;
    }
    listenersMap.delete(handler as StoredHandler);
    if (listenersMap.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof TEvents>(
    event: K,
    ...args: EmitArgs<TEvents[K]>
  ): void {
    const listenersMap = this.listeners.get(event);
    if (!listenersMap || listenersMap.size === 0) {
      return;
    }
    const payload = args[0] as TEvents[K];
    const snapshot = Array.from(listenersMap.entries());
    for (const [fn, isOnce] of snapshot) {
      if (!listenersMap.has(fn)) {
        continue;
      }
      if (isOnce) {
        listenersMap.delete(fn);
        if (listenersMap.size === 0) {
          this.listeners.delete(event);
        }
      }
      (fn as (payload: TEvents[K]) => void)(payload);
    }
  }

  public clear(event?: keyof TEvents): void {
    if (event !== undefined) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.clear();
  }

  public listenerCount(event?: keyof TEvents): number {
    if (event !== undefined) {
      return this.listeners.get(event)?.size ?? 0;
    }
    let total = 0;
    for (const listenersMap of this.listeners.values()) {
      total += listenersMap.size;
    }
    return total;
  }

  public eventNames(): Array<keyof TEvents> {
    return Array.from(this.listeners.keys());
  }

  private subscribe<K extends keyof TEvents>(
    event: K,
    handler: EventHandler<TEvents[K]>,
    isOnce: boolean
  ): Unsubscribe {
    let listenersMap = this.listeners.get(event);
    if (!listenersMap) {
      listenersMap = new Map<StoredHandler, boolean>();
      this.listeners.set(event, listenersMap);
    }
    const stored = handler as StoredHandler;
    const existing = listenersMap.get(stored);
    if (existing === undefined) {
      listenersMap.set(stored, isOnce);
    } else if (!isOnce) {
      listenersMap.set(stored, false);
    }
    return () => {
      this.off(event, handler);
    };
  }
}

export const eventBus = new EventBus<EngineEventMap>();
