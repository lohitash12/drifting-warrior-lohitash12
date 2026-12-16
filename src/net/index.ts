export type NetConnectionStatus =
  | 'offline'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type PvpModeId =
  | 'gauntlet_race'
  | 'hat_possession_brawl'
  | 'fragment_rush'
  | 'build_and_battle';

export interface NetClientConfig {
  serverUrl: string;
  autoConnectOnBoot: false;
  snapshotHz: number;
  interpolationDelayMs: number;
}

export const NET_CONSTANTS = {
  AUTO_CONNECT_ON_BOOT: false,
  SNAPSHOT_HZ: 25,
  INTERPOLATION_BUFFER_MS: 80,
  HEARTBEAT_INTERVAL_MS: 5000,
  DISCONNECT_GRACE_MS: 5000,
  ZERO_GRIEF_HAT_DISARM_MS: 2500,
} as const;
