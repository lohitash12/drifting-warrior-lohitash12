import { ENGINE_CONSTANTS } from '../constants';
import type { Camera } from './Camera';

export const KEYBINDS_STORAGE_KEY = 'dw_keybinds_v1';

export const INPUT_ACTIONS = [
  'moveLeft',
  'moveRight',
  'lookUp',
  'lookDown',
  'groundJump',
  'pulseThrust',
  'airBrake',
  'hatThrow',
  'attack',
  'interact',
  'heal',
  'artResonance',
  'artAirDash',
  'artShieldAura',
  'hotbar1',
  'hotbar2',
  'hotbar3',
  'hotbar4',
  'hotbar5',
  'hotbar6',
  'hotbar7',
  'hotbar8',
  'hotbar9',
  'inventory',
  'atlas',
  'journal',
  'hints',
  'toggleLowRender',
  'photoMode',
  'pause',
] as const;

export type InputAction = (typeof INPUT_ACTIONS)[number];

export type PointerKind = 'none' | 'mouse' | 'touch';

export type TouchPointerRole = 'movement' | 'aim' | 'button';

export type ThrustAimSource =
  | 'second_finger'
  | 'touch_arrow'
  | 'mouse_cursor'
  | 'keyboard_direction'
  | 'facing_fallback';

export interface MousePointerState {
  hasPointer: boolean;
  clientX: number;
  clientY: number;
  virtualX: number;
  virtualY: number;
  worldX: number;
  worldY: number;
}

export interface TouchPointerState {
  pointerId: number;
  role: TouchPointerRole;
  originVirtualX: number;
  originVirtualY: number;
  virtualX: number;
  virtualY: number;
  worldX: number;
  worldY: number;
  startedAtMs: number;
}

export interface ThrustAimVector {
  x: number;
  y: number;
  source: ThrustAimSource;
  targetWorldX?: number;
  targetWorldY?: number;
}

export interface InputManagerOptions {
  canvas?: HTMLCanvasElement | null;
  camera?: Camera | null;
  virtualWidth?: number;
  virtualHeight?: number;
  initialKeybinds?: Partial<Record<string, string>>;
  loadSavedKeybinds?: boolean;
  touchStickRadiusPx?: number;
  touchStickDeadzone?: number;
  touchMoveZoneMaxX?: number;
  touchMoveZoneMinY?: number;
}

export const DEFAULT_KEYBINDS: Readonly<Record<InputAction, string>> = {
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  lookUp: 'KeyW',
  lookDown: 'KeyS',
  groundJump: 'Space',
  pulseThrust: 'KeyT',
  airBrake: 'ShiftLeft',
  hatThrow: 'KeyE',
  attack: 'KeyJ',
  interact: 'KeyF',
  heal: 'KeyQ',
  artResonance: 'KeyR',
  artAirDash: 'KeyC',
  artShieldAura: 'KeyV',
  hotbar1: 'Digit1',
  hotbar2: 'Digit2',
  hotbar3: 'Digit3',
  hotbar4: 'Digit4',
  hotbar5: 'Digit5',
  hotbar6: 'Digit6',
  hotbar7: 'Digit7',
  hotbar8: 'Digit8',
  hotbar9: 'Digit9',
  inventory: 'KeyI',
  atlas: 'KeyM',
  journal: 'KeyB',
  hints: 'KeyH',
  toggleLowRender: 'F8',
  photoMode: 'F9',
  pause: 'Escape',
};

export const DEFAULT_SECONDARY_ALIASES: Readonly<
  Partial<Record<InputAction, readonly string[]>>
> = {
  moveLeft: ['ArrowLeft'],
  moveRight: ['ArrowRight'],
  lookUp: ['ArrowUp'],
  lookDown: ['ArrowDown'],
  airBrake: ['ShiftRight'],
  attack: ['MouseLeft'],
  hatThrow: ['MouseRight'],
};

const HOTBAR_ACTIONS: readonly InputAction[] = [
  'hotbar1',
  'hotbar2',
  'hotbar3',
  'hotbar4',
  'hotbar5',
  'hotbar6',
  'hotbar7',
  'hotbar8',
  'hotbar9',
];

const PREVENT_DEFAULT_CODES = new Set<string>([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'F8',
  'F9',
]);

