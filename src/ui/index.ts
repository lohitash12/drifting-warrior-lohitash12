import type { DifficultyId, GameModeId, RenderQualityId } from '../state';

export { GameCanvasShell } from './GameCanvasShell';
export type { GameCanvasShellProps } from './GameCanvasShell';

export type UiOverlayId =
  | 'none'
  | 'main_menu'
  | 'pause'
  | 'settings'
  | 'dialogue'
  | 'inventory'
  | 'journal'
  | 'atlas'
  | 'bestiary'
  | 'jukebox'
  | 'map_studio'
  | 'pvp_lobby';

export interface ToastNotification {
  id: string;
  message: string;
  kind: 'info' | 'warning' | 'achievement' | 'lore';
  expiresAtMs: number;
}

export interface UiShellSnapshot {
  activeMode: GameModeId;
  activeOverlay: UiOverlayId;
  difficulty: DifficultyId;
  renderQuality: RenderQualityId;
  paused: boolean;
}

export const UI_TEXT_SCALE_OPTIONS = [0.9, 1.0, 1.18, 1.35] as const;

export const UI_LAYER_BOUNDARY = 'react-overlay-only' as const;
