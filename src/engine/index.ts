export { ENGINE_CONSTANTS } from './constants';
export { CAMERA_DEFAULTS, Camera } from './core/Camera';
export type {
  CameraOptions,
  CameraTarget,
  CameraViewportBounds,
  CameraWorldBounds,
  CameraZoomMode,
} from './core/Camera';
export { EventBus, eventBus } from './core/EventBus';
export type {
  EmitArgs,
  EngineEventMap,
  EventHandler,
  Unsubscribe,
} from './core/EventBus';
export { DEFAULT_MAX_SUB_STEPS, FIXED_TIMESTEP_SEC, GameLoop, MAX_FRAME_DELTA_SEC } from './core/GameLoop';
export type {
  GameLoopCallbacks,
  GameLoopOptions,
  GameLoopSnapshot,
} from './core/GameLoop';
export { 
  CORE_BUFFERED_ACTIONS,
  DEFAULT_BUFFERED_ACTIONS,
  INPUT_BUFFER_WINDOW_MS,
  INPUT_BUFFER_WINDOW_SEC,
  InputBuffer,
} from './core/InputBuffer';
export type {
  BufferedActionSnapshot,
  InputBufferOptions,
} from './core/InputBuffer';
export {
  DEFAULT_KEYBINDS,
  DEFAULT_SECONDARY_ALIASES,
  INPUT_ACTIONS,
  InputManager,
  KEYBINDS_STORAGE_KEY,
} from './core/InputManager';
export type {
  InputAction,
  InputManagerOptions,
  MousePointerState,
  PointerKind,
  ThrustAimSource,
  ThrustAimVector,
  TouchPointerRole,
  TouchPointerState,
} from './core/InputManager';
export {
  PixelCanvasEngine,
  computeCanvasDisplayMetrics,
} from './core/PixelCanvasEngine';
export type {
  CanvasDisplayMetrics,
  PixelCanvasEngineOptions,
} from './core/PixelCanvasEngine';
export {
  QaBridge,
  attachQaBridge,
  getQaSnapshot,
  qaBridge,
} from './core/QaBridge';
export type {
  QaBridgeApi,
  QaCameraSnapshot,
  QaHatSnapshot,
  QaPlayerSnapshot,
  QaSnapshot,
  QaSnapshotProvider,
  QaWorldBoundsSnapshot,
} from './core/QaBridge';
export {
  DEFAULT_THRUST_FALLBACK_X,
  DEFAULT_THRUST_FALLBACK_Y,
  DEFAULT_VECTOR_EPSILON,
  clampVec2Magnitude,
  computeOpposingAxis,
  isFiniteVec2,
  normalizeDirectionalInputs,
  resolveSafeThrustAim,
  safeNormalizeVec2,
  vec2Dot,
  vec2Length,
} from './core/Vector2';
export type { DirectionalInputFlags, Vec2 } from './core/Vector2';
export {
  HERO_ENTITY_DEFAULTS,
  HeroEntity,
  LOW_CROWN_FLOOR_PAD,
  LOW_CROWN_FLOOR_PALETTE,
  LowCrownFloorPadRenderer,
  createLowCrownFloorPad,
} from './entities/HeroEntity';
export type {
  FloorPadMaterial,
  HeroBounds,
  HeroEntityOptions,
  LowCrownTileVariant,
  SolidFloorPad,
} from './entities/HeroEntity';
export {
  COLLISION_CONSTANTS,
  CollisionSolver,
  aabbIntersects,
  getBodyBounds,
  getColliderBounds,
  probeGroundSupport,
} from './physics/CollisionSolver';
export type {
  AabbBounds,
  ColliderRect,
  CollisionContact,
  CollisionResult,
  CollisionSolveOptions,
  CollisionWorldLimits,
  PhysicsBody,
} from './physics/CollisionSolver';
export {
  PLAYER_PHYSICS_CONSTANTS,
  PlayerController,
} from './physics/PlayerController';
export type {
  PlayerControllerOptions,
  PlayerPhysicsTelemetry,
  PlayerStepResult,
} from './physics/PlayerController';
export {
  HERO_SPRITE_DIMENSIONS,
  HERO_SPRITE_PALETTE,
  HeroSpriteRenderer,
  createHeroSpriteRenderer,
} from './render/HeroSpriteRenderer';
export type { HeroFacing, HeroRenderPose } from './render/HeroSpriteRenderer';
export {
  PARALLAX_FACTORS,
  PARALLAX_LAYER_SPECS,
  BAYER_2X2,
  LOW_CROWN_PARALLAX_PALETTE,
  ParallaxRenderer,
  computeParallaxOffsetX,
  computeParallaxOffsetY,
  hexToRgb,
  mixHexColors,
} from './render/ParallaxRenderer';
export type {
  ParallaxLayerSpec,
  ParallaxPalette,
} from './render/ParallaxRenderer';