const ACTION_SET = new Set<string>(INPUT_ACTIONS);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isInputAction(value: string): value is InputAction {
  return ACTION_SET.has(value);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

function normalizeVectorWithFallback(
  dx: number,
  dy: number,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return { x: fallbackX, y: fallbackY };
  }
  const len = Math.hypot(dx, dy);
  if (!Number.isFinite(len) || len <= 1e-6) {
    return { x: fallbackX, y: fallbackY };
  }
  return { x: dx / len, y: dy / len };
}

export class InputManager {
  private canvas: HTMLCanvasElement | null = null;
  private camera: Camera | null = null;
  private virtualWidth: number;
  private virtualHeight: number;

  private readonly touchStickRadiusPx: number;
  private readonly touchStickDeadzone: number;
  private readonly touchMoveZoneMaxX: number;
  private readonly touchMoveZoneMinY: number;
  private readonly supportsPointerEvents: boolean;

  private primaryKeybinds: Record<InputAction, string>;
  private readonly codeToAction = new Map<string, InputAction>();
  private readonly pressedCodes = new Set<string>();
  private readonly virtualActionSources = new Map<InputAction, Set<string>>();
  private readonly activeActions = new Set<InputAction>();
  private readonly pendingJustPressed = new Set<InputAction>();
  private readonly pendingJustReleased = new Set<InputAction>();

  private readonly touchPointers = new Map<number, TouchPointerState>();
  private touchArrowVector: { x: number; y: number } = { x: 0, y: 0 };
  private externalTouchStickActive = false;
  private lastPointerKind: PointerKind = 'none';
  private mousePointer: MousePointerState;

  private pendingWheelSteps = 0;
  private attached = false;
  private destroyed = false;

  public constructor(options: InputManagerOptions = {}) {
    this.virtualWidth =
      options.virtualWidth !== undefined && options.virtualWidth > 0
        ? options.virtualWidth
        : ENGINE_CONSTANTS.VIRTUAL_WIDTH;
    this.virtualHeight =
      options.virtualHeight !== undefined && options.virtualHeight > 0
        ? options.virtualHeight
        : ENGINE_CONSTANTS.VIRTUAL_HEIGHT;
    this.touchStickRadiusPx = Math.max(8, options.touchStickRadiusPx ?? 40);
    this.touchStickDeadzone = clamp(options.touchStickDeadzone ?? 0.15, 0, 0.8);
    this.touchMoveZoneMaxX =
      options.touchMoveZoneMaxX ?? Math.round(this.virtualWidth * 0.35);
    this.touchMoveZoneMinY =
      options.touchMoveZoneMinY ?? Math.round(this.virtualHeight * 0.45);
    this.supportsPointerEvents =
      typeof window !== 'undefined' && 'PointerEvent' in window;

    this.camera = options.camera ?? null;
    this.primaryKeybinds = { ...DEFAULT_KEYBINDS };
    this.mousePointer = {
      hasPointer: false,
      clientX: 0,
      clientY: 0,
      virtualX: this.virtualWidth * 0.5,
      virtualY: this.virtualHeight * 0.5,
      worldX: this.virtualWidth * 0.5,
      worldY: this.virtualHeight * 0.5,
    };

    if (options.loadSavedKeybinds !== false) {
      this.loadKeybindsFromStorage();
    }
    if (options.initialKeybinds) {
      this.importKeybinds(options.initialKeybinds, false);
    }
    this.rebuildCodeLookup();

    if (options.canvas) {
      this.attach(options.canvas);
    }
  }

  public attach(canvas: HTMLCanvasElement): void {
    if (this.destroyed) {
      return;
    }
    if (this.canvas === canvas && this.attached) {
      return;
    }
    this.detach();
    this.canvas = canvas;
    this.attachListeners();
  }

  public detach(): void {
    if (this.attached) {
      this.detachListeners();
    }
    this.canvas = null;
    this.resetHeldInputs();
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.detach();
    this.destroyed = true;
  }

  public setCamera(camera: Camera | null): void {
    this.camera = camera;
    this.refreshPointerWorldCoordinates();
  }

  public setVirtualDimensions(width: number, height: number): void {
    if (Number.isFinite(width) && width > 0) {
      this.virtualWidth = width;
    }
    if (Number.isFinite(height) && height > 0) {
      this.virtualHeight = height;
    }
    this.refreshPointerWorldCoordinates();
  }

  public update(_dt: number): void {
    this.refreshPointerWorldCoordinates();
  }

  public endStep(): void {
    this.pendingJustPressed.clear();
    this.pendingJustReleased.clear();
    this.pendingWheelSteps = 0;
  }

