export { EventBus, eventBus } from './core/EventBus';
export type {
  EmitArgs,
  EngineEventMap,
  EventHandler,
  Unsubscribe,
} from './core/EventBus';
export {
  DEFAULT_MAX_SUB_STEPS,
  FIXED_TIMESTEP_SEC,
  GameLoop,
  MAX_FRAME_DELTA_SEC,
} from './core/GameLoop';
export type {
  GameLoopCallbacks,
  GameLoopOptions,
  GameLoopSnapshot,
} from './core/GameLoop';

export const ENGINE_CONSTANTS = {
  FIXED_TIMESTEP_SEC: 1 / 60,
  MAX_FRAME_DELTA_SEC: 0.05,
  VIRTUAL_WIDTH: 640,
  VIRTUAL_HEIGHT: 360,
  TILE_SIZE: 16,
  DEFAULT_EXPLORATION_ZOOM: 1.4,
  BOSS_ARENA_ZOOM: 1.0,
  MIN_CAMERA_ZOOM: 1.0,
  MAX_CAMERA_ZOOM: 1.6,
  HERO_SPRITE_SIZE: 32,
  HERO_HITBOX_WIDTH: 16,
  HERO_HITBOX_HEIGHT: 18,
  MAX_PARTICLES_HIGH: 240,
  MAX_PARTICLES_BALANCED: 140,
  MAX_PARTICLES_LOW_RENDER: 60,
} as const;
