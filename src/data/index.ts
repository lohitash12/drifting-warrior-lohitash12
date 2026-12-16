import type { EndingVariables } from '../state';

export type QuestObjectiveType =
  | 'talk'
  | 'investigate'
  | 'restore'
  | 'puzzle'
  | 'deliver'
  | 'defeat_trial'
  | 'locate';

export interface QuestObjective {
  id: string;
  text: string;
  type: QuestObjectiveType;
  targetId: string;
  requiredCount: number;
  completed?: boolean;
}

export interface QuestDefinition {
  id: string;
  title: string;
  regionId: number;
  subZoneId: string;
  giverNpcId: string;
  category: 'main' | 'side' | 'restoration';
  prerequisites: string[];
  objectives: QuestObjective[];
  rewards: {
    storyFlags?: Record<string, boolean | string | number>;
    endingDeltas?: Partial<EndingVariables>;
    restorationId?: string;
    itemDrops?: Array<{ itemId: string; count: number }>;
  };
}

export type CharacterRole =
  | 'knowledge_holder'
  | 'companion'
  | 'caretaker'
  | 'friendly_ai'
  | 'antagonist'
  | 'guardian';

export interface CharacterDefinition {
  id: string;
  name: string;
  role: CharacterRole;
  regionId: number;
  subZoneId: string;
  spriteProp: string;
  portraitId: string;
  safeZoneWaypoints: Array<{ x: number; y: number }>;
  dialogueTreeIds: string[];
}

export interface SubZoneSummary {
  id: string;
  name: string;
  widthChunks: 12;
  heightChunks: 8;
  sanctuaryPadId?: string;
  portalTargets: string[];
}

export interface RegionDefinition {
  id: number;
  key: string;
  name: string;
  verticalTier: string;
  architecturalGrammar: string;
  knowledgeHolderId: string | null;
  subZones: SubZoneSummary[];
  paletteKey: string;
  musicKey: string;
}

export interface LoreEntry {
  id: string;
  kind: 'lost_book' | 'memory_shard' | 'architectural_note';
  regionId: number;
  title: string;
  isFictionalInWorld: true;
  fictionalDisclaimer?: string;
  pages?: string[];
  echoLines?: string[];
  setId?: string;
  puzzleClueKey?: string;
  spoilerGuardPassed: true;
}

export type DialogueMood = 'neutral' | 'happy' | 'worried' | 'determined';

export interface DialogueTree {
  id: string;
  npcId: string;
  stateKey: string;
  lines: Array<{
    speaker: string;
    mood: DialogueMood;
    text: string;
  }>;
  choices?: Array<{
    label: string;
    setsFlag?: string;
    endingDelta?: Partial<EndingVariables>;
    nextLineIndex?: number;
  }>;
}

export const WORLD_CONSTANTS = {
  GAME_TITLE: 'Drifting Warrior: Race Against Time and Greed',
  BASELINE_QA_SEED: 295150,
  REGION_COUNT: 9,
  SUB_ZONE_COUNT: 48,
  SUB_ZONE_WIDTH_CHUNKS: 12,
  SUB_ZONE_HEIGHT_CHUNKS: 8,
  CHUNK_SIZE_TILES: 16,
  GENUINE_FRAGMENT_COUNT: 7,
  MAX_OBJECTIVE_COUNT: 14,
  LOST_BOOK_COUNT: 7,
  MEMORY_SHARD_COUNT: 36,
  OFFICIAL_GAUNTLET_COURSE_COUNT: 20,
  CRAFTING_RECIPE_COUNT: 52,
  SAFE_ZONE_MIN_CLEAR_WIDTH: 20,
  SAFE_ZONE_MIN_CLEAR_HEIGHT: 14,
  SAFE_ZONE_FLOOR_WIDTH: 22,
  SAFE_ZONE_FLOOR_HEIGHT: 3,
} as const;