  public resetHeldInputs(): void {
    const previouslyActive = Array.from(this.activeActions);
    this.pressedCodes.clear();
    this.virtualActionSources.clear();
    this.touchPointers.clear();
    this.touchArrowVector = { x: 0, y: 0 };
    this.externalTouchStickActive = false;
    this.activeActions.clear();
    this.pendingJustPressed.clear();
    for (const action of previouslyActive) {
      this.pendingJustReleased.add(action);
    }
  }

  public isActionDown(action: InputAction): boolean {
    return this.activeActions.has(action);
  }

  public wasActionJustPressed(action: InputAction): boolean {
    return this.pendingJustPressed.has(action);
  }

  public wasActionJustReleased(action: InputAction): boolean {
    return this.pendingJustReleased.has(action);
  }

  public getHorizontalAxis(): number {
    const keyX =
      (this.isActionDown('moveRight') ? 1 : 0) -
      (this.isActionDown('moveLeft') ? 1 : 0);
    if (keyX !== 0) {
      return keyX;
    }
    if (this.touchArrowVector.x !== 0) {
      return clamp(this.touchArrowVector.x, -1, 1);
    }
    return 0;
  }

  public getVerticalAxis(): number {
    const keyY =
      (this.isActionDown('lookDown') ? 1 : 0) -
      (this.isActionDown('lookUp') ? 1 : 0);
    if (keyY !== 0) {
      return keyY;
    }
    if (this.touchArrowVector.y !== 0) {
      return clamp(this.touchArrowVector.y, -1, 1);
    }
    return 0;
  }

  public getRequestedHotbarSlot(): number | null {
    for (let i = 0; i < HOTBAR_ACTIONS.length; i += 1) {
      if (this.wasActionJustPressed(HOTBAR_ACTIONS[i])) {
        return i;
      }
    }
    return null;
  }

  public getWheelSteps(): number {
    return this.pendingWheelSteps;
  }

  public consumeWheelSteps(): number {
    const steps = this.pendingWheelSteps;
    this.pendingWheelSteps = 0;
    return steps;
  }

  public getLastPointerKind(): PointerKind {
    return this.lastPointerKind;
  }

  public getMousePointer(): Readonly<MousePointerState> {
    return { ...this.mousePointer };
  }

  public getActiveTouchPointers(): TouchPointerState[] {
    return Array.from(this.touchPointers.values(), (pointer) => ({ ...pointer }));
  }

  public getSecondFingerAim(): TouchPointerState | null {
    let latestAim: TouchPointerState | null = null;
    for (const pointer of this.touchPointers.values()) {
      if (pointer.role === 'aim') {
        if (!latestAim || pointer.startedAtMs >= latestAim.startedAtMs) {
          latestAim = pointer;
        }
      }
    }
    return latestAim ? { ...latestAim } : null;
  }

  public getTouchDirectionalVector(): { x: number; y: number } {
    return { ...this.touchArrowVector };
  }

  public getThrustAimVector(
    originWorldX: number,
    originWorldY: number,
    facing: 1 | -1 = 1
  ): ThrustAimVector {
    const safeOriginX = Number.isFinite(originWorldX) ? originWorldX : 0;
    const safeOriginY = Number.isFinite(originWorldY) ? originWorldY : 0;
    const fallback = normalizeVectorWithFallback(facing * 0.45, -0.89, 0.45, -0.89);

    const secondFinger = this.getSecondFingerAim();
    if (secondFinger) {
      const vec = normalizeVectorWithFallback(
        secondFinger.worldX - safeOriginX,
        secondFinger.worldY - safeOriginY,
        fallback.x,
        fallback.y
      );
      return {
        x: vec.x,
        y: vec.y,
        source: 'second_finger',
        targetWorldX: secondFinger.worldX,
        targetWorldY: secondFinger.worldY,
      };
    }

    if (
      Math.hypot(this.touchArrowVector.x, this.touchArrowVector.y) >
      this.touchStickDeadzone
    ) {
      const vec = normalizeVectorWithFallback(
        this.touchArrowVector.x,
        this.touchArrowVector.y,
        fallback.x,
        fallback.y
      );
      return {
        x: vec.x,
        y: vec.y,
        source: 'touch_arrow',
      };
    }

    if (this.mousePointer.hasPointer && this.lastPointerKind === 'mouse') {
      const vec = normalizeVectorWithFallback(
        this.mousePointer.worldX - safeOriginX,
        this.mousePointer.worldY - safeOriginY,
        fallback.x,
        fallback.y
      );
      return {
        x: vec.x,
        y: vec.y,
        source: 'mouse_cursor',
        targetWorldX: this.mousePointer.worldX,
        targetWorldY: this.mousePointer.worldY,
      };
    }

    const keyX = this.getHorizontalAxis();
    const keyY = this.getVerticalAxis();
    if (keyX !== 0 || keyY !== 0) {
      const vec = normalizeVectorWithFallback(keyX, keyY, fallback.x, fallback.y);
      return {
        x: vec.x,
        y: vec.y,
        source: 'keyboard_direction',
      };
    }

    return {
      x: fallback.x,
      y: fallback.y,
      source: 'facing_fallback',
    };
  }

