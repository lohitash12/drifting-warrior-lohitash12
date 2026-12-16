export type DifficultyId = 'Explorer' | 'Balanced' | 'Veteran' | 'Timeless';

export type RenderQualityId = 'High' | 'Balanced' | 'LowRender';

export type GameModeId =
  | 'menu'
  | 'story'
  | 'sandbox'
  | 'gauntlet'
  | 'map_studio'
  | 'pvp'
  | 'boss_rush'
  | 'coop';

export type PlayerMovementState =
  | 'GroundIdle'
  | 'GroundWalk'
  | 'GroundJump'
  | 'AirborneDrift'
  | 'AirborneThrust'
  | 'AirborneBoost'
  | 'AirBrake'
  | 'AirDash'
  | 'StaminaFall'
  | 'WallSlide'
  | 'Possessing'
  | 'Tumble'
  | 'HitKnockback'
  | 'ScriptedCutscene';

export type HatState =
  | 'Ready'
  | 'InFlight'
  | 'TargetEval'
  | 'Possessing'
  | 'RemoteInteract'
  | 'Returning';

export type AiAwarenessStage = 0 | 1 | 2 | 3 | 4;

export type RivanResolution =
  | 'unconfronted'
  | 'rejected'
  | 'supervised_restitution'
  | 'cooperation_without_forgiveness';

export type EndingId = 'secret' | 'true' | 'betrayal' | 'bad' | 'neutral';

export interface EndingVariables {
  communityTrust: number;
  knowledgeRecovery: number;
  aiAccountability: number;
  ecologicalRecovery: number;
  rivanResolution: RivanResolution;
  officialControl: number;
}

export interface StoryFlag {
  key: string;
  value: boolean | string | number;
  setInAct: number;
  description: string;
}

export type FragmentId =
  | 'frag_1'
  | 'frag_2'
  | 'frag_3'
  | 'frag_4'
  | 'frag_5'
  | 'frag_6'
  | 'frag_7'
  | 'decoy_vey'
  | 'frag_8_will';

export interface FragmentRecord {
  id: FragmentId;
  name: string;
  regionId: number;
  countsTowardSevenGate: boolean;
  collected: boolean;
  exposedAsDecoy?: boolean;
}

export interface EndingProfile {
  id: EndingId;
  title: string;
  surrendersAllPowers: true;
  summaryCards: string[];
  communityOutcome: string;
  aiOutcome: string;
  ecologyOutcome: string;
}

export const INITIAL_ENDING_VARIABLES: EndingVariables = {
  communityTrust: 0,
  knowledgeRecovery: 0,
  aiAccountability: 0,
  ecologicalRecovery: 0,
  rivanResolution: 'unconfronted',
  officialControl: 100,
};