  public setTouchDirectionalInput(x: number, y: number): void {
    const safeX = Number.isFinite(x) ? x : 0;
    const safeY = Number.isFinite(y) ? y : 0;
    const mag = Math.hypot(safeX, safeY);
    this.lastPointerKind = 'touch';
    if (mag <= this.touchStickDeadzone) {
      this.externalTouchStickActive = false;
      this.touchArrowVector = { x: 0, y: 0 };
      this.applyStickActionDirections(0, 0);
      return;
    }
    const scale = mag > 1 ? 1 / mag : 1;
    const clampedX = safeX * scale;
    const clampedY = safeY * scale;
    this.externalTouchStickActive = true;
    this.touchArrowVector = { x: clampedX, y: clampedY };
    this.applyStickActionDirections(clampedX, clampedY);
  }

  public setVirtualAction(
    action: InputAction,
    pressed: boolean,
    sourceId = 'virtual'
  ): void {
    let sources = this.virtualActionSources.get(action);
    if (pressed) {
      if (!sources) {
        sources = new Set<string>();
        this.virtualActionSources.set(action, sources);
      }
      sources.add(sourceId);
    } else if (sources) {
      sources.delete(sourceId);
      if (sources.size === 0) {
        this.virtualActionSources.delete(action);
      }
    }
    this.syncActionState(action);
  }

  public registerExternalTouchPointer(
    pointerId: number,
    role: TouchPointerRole,
    clientX = 0,
    clientY = 0
  ): void {
    const virtual = this.clientToVirtual(clientX, clientY);
    const world = this.virtualToWorld(virtual.x, virtual.y);
    this.lastPointerKind = 'touch';
    this.touchPointers.set(pointerId, {
      pointerId,
      role,
      originVirtualX: virtual.x,
      originVirtualY: virtual.y,
      virtualX: virtual.x,
      virtualY: virtual.y,
      worldX: world.x,
      worldY: world.y,
      startedAtMs: Date.now(),
    });
  }

  public unregisterExternalTouchPointer(pointerId: number): void {
    const existing = this.touchPointers.get(pointerId);
    if (!existing) {
      return;
    }
    this.touchPointers.delete(pointerId);
    if (existing.role === 'movement' && !this.externalTouchStickActive) {
      this.touchArrowVector = { x: 0, y: 0 };
      this.applyStickActionDirections(0, 0);
    }
  }

  public getKeybinds(): Record<InputAction, string> {
    return { ...this.primaryKeybinds };
  }

  public getActionForCode(code: string): InputAction | null {
    return this.codeToAction.get(code) ?? null;
  }

  public rebindAction(action: InputAction, newCode: string): boolean {
    const normalized = newCode.trim();
    if (!normalized) {
      return false;
    }
    const oldCode = this.primaryKeybinds[action];
    if (oldCode === normalized) {
      return true;
    }
    for (const candidate of INPUT_ACTIONS) {
      if (candidate !== action && this.primaryKeybinds[candidate] === normalized) {
        this.primaryKeybinds[candidate] = oldCode;
        break;
      }
    }
    this.primaryKeybinds[action] = normalized;
    this.rebuildCodeLookup();
    this.saveKeybindsToStorage();
    return true;
  }

  public resetKeybinds(): void {
    this.primaryKeybinds = { ...DEFAULT_KEYBINDS };
    this.rebuildCodeLookup();
    this.saveKeybindsToStorage();
  }

  public importKeybinds(
    overrides: Partial<Record<string, string>>,
    persist = true
  ): void {
    const next: Record<InputAction, string> = { ...DEFAULT_KEYBINDS };
    for (const [rawAction, rawCode] of Object.entries(overrides)) {
      if (!isInputAction(rawAction) || typeof rawCode !== 'string') {
        continue;
      }
      const code = rawCode.trim();
      if (!code) {
        continue;
      }
      const prevCode = next[rawAction];
      if (prevCode === code) {
        continue;
      }
      for (const candidate of INPUT_ACTIONS) {
        if (candidate !== rawAction && next[candidate] === code) {
          next[candidate] = prevCode;
          break;
        }
      }
      next[rawAction] = code;
    }
    this.primaryKeybinds = next;
    this.rebuildCodeLookup();
    if (persist) {
      this.saveKeybindsToStorage();
    }
  }

  public saveKeybindsToStorage(): void {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return;
    }
    try {
      window.localStorage.setItem(
        KEYBINDS_STORAGE_KEY,
        JSON.stringify(this.primaryKeybinds)
      );
    } catch {
      // Ignore storage quota or private-mode errors safely.
    }
  }

  public loadKeybindsFromStorage(): void {
    if (typeof window === 'undefined' || !('localStorage' in window)) {
      return;
    }
    try {
      const raw = window.localStorage.getItem(KEYBINDS_STORAGE_KEY);
      if (!raw) {
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        this.importKeybinds(parsed as Partial<Record<string, string>>, false);
      }
    } catch {
      // Ignore malformed storage entries safely.
    }
  }

  private attachListeners(): void {
    if (this.attached || typeof window === 'undefined') {
      return;
    }
    this.attached = true;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (this.supportsPointerEvents) {
      this.canvas?.addEventListener('pointerdown', this.onPointerDown);
      window.addEventListener('pointermove', this.onPointerMove);
      window.addEventListener('pointerup', this.onPointerUp);
      window.addEventListener('pointercancel', this.onPointerCancel);
    } else {
      this.canvas?.addEventListener('mousedown', this.onMouseDown);
      window.addEventListener('mousemove', this.onMouseMove);
      window.addEventListener('mouseup', this.onMouseUp);
    }

    this.canvas?.addEventListener('contextmenu', this.onContextMenu);
    this.canvas?.addEventListener('wheel', this.onWheel, { passive: false });
  }

  private detachListeners(): void {
    if (!this.attached || typeof window === 'undefined') {
      return;
    }
    this.attached = false;

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (this.supportsPointerEvents) {
      this.canvas?.removeEventListener('pointerdown', this.onPointerDown);
      window.removeEventListener('pointermove', this.onPointerMove);
      window.removeEventListener('pointerup', this.onPointerUp);
      window.removeEventListener('pointercancel', this.onPointerCancel);
    } else {
      this.canvas?.removeEventListener('mousedown', this.onMouseDown);
      window.removeEventListener('mousemove', this.onMouseMove);
      window.removeEventListener('mouseup', this.onMouseUp);
    }

    this.canvas?.removeEventListener('contextmenu', this.onContextMenu);
    this.canvas?.removeEventListener('wheel', this.onWheel);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const action = this.codeToAction.get(event.code);
    if (!action) {
      return;
    }
    if (isEditableElement(event.target) && action !== 'pause') {
      return;
    }
    if (PREVENT_DEFAULT_CODES.has(event.code) || action === 'toggleLowRender') {
      event.preventDefault();
    }
    if (event.repeat && this.pressedCodes.has(event.code)) {
      return;
    }
    this.pressedCodes.add(event.code);
    this.syncActionState(action);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    if (!this.pressedCodes.has(event.code)) {
      return;
    }
    this.pressedCodes.delete(event.code);
    const action = this.codeToAction.get(event.code);
    if (action) {
      this.syncActionState(action);
    }
  };

  private readonly onWindowBlur = (): void => {
    this.resetHeldInputs();
  };

  private readonly onVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.resetHeldInputs();
    }
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (event.deltaY === 0) {
      return;
    }
    event.preventDefault();
    this.pendingWheelSteps += event.deltaY > 0 ? 1 : -1;
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      this.handleTouchPointerDown(event);
      return;
    }
    this.updateMousePosition(event.clientX, event.clientY);
    const mouseCode = this.mouseButtonToCode(event.button);
    if (!mouseCode) {
      return;
    }
    if (event.button === 2) {
      event.preventDefault();
    }
    this.pressedCodes.add(mouseCode);
    const action = this.codeToAction.get(mouseCode);
    if (action) {
      this.syncActionState(action);
    }
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      this.handleTouchPointerMove(event);
      return;
    }
    this.updateMousePosition(event.clientX, event.clientY);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      this.handleTouchPointerUp(event.pointerId);
      return;
    }
    this.updateMousePosition(event.clientX, event.clientY);
    const mouseCode = this.mouseButtonToCode(event.button);
    if (!mouseCode) {
      return;
    }
    if (this.pressedCodes.delete(mouseCode)) {
      const action = this.codeToAction.get(mouseCode);
      if (action) {
        this.syncActionState(action);
      }
    }
  };

  private readonly onPointerCancel = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      this.handleTouchPointerUp(event.pointerId);
      return;
    }
    const mouseCode = this.mouseButtonToCode(event.button);
    if (mouseCode && this.pressedCodes.delete(mouseCode)) {
      const action = this.codeToAction.get(mouseCode);
      if (action) {
        this.syncActionState(action);
      }
    }
  };

  private readonly onMouseDown = (event: MouseEvent): void => {
    this.updateMousePosition(event.clientX, event.clientY);
    const mouseCode = this.mouseButtonToCode(event.button);
    if (!mouseCode) {
      return;
    }
    if (event.button === 2) {
      event.preventDefault();
    }
    this.pressedCodes.add(mouseCode);
    const action = this.codeToAction.get(mouseCode);
    if (action) {
      this.syncActionState(action);
    }
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    this.updateMousePosition(event.clientX, event.clientY);
  };

  private readonly onMouseUp = (event: MouseEvent): void => {
    this.updateMousePosition(event.clientX, event.clientY);
    const mouseCode = this.mouseButtonToCode(event.button);
    if (!mouseCode) {
      return;
    }
    if (this.pressedCodes.delete(mouseCode)) {
      const action = this.codeToAction.get(mouseCode);
      if (action) {
        this.syncActionState(action);
      }
    }
  };

  private handleTouchPointerDown(event: PointerEvent): void {
    const virtual = this.clientToVirtual(event.clientX, event.clientY);
    const world = this.virtualToWorld(virtual.x, virtual.y);
    this.lastPointerKind = 'touch';

    const hasMovementPointer = this.hasActiveMovementTouchPointer();
    const inMovementZone =
      virtual.x <= this.touchMoveZoneMaxX && virtual.y >= this.touchMoveZoneMinY;
    const role: TouchPointerRole =
      !hasMovementPointer && !this.externalTouchStickActive && inMovementZone
        ? 'movement'
        : 'aim';

    this.touchPointers.set(event.pointerId, {
      pointerId: event.pointerId,
      role,
      originVirtualX: virtual.x,
      originVirtualY: virtual.y,
      virtualX: virtual.x,
      virtualY: virtual.y,
      worldX: world.x,
      worldY: world.y,
      startedAtMs: Date.now(),
    });
  }

  private handleTouchPointerMove(event: PointerEvent): void {
    const pointer = this.touchPointers.get(event.pointerId);
    if (!pointer) {
      return;
    }
    const virtual = this.clientToVirtual(event.clientX, event.clientY);
    const world = this.virtualToWorld(virtual.x, virtual.y);
    pointer.virtualX = virtual.x;
    pointer.virtualY = virtual.y;
    pointer.worldX = world.x;
    pointer.worldY = world.y;

    if (pointer.role === 'movement') {
      const rawDx = (virtual.x - pointer.originVirtualX) / this.touchStickRadiusPx;
      const rawDy = (virtual.y - pointer.originVirtualY) / this.touchStickRadiusPx;
      const mag = Math.hypot(rawDx, rawDy);
      if (mag <= this.touchStickDeadzone) {
        this.touchArrowVector = { x: 0, y: 0 };
        this.applyStickActionDirections(0, 0);
      } else {
        const scale = mag > 1 ? 1 / mag : 1;
        const stickX = rawDx * scale;
        const stickY = rawDy * scale;
        this.touchArrowVector = { x: stickX, y: stickY };
        this.applyStickActionDirections(stickX, stickY);
      }
    }
  }

  private handleTouchPointerUp(pointerId: number): void {
    const pointer = this.touchPointers.get(pointerId);
    if (!pointer) {
      return;
    }
    this.touchPointers.delete(pointerId);
    if (pointer.role === 'movement' && !this.externalTouchStickActive) {
      this.touchArrowVector = { x: 0, y: 0 };
      this.applyStickActionDirections(0, 0);
    }
  }

  private hasActiveMovementTouchPointer(): boolean {
    for (const pointer of this.touchPointers.values()) {
      if (pointer.role === 'movement') {
        return true;
      }
    }
    return false;
  }

  private applyStickActionDirections(x: number, y: number): void {
    this.setVirtualAction('moveLeft', x < -0.25, 'touch_stick');
    this.setVirtualAction('moveRight', x > 0.25, 'touch_stick');
    this.setVirtualAction('lookUp', y < -0.35, 'touch_stick');
    this.setVirtualAction('lookDown', y > 0.35, 'touch_stick');
  }

  private updateMousePosition(clientX: number, clientY: number): void {
    const safeClientX = Number.isFinite(clientX) ? clientX : this.mousePointer.clientX;
    const safeClientY = Number.isFinite(clientY) ? clientY : this.mousePointer.clientY;
    const virtual = this.clientToVirtual(safeClientX, safeClientY);
    const world = this.virtualToWorld(virtual.x, virtual.y);

    this.lastPointerKind = 'mouse';
    this.mousePointer = {
      hasPointer: true,
      clientX: safeClientX,
      clientY: safeClientY,
      virtualX: virtual.x,
      virtualY: virtual.y,
      worldX: world.x,
      worldY: world.y,
    };
  }

  private refreshPointerWorldCoordinates(): void {
    if (this.mousePointer.hasPointer) {
      const world = this.virtualToWorld(
        this.mousePointer.virtualX,
        this.mousePointer.virtualY
      );
      this.mousePointer.worldX = world.x;
      this.mousePointer.worldY = world.y;
    }
    for (const pointer of this.touchPointers.values()) {
      const world = this.virtualToWorld(pointer.virtualX, pointer.virtualY);
      pointer.worldX = world.x;
      pointer.worldY = world.y;
    }
  }

  private clientToVirtual(
    clientX: number,
    clientY: number
  ): { x: number; y: number } {
    const safeX = Number.isFinite(clientX) ? clientX : this.virtualWidth * 0.5;
    const safeY = Number.isFinite(clientY) ? clientY : this.virtualHeight * 0.5;
    if (!this.canvas) {
      return { x: safeX, y: safeY };
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { x: safeX, y: safeY };
    }
    return {
      x: ((safeX - rect.left) / rect.width) * this.virtualWidth,
      y: ((safeY - rect.top) / rect.height) * this.virtualHeight,
    };
  }

  private virtualToWorld(
    virtualX: number,
    virtualY: number
  ): { x: number; y: number } {
    if (this.camera) {
      return this.camera.screenToWorld(virtualX, virtualY);
    }
    return { x: virtualX, y: virtualY };
  }

  private mouseButtonToCode(button: number): string | null {
    if (button === 0) {
      return 'MouseLeft';
    }
    if (button === 2) {
      return 'MouseRight';
    }
    return null;
  }

  private rebuildCodeLookup(): void {
    this.codeToAction.clear();
    for (const action of INPUT_ACTIONS) {
      const code = this.primaryKeybinds[action];
      if (code) {
        this.codeToAction.set(code, action);
      }
    }
    for (const action of INPUT_ACTIONS) {
      const aliases = DEFAULT_SECONDARY_ALIASES[action];
      if (!aliases) {
        continue;
      }
      for (const aliasCode of aliases) {
        if (!this.codeToAction.has(aliasCode)) {
          this.codeToAction.set(aliasCode, action);
        }
      }
    }
    for (const action of INPUT_ACTIONS) {
      this.syncActionState(action);
    }
  }

  private isActionPhysicallyActive(action: InputAction): boolean {
    for (const code of this.pressedCodes) {
      if (this.codeToAction.get(code) === action) {
        return true;
      }
    }
    const virtualSources = this.virtualActionSources.get(action);
    return virtualSources !== undefined && virtualSources.size > 0;
  }

  private syncActionState(action: InputAction): void {
    const wasActive = this.activeActions.has(action);
    const nowActive = this.isActionPhysicallyActive(action);
    if (!wasActive && nowActive) {
      this.activeActions.add(action);
      this.pendingJustPressed.add(action);
    } else if (wasActive && !nowActive) {
      this.activeActions.delete(action);
      this.pendingJustReleased.add(action);
    }
  }
}
