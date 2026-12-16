import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const API_KEY = process.env.GEMINI_API_KEY;
const RAW_PRIMARY = (process.env.PRIMARY_MODEL || 'gemini-4-hydrogen').trim();
const STRICT_MODEL = String(process.env.STRICT_MODEL || 'false').toLowerCase() === 'true';
const MAX_MILESTONES_PER_RUN = Math.max(1, Math.min(3, Number(process.env.MILESTONES_PER_RUN || '2') || 2));
const RUN_OUTPUT_TOKEN_TARGET = 50_000;
const NEXT_SLOT_TOKEN_GUARD = 32_000;
const RUN_TIME_GUARD_MS = 22 * 60 * 1000;
const MAX_BUFFER_BYTES = 25 * 1024 * 1024;
const RUN_STARTED_AT = Date.now();

if (!API_KEY) {
  console.error('ERROR: Missing GEMINI_API_KEY secret in GitHub repository settings.');
  process.exit(1);
}

// HARD QUALITY FLOOR: Strictly locked to XHIGH — NEVER drops below gemini-4-hydrogen (XHIGH)
const ALLOWED_MODELS = new Set(['gemini-4-neon', 'gemini-4-hydrogen']);
const PRIMARY_MODEL = ALLOWED_MODELS.has(RAW_PRIMARY) ? RAW_PRIMARY : 'gemini-4-hydrogen';
const LOCKED_THINKING_LEVEL = 'XHIGH';

let workspaceDirty = false;
let chromiumInstalledThisRun = false;
let lastInstalledPkgHash = '';
let lastInstalledServerPkgHash = '';
let totalRunOutputTokens = 0;
let totalRunThoughtTokens = 0;
let totalRunCandidateTokens = 0;
let totalRunInputTokens = 0;
const completedMilestonesThisRun = [];
const sessionBlockedModels = new Set();

function buildStrictWaterfall() {
  const fullLadder = [
    { model: 'gemini-4-neon', thinkingLevel: LOCKED_THINKING_LEVEL },
    { model: 'gemini-4-hydrogen', thinkingLevel: LOCKED_THINKING_LEVEL },
  ];
  const startIndex = fullLadder.findIndex((entry) => entry.model === PRIMARY_MODEL);
  const sliced = startIndex >= 0 ? fullLadder.slice(startIndex) : fullLadder;
  if (STRICT_MODEL) {
    return sliced.filter((entry) => entry.model === PRIMARY_MODEL);
  }
  return sliced;
}

const MODEL_WATERFALL = buildStrictWaterfall();

// Protected automation & reference paths the AI can NEVER overwrite or delete
const PROTECTED_EXACT = new Set([
  'scripts/auto-agent.mjs',
  'playwright.config.ts',
  'tests/smoke.spec.ts',
  'PROGRESS.md',
  'FIXES.md',
  'ARCHITECTURE_LOG.md',
  'README.md',
  'render.yaml',
  '.gitignore',
  'package-lock.json',
  'server/package-lock.json',
  'public/icon-192.png',
  'public/icon-512.png',
  'public/og-card.png',
  'public/favicon.svg',
  '.verified_pass',
  '.last_commit_msg',
  '.agent-run-report.md',
]);

const PROTECTED_PREFIXES = ['.git/', '.github/', 'docs/', 'cloudflare-worker/'];

const SYSTEM_PROMPT = `
SYSTEM ROLE — PRINCIPAL AUTONOMOUS CLOUD GAME ARCHITECT & ENGINEER (1,060-MILESTONE ULTIMATE EDITION):
You are building "Drifting Warrior: Race Against Time and Greed" cleanly from scratch in React 19 + TypeScript 5.7 + Vite 6 + HTML5 Canvas (60 FPS decoupled fixed-timestep engine) + Node.js WebSocket PvP + Offline PWA, targeting Stardew Valley x Terraria x Hollow Knight quality with a true filler-free 50–100 hour campaign across 1,060 atomic milestones (M001–M1060).

NON-NEGOTIABLE ENGINEERING, ANTI-DRIFT & ANTI-CORNER-CUTTING RULES:
1. ATOMIC SINGLE-TASK FOCUS: Execute ONLY the single active atomic milestone in [ACTIVE_TASK]. Keep code crisp, modular, and clean (typically 1–3 focused files, ~120–260 lines) so it executes comfortably under 22,000 total output tokens on XHIGH without approaching the 65,536-token limit. Never skip ahead or merge future milestones.
2. ZERO REGRESSIONS & ZERO TRUNCATION: Never delete, gut, stub, or break working systems from completed milestones. Match all existing imports, types, and exports cleanly. Never emit partial files or "// ...rest of file..." placeholders—our Destructive-Truncation Guard will reject them immediately.
3. BINDING 6-DOC ZERO-AMBIGUITY SPECIFICATION (ALL 6 DOCS IN docs/, ESPECIALLY DOC 06 v3.2 SECTIONS 1–21):
   - Obey EVERY exact constant and schema in docs/06_exact_art_physics_combat_world_narrative_audio_spec_v3_0.md and all canon rules in docs/01–05!
   - HERO & CAMERA READABILITY LOCK: Hero sprite is 32x32 px (20x20 body, 24x9 wide-brimmed hat, 16x18 hitbox) with 14 canonical state cycles; default exploration camera zoom is 1.4x (bounds 1.0x–1.6x, 1.0x in wide boss arenas & Gauntlet races).
   - SOLID FLOOR FIRST: Wire solid floor/tile AABB collision at M010 BEFORE pulse-thrust drifting at M011 so the hero NEVER sinks through floors or clamps at bottom screen border.
   - TIGHT GROUND PLATFORMING + CURSOR-AIMED SLIGHTLY-SLIPPERY PULSE-THRUST DRIFT (NOT CONTINUOUS FLYING): Ground walk 105 (accel 900, decel 1150, brief 90ms post-drift landing settle) & Space Jump (-245, x0.48 early cut, 100ms coyote, 120ms buffer, 3px corner nudge, 0 stamina) feel crisp like Hollow Knight / Prince of Persia: The Lost Crown. KeyT (default, remappable) fires a discrete 140ms upward-biased pulse-thrust (265 px/s, 22 stamina/pulse — any stamina > 0 allows a final pulse clamping to 0 -> StaminaFall, 140ms anti-double-tap cd) aimed toward the world-space mouse cursor on PC (or multi-touch second finger with directional-arrow fallback on mobile; Right Stick on gamepad), blending 0.38x existing horizontal velocity with light 1.8 coasting air drag (signature slightly-slippery drift slightly past the raw burst point) followed by real 440 px/s^2 gravity fall—tap KeyT again mid-air to chain another drifting jump while stamina lasts! Shift Air-Brake (10.5 damping) cancels slippery drift instantly. Stamina starts at 100 and expands permanently to 220 via Ancient Art #1 (+20) + 5 Rare AI-Guarded Stamina Core Vaults (+20 each). Zero fall damage ever.
   - 4 DIFFICULTY MODES (M022, STRICTLY NO CUSTOM ASSIST CHEATS): Explorer, Balanced (default), Veteran, Timeless — live-switchable anytime without breaking saves or zero-grind respawn. NEVER add Custom Assist Mode sliders (no game-speed slider, infinite stamina, or invincibility cheats).
   - LOW-SPEC FAST-RENDER MODE (M023): High, Balanced, LowRender presets + F8 instant toggle + <48 FPS 5s Auto-Adaptive Drop Guard. LowRender bypasses 2D lighting & additive bloom, caps particles at 60, and uses 3 cached parallax layers so legacy dual-core iGPUs hold 60 FPS.
   - ALL DOC 03 HAZARDS (M031–M036): Wind tunnels w/ calm pockets, music-timed poles/gates, moving rock formations/boulders, spinning rings, collapsing platforms, timed electric fields, gravity-reversal zones, floating debris/minefields, timed laser/energy traps, bounce pads, conveyors, and boost gates.
   - ALL 8 DOC 04 SCHEMAS (M135): QuestDefinition, QuestObjective, CharacterDefinition, RegionDefinition, LoreEntry, StoryFlag, FragmentRecord, EndingProfile.
   - 50–100 HR DEPTH LOCK: 48 interconnected sub-zones across 9 regions, 8+ state-reactive dialogue trees per major NPC (12–24 lines), 7 fictional Lost Books (6–8 pages, 450–700 words), 36 spoiler-guarded Memory Shards across 6 canonical sets, 10 zero-grind side chains (<=14 objective counts), and 20 official Gauntlet courses.
4. LOCKED ZERO-CONFLICT PC CONTROLS (MUST MATCH PLAYWRIGHT QA & DOC 06 SECTION 7):
   - A/D or ArrowLeft/ArrowRight: Crisp Ground Walk/Run (105 px/s) & subtle mid-air drift steering; W/S or Up/Down: Look / fallback aim / S+Space one-way drop-through / S+Attack aerial pogo.
   - Space: Ground Jump ONLY (-245 px/s, 0 stamina; S+Space drops through one-way platforms).
   - KeyT (Default, Remappable): Cursor-Aimed Mid-Air Pulse-Thrust Drifting Jump (265 px/s burst, 22 stamina, slightly-slippery 1.8 air drag -> real 440 gravity fall, chainable mid-air; mobile second-finger aim with directional-arrow fallback).
   - ShiftLeft / ShiftRight: Air-Brake / Stabilize (10.5 damping — kills slippery drift immediately).
   - Right-Click (prevent contextmenu on canvas) or KeyE: Hat Boomerang Throw / Release Possession.
   - Left-Click: Slot 1 = Combat Strike (default active), Slot 2 = Energy-Pick Mine, Slots 3–9 = Place Block / Use Item; during possession ALWAYS triggers Possessed Ability.
   - KeyJ: Combat Strike | KeyF: Interact / Sanctuary Rest / Sling-Rescue | KeyQ: Heal | KeyR/C/V: Ancient Arts #2/#3/#4 | Digit1–9/Wheel: Hotbar | KeyI: Inventory | KeyM: Atlas Minimap | KeyB: Journal/Books | KeyH: Puzzle Hints | F8: Toggle LowRender | F9: Photo Mode (M1013+) | Escape: Pause Menu.
5. STRICT ARCHITECTURE SEPARATION:
   - Keep ALL 60 FPS simulation inside src/engine/ (pure TypeScript, fixed dt=1/60, clamped accumulator 0.05s).
   - Restrict React (src/ui/ and src/App.tsx) strictly to HUD overlays, menus, narrative modals, and Map Studio toolbar.
   - Store world/campaign/dialogue/book/shard/recipe/course registries in src/data/.
   - Canvas element MUST enforce CSS "image-rendering: pixelated" and NEVER render "undefined", "NaN", or "[object Object]" in DOM.
   - M919+ MultiplayerClient MUST ONLY connect on explicit Join/Quick Match — NEVER auto-connect on page load.
6. MANDATORY 18-TEST HUMAN-GRADE QA BRIDGE (window.__DW_QA__) — SYNCED TO M001–M1060:
   Maintain src/engine/core/QaBridge.ts attached to window.__DW_QA__ implementing each real runtime verifier as its milestone unlocks (tests/smoke.spec.ts invokes these directly):
   - M004+: getSnapshot() -> { fps, tickCount, activeMode, regionId?, subZoneId?, canvasWidth, canvasHeight, camera?, heroSpriteSize?, floorY?, player?, hat?, worldBounds?, renderQuality?, difficulty? }
   - M005+: camera: { x, y, zoom } in getSnapshot() (default exploration zoom ~1.4x)
   - M009+: heroSpriteSize: 32 in getSnapshot()
   - M010+: floorY (top Y of solid starting floor) AND player: { x, y, vx, vy, width, height, grounded, state } in getSnapshot() where (x, y) is the hero HITBOX CENTER (width: 16, height: 18, so bottom = y + height/2 <= floorY) verifying zero floor-sinking BEFORE pulse-thrust!
   - M011+: player KeyT cursor-aimed pulse-thrust drifting jump velocity/controls (real gravity fall after burst, mid-air re-thrust chaining) + stamina/maxStamina/isStaminaLocked added at M013+ (all finite)
   - M013+: setStaminaForTest(value: number) -> clamps & sets current stamina for real-thrust depletion testing
   - M022+ / M023+: verifyDifficultyAndLowRender() -> { modesAvailable: string[], activeDifficulty: string, switchUpdatesMultipliers: boolean, renderPresetsAvailable: string[], activeRenderQuality: string, lowRenderTogglesCleanly: boolean, lowRenderParticleCap: number, lowRenderBypassesLighting: boolean, autoFpsGuardWired: boolean }
   - M036+: verifyCoreAndGauntletHazards() -> { hazardTypesCount: number, hasWindWithCalmPockets: boolean, hasMusicTimedPolesAndGates: boolean, hasFloatingMinefields: boolean, hasTimedLaserTraps: boolean, hasGravityReversal: boolean }
   - M041+: hat in getSnapshot() -> { state, x, y }
   - M050+ / M068+: verifyCombatAndPossession() -> { possessableArchetypes: string[], distinctAbilitiesCount: number, possessionReleaseSafe: boolean, hatPossessionUnlocksDoors: boolean, initialAiAwarenessStage: number, playerScalingOutpacesAi: boolean }
   - M081+..M106+: verifyWorldSeed(seed: number) -> { checksum: string, connectedRegions: number, connectedSubZones: number, allRegionsReachable: boolean, allSubZonesReachable: boolean, safeZonesChecked: number, buriedOrClippedCount: number, aiGuardedStaminaVaultsCount?: number (M093+, >=5), staminaVaultCoreGrantsMaxStamina?: boolean (M093+), protectedTileMineBlocked: boolean, normalTileMineAndPlaceOk: boolean, waterFlowChangedLevels: boolean, recipeCount: number }
   - M124+..M128+ / M169+: verifyDialoguesAndLore() -> { dialogueEngineOpensAndCloses: boolean, dialogueHasPortraitAndChoices: boolean, emptyOrPlaceholderDialogueCount: number, npcCount: number, minLinesPerDialogueTree: number, minStatesPerMajorNpc: number (computed over Major NPCs that already have dialogue trees registered, so CharacterDefinition milestones running 1 step before Dialogue Trees Part 1 never false-fail), booksCount: number, minPagesPerLostBook: number, allBooksMarkedFictional: boolean, memoryShardsCount: number, allShardsSpoilerGuarded: boolean, anyShardSpoilsOrigin: boolean }
   - M125+ / M133+ / M525+: verifyQuestsFeasibility() -> { totalQuests: number, brokenReferenceCount: number, circularDependencyCount: number, grindQuestViolations: number, allQuestsCompletable: boolean, restorationPersists: boolean, falseFragmentExcludedFromSeven: boolean }
   - M129+ / M132+ / M651+: verifyPuzzles() -> { totalTested: number, allValidSolutionsPass: boolean, allInvalidAttemptsRejected: boolean, allExitShortcutsOpen: boolean }
   - M135+: verifySchemas() -> { allEightDoc04SchemasPresent: boolean, schemaNames: string[], rivanEnumCanonical: boolean }
   - M137+: async verifySaveLoadRoundTrip() -> { roundTripLossless: boolean, schemaVersionValid: boolean, collectedFragmentDoesNotRespawn: boolean, corruptPrimaryRecoveredFromBackup: boolean, difficultyAndRenderPersisted: boolean }
   - M141+..M151+: verifyArtAndColors() -> { biomesConfigured: number, allBiomesMatchDoc06Hex: boolean, pureBlackPaletteCount: number, pureBlackOutlinePixels: number, spriteAtlasReady: boolean, heroSpriteSize: number, heroSpriteStatesCount: number, minShadingTonesPerSprite: number, autoTileMaskCount: number, lightingLayerActive: boolean, lowRenderBypassesLighting: boolean }
   - M154+..M158+: verifyAudioAndRhythm() -> { hasMasterCompressor: boolean, hasLowPassFilter: boolean, biomeScalesCount: number, rhythmClockAdvancesWhileMuted: boolean, visualRhythmAssistAvailable: boolean, sfxCatalogCount: number }
   - M781+: verifyCutsceneAndTimelineCanon() -> { totalVisualCutscenes: number, triggersOnlyOnActIXExhaustion: boolean, pastVisitChangesHistory: boolean }
   - M794+: verifyEndings() -> { trueEndingOk: boolean, neutralEndingOk: boolean, badEndingOk: boolean, betrayalEndingOk: boolean, secretEndingOk: boolean, allEndingsSurrenderPowers: boolean }
   - M805+: verifyCampaignDepthAndRuntime() -> { totalSubZones: number, lostBooksCount: number, minPagesPerBook: number, memoryShardsCount: number, sideQuestChainsCount: number, majorNpcMinStates: number, maxReachableStamina: number (>= 220 via Art #1 + 5 AI-Guarded Stamina Vaults) }
   - M864+ / M892+: verifyGauntletAndMapStudio() -> { officialCoursesCount: number, allOfficialCoursesValid: boolean, shareCodeRoundTripIdentical: boolean, malformedShareCodeRejected: boolean }
   - M920+ / M924+ / M935+: verifyPvpOfflineSafety() -> { autoConnectOnBootDisabled: boolean, configurableServerUrlSupported: boolean, zeroGriefHatPolicyEnforced?: boolean (M924+), offlineBotModesCount?: number (M935+) }
   - M985+..M995+: verifyPlatformFeatures() -> { autoPauseOnTabSwitchWired: boolean, fullscreenControllerReady: boolean, opfsPrimaryWithIndexedDbFallback: boolean, jsonSaveExportImportReady: boolean, desktopFolderSyncSupportedCheck: boolean, mobileTouchLockApplied: boolean, landscapeGuardReady: boolean, mobileSecondFingerAndArrowAimReady?: boolean (M991+), iosAudioUnlockWired: boolean, pwaManifestReady: boolean, serviceWorkerReady: boolean }
   - M1005+ / M1017+ / M1025+: verifyUltimateExpansionPart1() -> { textScaleModesCount: number, dyslexiaFontSupported: boolean, hapticsRejectionSafe: boolean, unstuckWarpReady: boolean, customAssistCheatsAbsent: boolean, customMapPinsMax?: number (M1017+), clearedRoomHighlightReady?: boolean (M1017+), bestiaryEntriesCount?: number (M1017+), achievementsCount?: number (M1017+), jukeboxTracksCount?: number (M1017+), photoModeReady?: boolean (M1017+), storyCosmeticsCount?: number (M1017+), bossRushBossCount?: number (M1025+), newGamePlusReady?: boolean (M1025+), ironmanModeReady?: boolean (M1025+), speedrunTimerReady?: boolean (M1025+) }
   - M1033+ / M1040+ / M1046+ / M1057+: verifyUltimateExpansionPart2() -> { localCoopSplitScreenReady: boolean, coopOnlineAutoConnectDisabled: boolean, cloudSyncAutoConnectDisabled?: boolean (M1040+), leaderboardOfflineFallbackReady?: boolean (M1040+), supportedLocales?: string[] (M1046+), i18nMissingKeyCount?: number (M1046+), fishingSpeciesCount?: number (M1057+), gardenSeedTypesCount?: number (M1057+), companionPetTypesCount?: number (M1057+), modApiSandboxedNoEval?: boolean (M1057+), modApiRejectsMalformedAndPureBlack?: boolean (M1057+) }
   IMPORTANT: Every verify*() method MUST inspect/execute the REAL game engine, data registries, and storage — NEVER hardcode fake mock return values!
7. NON-NEGOTIABLE CANON GUARDRAILS:
   - Title: "Drifting Warrior: Race Against Time and Greed".
   - 7 fragments created for general ancient purposes (NEVER anti-AI weapons); together at Ancient Gate open portal to past.
   - Corrupt officials (Director Vey) modified existing AI; did NOT create AI. Not all humans are villains; AI is not inherently evil.
   - Civic AI starts unaware (Stage 0), discovers hunt in Act III, escalates while Ancient Arts scale faster. NEVER include "seven AI Machine Lords".
   - NEVER fabricate real Vedic/Sanskrit scripture verses; clearly mark in-world texts as fictional.
   - Rivan betrays player in Act V (false decoy NEVER counts toward the 7). Act VII Rivan resolution uses exact canonical enum ('unconfronted' | 'rejected' | 'supervised_restitution' | 'cooperation_without_forgiveness').
   - Act VIII past visit exposes officials with NO history change.
   - EXACTLY ONE full visual cutscene: Act IX Parallel Realm when exhausted player falls unconscious during final 3-phase multi-boss, where 7 magicians reveal they created the player using AI as a medium. Zero Memory Shards, books, NPCs, or earlier events may reveal or imply this early.
   - Timeline Guardian appears preventatively; player refuses to rewrite time, voluntarily surrenders all magical powers across all 5 endings, places AI in accountable service (True Ending), and serves humanity, animals, and nature.
8. M001 SCAFFOLD REQUIREMENTS (when M001 is active):
   - package.json versions: react@^19.0.0, react-dom@^19.0.0, vite@^6.2.0, @vitejs/plugin-react@^4.3.4, typescript@^5.7.3, @types/react@^19.0.0, @types/react-dom@^19.0.0, @types/node@^22.10.0, @playwright/test@^1.50.0.
   - Scripts: "dev": "vite", "build": "vite build", "preview": "vite preview", "typecheck": "tsc --noEmit".
   - Single flat tsconfig.json ("skipLibCheck": true, "strict": true, "noEmit": true, "include": ["src"]).
   - index.html has <div id="root"></div> and zero external HTTP URLs (reuse pre-baked public/favicon.svg, public/icon-192.png, public/icon-512.png, public/og-card.png).
9. ZERO-STUB & AUTO-SPLIT RULE:
   - NEVER leave "// TODO", "// FIXME", "debugger;", blocking "window.alert/confirm/prompt()", "throw new Error('Not implemented')", or external HTTP image/audio URLs.
   - Only emit files you are creating or modifying; untouched files remain safely on disk.
   - If a task genuinely exceeds ~4 files or ~450 lines, set "sub_split_needed": true and list concrete remaining steps in "remaining_sub_steps".

OUTPUT FORMAT — STRICT VALID JSON ONLY (NO EXTRA TEXT OUTSIDE JSON):
{
  "milestone": "M004",
  "sub_split_needed": false,
  "remaining_sub_steps": [],
  "files": [
    {
      "path": "src/example.ts",
      "content": "COMPLETE FILE CONTENT HERE (NEVER TRUNCATED)"
    }
  ],
  "delete_files": [],
  "architecture_note": "1-2 concise sentences listing new exported modules/interfaces for future milestones",
  "summary": "feat(M004): concise git commit summary"
}
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readFileSafe(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
}

function rollbackWorkingTree() {
  if (!workspaceDirty) return;
  console.log('Rolling back uncommitted workspace changes (preserving any already-committed milestones)...');
  try {
    execSync('git checkout -- .', { stdio: 'inherit', maxBuffer: MAX_BUFFER_BYTES });
    execSync(
      'git clean -fd -e .agent-run-report.md -e test-results -e playwright-report -e node_modules -e server/node_modules -e .verified_pass',
      { stdio: 'inherit', maxBuffer: MAX_BUFFER_BYTES }
    );
    if (fs.existsSync('.last_commit_msg')) fs.unlinkSync('.last_commit_msg');
    lastInstalledPkgHash = '';
    lastInstalledServerPkgHash = '';
    workspaceDirty = false;
  } catch (err) {
    console.error('Rollback warning:', err.message);
  }
}

function commitVerifiedMilestoneLocally(commitMsg) {
  try {
    execSync('git add -A', { stdio: 'pipe', maxBuffer: MAX_BUFFER_BYTES });
    try {
      execSync('git reset -q -- .verified_pass .agent-run-report.md .last_commit_msg', {
        stdio: 'pipe',
        maxBuffer: MAX_BUFFER_BYTES,
      });
    } catch {
      // ignore
    }
    const status = execSync('git status --porcelain', { encoding: 'utf8', maxBuffer: MAX_BUFFER_BYTES }).trim();
    if (!status) {
      console.log('No git diff detected after verification.');
      return false;
    }
    fs.writeFileSync('.last_commit_msg', commitMsg + '\n', 'utf8');
    execSync('git commit -F .last_commit_msg', { stdio: 'inherit', maxBuffer: MAX_BUFFER_BYTES });
    if (fs.existsSync('.last_commit_msg')) fs.unlinkSync('.last_commit_msg');
    workspaceDirty = false;
    fs.writeFileSync('.verified_pass', `${commitMsg}\n`, 'utf8');
    return true;
  } catch (err) {
    throw new Error(`Failed to commit verified milestone locally: ${err.message}`);
  }
}

function isProtectedPath(relPath) {
  const normalized = relPath.replace(/\\/g, '/').replace(/^\.\//, '').trim();
  if (!normalized || normalized === '.' || normalized.endsWith('/') || normalized.includes('..') || normalized.includes('\0') || path.isAbsolute(normalized)) return true;
  if (normalized.split('/').includes('.git')) return true;
  if (PROTECTED_EXACT.has(normalized)) return true;
  return PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function listProjectFiles(
  dir = '.',
  depth = 0,
  ignore = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report', '.cache'])
) {
  if (depth > 7) return [];
  let results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignore.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(listProjectFiles(full, depth + 1, ignore));
    } else {
      results.push(full.replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

function loadAllDocs() {
  if (fs.existsSync('docs')) {
    const docFiles = fs
      .readdirSync('docs')
      .filter((f) => f.endsWith('.md') || f.endsWith('.txt'))
      .sort();
    if (docFiles.length > 0) {
      return docFiles
        .map((f) => {
          const content = fs.readFileSync(path.join('docs', f), 'utf8');
          return `=== REFERENCE DOC: docs/${f} ===\n${content}`;
        })
        .join('\n\n');
    }
  }
  return '(No design docs found in docs/)';
}

function extractMentionedPaths(text = '', allFiles = []) {
  const found = new Set();
  const str = String(text);
  for (const m of str.matchAll(/\b((?:src|server|public)\/[A-Za-z0-9_./-]+\.(?:ts|tsx|js|mjs|json|css|html|webmanifest))\b/g)) {
    found.add(m[1].replace(/\/+/g, '/'));
  }
  // Auto-prioritize QaBridge.ts whenever a milestone or error references window.__DW_QA__ or verify*()
  if (/__DW_QA__|\bverify[A-Z][A-Za-z0-9]*\b/.test(str)) {
    found.add('src/engine/core/QaBridge.ts');
  }
  // Resolve bare filenames (e.g. CoreHud.tsx) AND PascalCase module stems (e.g. DifficultyManager, PlayerController)
  const bareNames = new Set();
  for (const m of str.matchAll(/(?<![/A-Za-z0-9_-])([A-Za-z][A-Za-z0-9_-]+\.(?:ts|tsx|js|mjs|json|css|html|webmanifest))\b/g)) {
    bareNames.add(m[1]);
  }
  const pascalStems = new Set();
  for (const m of str.matchAll(/\b([A-Z][A-Za-z0-9_]{2,})\b/g)) {
    pascalStems.add(m[1]);
  }
  if ((bareNames.size > 0 || pascalStems.size > 0) && Array.isArray(allFiles)) {
    for (const f of allFiles) {
      const base = path.basename(f);
      const stem = path.basename(f, path.extname(f));
      if (bareNames.has(base) || (pascalStems.has(stem) && /\.(ts|tsx)$/i.test(base))) {
        found.add(f);
      }
    }
  }
  return found;
}

function loadCodebaseContext(maxChars = 340000, activeText = '', extraPriorityPaths = []) {
  const allFiles = listProjectFiles('.');
  const codeExts = new Set(['.ts', '.tsx', '.js', '.mjs', '.json', '.css', '.html', '.webmanifest']);
  const activePrioritySet = extractMentionedPaths(activeText, allFiles);
  for (const p of extraPriorityPaths) {
    if (typeof p === 'string' && p.length > 0) activePrioritySet.add(p.replace(/\\/g, '/').replace(/^\.\//, ''));
  }

  const rootPriority = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'index.html',
    'public/manifest.webmanifest',
    'public/sw.js',
    'src/main.tsx',
    'src/App.tsx',
    'src/engine/core/QaBridge.ts',
    'src/data/schemas.ts',
  ];

  const tier0Active = Array.from(activePrioritySet).filter((p) => !isProtectedPath(p) && fs.existsSync(p));
  const tier0Set = new Set(tier0Active);
  const tier1Root = rootPriority.filter((p) => fs.existsSync(p) && !tier0Set.has(p));
  const tier2Engine = [];
  const tier3Ui = [];
  const tier4Data = [];

  for (const f of allFiles) {
    if (tier0Set.has(f) || rootPriority.includes(f)) continue;
    if (f.startsWith('docs/') || f.startsWith('.github/') || f.startsWith('cloudflare-worker/') || f.endsWith('package-lock.json')) continue;
    if (f.startsWith('scripts/') || f.startsWith('tests/') || f === 'playwright.config.ts') continue;
    const ext = path.extname(f).toLowerCase();
    if (!codeExts.has(ext)) continue;

    if (
      f.startsWith('src/engine/') ||
      f.startsWith('src/state/') ||
      f.startsWith('src/net/') ||
      f.startsWith('src/i18n/') ||
      f.startsWith('server/')
    ) {
      tier2Engine.push(f);
    } else if (f.startsWith('src/')) {
      if (f.startsWith('src/data/')) {
        tier4Data.push(f);
      } else {
        tier3Ui.push(f);
      }
    }
  }

  const ordered = [...tier0Active, ...tier1Root, ...tier2Engine, ...tier3Ui, ...tier4Data];
  let total = 0;
  const chunks = [];

  for (const file of ordered) {
    const content = readFileSafe(file);
    if (!content) continue;
    const isCoreHub =
      file === 'src/engine/core/QaBridge.ts' ||
      file === 'src/App.tsx' ||
      file === 'src/data/schemas.ts';
    const isPriority = tier0Set.has(file) || isCoreHub;
    const isDataFile = file.startsWith('src/data/') && !isCoreHub;
    const limit = isPriority ? 60000 : isDataFile ? 3000 : 18000;
    const snippet =
      content.length > limit
        ? `${content.slice(0, limit)}\n/* ...truncated for context budget (${content.length} total chars)... */`
        : content;
    const block = `--- FILE: ${file} ---\n${snippet}`;
    if (total + block.length > maxChars) {
      chunks.push(`--- OMITTED DUE TO CONTEXT BUDGET: ${file} (${content.length} chars) ---`);
      continue;
    }
    chunks.push(block);
    total += block.length;
  }

  return chunks.length > 0 ? chunks.join('\n\n') : '(Empty repository — starting cleanly from 0)';
}

function extractJsonFromGeminiResponse(data) {
  const candidate = data?.candidates?.[0];
  if (!candidate) {
    throw new Error(`No candidate returned by Gemini API: ${JSON.stringify(data).slice(0, 600)}`);
  }
  const finishReason = candidate.finishReason || 'UNKNOWN';
  const parts = candidate?.content?.parts || [];
  const textParts = parts
    .filter((p) => !p.thought && typeof p.text === 'string' && p.text.trim().length > 0)
    .map((p) => p.text);

  const rawText = textParts.join('\n').trim();
  if (!rawText) {
    const err = new Error(`Empty non-thought response (finishReason=${finishReason}).`);
    err.finishReason = finishReason;
    throw err;
  }

  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const assertPlainObject = (val) => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) {
      throw new Error('Top-level JSON must be a plain object with { milestone, files, summary }.');
    }
    return val;
  };

  try {
    return { parsed: assertPlainObject(JSON.parse(cleaned)), finishReason };
  } catch (parseErr) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return { parsed: assertPlainObject(JSON.parse(cleaned.slice(start, end + 1))), finishReason };
      } catch {
        // fall through
      }
    }
    const err = new Error(
      `Invalid JSON returned (finishReason=${finishReason}): ${parseErr.message}\nPreview: ${cleaned.slice(0, 400)}`
    );
    err.finishReason = finishReason;
    throw err;
  }
}

class QuotaPausedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'QuotaPausedError';
  }
}

async function callGemini(prompt, { systemInstructionOverride = null } = {}) {
  let quotaOrTierBlockedAll = true;
  const errors = [];

  for (const { model, thinkingLevel } of MODEL_WATERFALL) {
    if (sessionBlockedModels.has(model)) continue;

    let transientAttempt = 0;
    while (transientAttempt < 3) {
      console.log(`Calling Gemini API -> model=${model}, thinkingLevel=${thinkingLevel} (minimum base: gemini-4-hydrogen XHIGH)...`);
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      const body = {
        systemInstruction: { parts: [{ text: systemInstructionOverride || SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 65536,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel },
        },
      };

      let res;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': API_KEY,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(360_000),
        });
      } catch (netErr) {
        console.warn(`Network/timeout error on ${model} (${thinkingLevel}): ${netErr.message}`);
        if (transientAttempt < 2) {
          transientAttempt++;
          await sleep(12_000);
          continue;
        }
        errors.push(`${model} (${thinkingLevel}, network): ${netErr.message}`);
        break;
      }

      if (res.ok) {
        let data;
        try {
          data = await res.json();
        } catch (bodyErr) {
          console.warn(`Response stream/JSON read error on ${model} (${thinkingLevel}): ${bodyErr.message}`);
          if (transientAttempt < 2) {
            transientAttempt++;
            await sleep(12_000);
            continue;
          }
          errors.push(`${model} (${thinkingLevel}, body-stream): ${bodyErr.message}`);
          break;
        }
        const usage = data?.usageMetadata || {};
        const inTok = Number(usage.promptTokenCount || 0);
        const thoughtTok = Number(usage.thoughtsTokenCount || 0);
        const outTok = Number(usage.candidatesTokenCount || 0);
        const combinedOut = thoughtTok + outTok;

        totalRunInputTokens += inTok;
        totalRunThoughtTokens += thoughtTok;
        totalRunCandidateTokens += outTok;
        totalRunOutputTokens += combinedOut;

        const { parsed, finishReason } = extractJsonFromGeminiResponse(data);
        console.log(
          `Success with ${model} (${thinkingLevel}) | finishReason=${finishReason} | ` +
            `in=${inTok} | thought=${thoughtTok} | code=${outTok} | callOut=${combinedOut} | runOutTotal=${totalRunOutputTokens}`
        );
        return {
          result: parsed,
          modelUsed: model,
          thinkingUsed: thinkingLevel,
          finishReason,
          callOutputTokens: combinedOut,
        };
      }

      const errText = await res.text().catch(() => '');
      console.warn(`HTTP ${res.status} from ${model} (thinking=${thinkingLevel}): ${errText.slice(0, 350)}`);

      const isInvalidApiKey =
        (res.status === 400 || res.status === 401 || res.status === 403) &&
        /API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(errText);

      if (isInvalidApiKey) {
        throw new Error(`Invalid/expired GEMINI_API_KEY (HTTP ${res.status}): ${errText.slice(0, 300)}`);
      }

      const isHardTierOrDailyBlock =
        res.status === 402 ||
        res.status === 403 ||
        res.status === 404 ||
        /limit:\s*0\b|not available on the free tier|PerDay|per\s+day|daily\s+limit/i.test(errText);

      if (isHardTierOrDailyBlock) {
        sessionBlockedModels.add(model);
        errors.push(`${model} (${thinkingLevel}, HTTP ${res.status}): ${errText.slice(0, 220)}`);
        break;
      }

      const isTransientHttp = res.status === 429 || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504;
      if (isTransientHttp && transientAttempt < 2) {
        transientAttempt++;
        const retryMatch = errText.match(/retry\s+in\s+([\d.]+)\s*s/i) || errText.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
        const parsedSec = retryMatch ? Math.ceil(Number(retryMatch[1])) + 2 : 20 * transientAttempt;
        const waitSec = Math.max(15, Math.min(65, Number.isFinite(parsedSec) ? parsedSec : 25));
        console.log(`Transient HTTP ${res.status} on ${model} (${thinkingLevel}). Cooling down ${waitSec}s (retry ${transientAttempt}/2)...`);
        await sleep(waitSec * 1000);
        continue;
      }

      const isQuotaOrOverload =
        res.status === 429 ||
        res.status === 500 ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504 ||
        (res.status === 400 && /quota|thinkingLevel|thinkingConfig/i.test(errText));

      errors.push(`${model} (${thinkingLevel}, HTTP ${res.status}): ${errText.slice(0, 220)}`);
      if (!isQuotaOrOverload) {
        quotaOrTierBlockedAll = false;
      }
      break;
    }
  }

  if (quotaOrTierBlockedAll) {
    throw new QuotaPausedError(
      `Strict Quality Floor reached (minimum base locked to gemini-4-hydrogen XHIGH). All allowed high-reasoning models hit tier/quota limits.\nDetails:\n${errors.join('\n')}`
    );
  }

  throw new Error(`Gemini API failed across allowed high-reasoning models:\n${errors.join('\n')}`);
}

async function performPlanOnlySplit(activeId, activeLine, progressText, maxSubSteps) {
  console.warn(`Double MAX_TOKENS detected on ${activeId}. Running XHIGH planning-only split escape hatch (no code output)...`);
  const planSys = `You are a concise software architect. Output STRICT valid JSON only: {"sub_steps": ["concrete atomic step 1", "concrete atomic step 2"]}. Never output code.`;
  const planPrompt = `Split this single milestone into 2 to ${Math.max(2, maxSubSteps)} tiny, independently compiling atomic sub-milestones (each 1-2 small files under 150 lines) so each completes easily under 20k tokens on XHIGH:\n${activeLine}\n\nReturn JSON {"sub_steps": [...]} only.`;

  const resp = await callGemini(planPrompt, { systemInstructionOverride: planSys });

  const rawSteps = Array.isArray(resp.result?.sub_steps) ? resp.result.sub_steps : [];
  const steps = rawSteps
    .map((s) => String(s || '').replace(/\r?\n/g, ' ').trim())
    .filter((s) => s.length > 0)
    .slice(0, Math.max(2, maxSubSteps));

  if (steps.length < 2) {
    throw new Error(`Plan-only split did not produce at least 2 valid sub-steps for ${activeId}.`);
  }

  const existingIds = new Set(
    Array.from(progressText.matchAll(/^- \[[ x]\] (M\d+(?:\.\d+)*):/gm), (m) => m[1])
  );
  const replacementLines = steps
    .map((step, idx) => {
      let subNum = idx + 1;
      let candidateId = `${activeId}.${subNum}`;
      while (existingIds.has(candidateId)) {
        subNum++;
        candidateId = `${activeId}.${subNum}`;
      }
      existingIds.add(candidateId);
      return `- [ ] ${candidateId}: ${step}`;
    })
    .join('\n');

  const updatedProgress = progressText.replace(activeLine, () => replacementLines);
  fs.writeFileSync('PROGRESS.md', updatedProgress, 'utf8');
  workspaceDirty = true;

  const commitMsg = `chore(${activeId}): auto-split oversized milestone into ${steps.length} atomic steps`;
  commitVerifiedMilestoneLocally(commitMsg);
  return { steps, modelUsed: resp.modelUsed, thinkingUsed: resp.thinkingUsed, commitMsg };
}

/**
 * Anti-Drift Destructive-Truncation Guard & JSON Syntax Guard:
 * Prevents the AI from accidentally gutting an established >80-line source file
 * down to a tiny stub or writing malformed JSON over 1,060 milestones.
 */
function applyFileChanges(files = [], deleteFiles = []) {
  const touched = [];
  const guardErrors = [];
  if (!Array.isArray(files)) return { touched, guardErrors };

  const newCodeLinesAdded = files.reduce((sum, f) => {
    if (!f || typeof f.path !== 'string' || typeof f.content !== 'string' || f.encoding === 'base64') return sum;
    const r = f.path.replace(/\\/g, '/').replace(/^\.\//, '').trim();
    if (/\.(ts|tsx|json)$/i.test(r) && !isProtectedPath(r) && !fs.existsSync(path.resolve(r))) {
      return sum + f.content.split('\n').length;
    }
    return sum;
  }, 0);

  for (const file of files) {
    if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') continue;
    const rel = file.path.replace(/\\/g, '/').replace(/^\.\//, '').trim();
    if (isProtectedPath(rel)) {
      console.warn(`SKIPPED protected path: ${rel}`);
      continue;
    }

    const fullPath = path.resolve(rel);

    // Guard 1: Reject ellipsis / lazy omission placeholders inside code
    if (file.encoding !== 'base64' && /\.(ts|tsx|js|mjs|css|html)$/i.test(rel)) {
      if (/\/\/\s*\.\.\.\s*(rest of|remaining|unchanged|existing)\b/i.test(file.content)) {
        guardErrors.push(`${rel}: contains lazy omission placeholder comment ("// ...rest of file..."). Output complete file contents!`);
        continue;
      }
    }

    // Guard 2: Destructive-Truncation Guard on established files (>=100 lines shrinking by >65% unless genuinely split into new code files accounting for >=40% of removed lines)
    if (file.encoding !== 'base64' && fs.existsSync(fullPath) && /\.(ts|tsx|json)$/i.test(rel)) {
      const oldText = fs.readFileSync(fullPath, 'utf8');
      const oldLines = oldText.split('\n').length;
      const newLines = file.content.split('\n').length;
      const removedLines = Math.max(0, oldLines - newLines);
      const isGenuineSplit = newCodeLinesAdded >= Math.ceil(removedLines * 0.4);
      if (oldLines >= 100 && newLines < oldLines * 0.35 && !isGenuineSplit) {
        guardErrors.push(
          `${rel}: DESTRUCTIVE TRUNCATION BLOCKED (${oldLines} lines -> ${newLines} lines, only ${newCodeLinesAdded} new code lines added). Never overwrite an established file with a truncated stub!`
        );
        continue;
      }
    }

    // Guard 3: Pre-validate strict JSON files before writing (tsconfig*.json allows JSONC comments and is validated by tsc in Gate 2)
    const isTsConfigJsonc = /(^|\/)tsconfig(\.[^/]+)?\.json$/i.test(rel);
    if (file.encoding !== 'base64' && !isTsConfigJsonc && (rel.endsWith('.json') || rel.endsWith('.webmanifest'))) {
      try {
        JSON.parse(file.content);
      } catch (jsonErr) {
        guardErrors.push(`${rel}: invalid JSON syntax (${jsonErr.message})`);
        continue;
      }
    }

    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    if (file.encoding === 'base64') {
      fs.writeFileSync(fullPath, Buffer.from(file.content, 'base64'));
    } else {
      fs.writeFileSync(fullPath, file.content, 'utf8');
    }
    workspaceDirty = true;
    touched.push(rel);
    console.log(`Wrote: ${rel} (${file.content.length} chars)`);
  }

  for (const relRaw of Array.isArray(deleteFiles) ? deleteFiles : []) {
    if (typeof relRaw !== 'string') continue;
    const rel = relRaw.replace(/\\/g, '/').replace(/^\.\//, '').trim();
    if (isProtectedPath(rel)) {
      console.warn(`SKIPPED protected delete: ${rel}`);
      continue;
    }
    const fullPath = path.resolve(rel);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
      fs.unlinkSync(fullPath);
      workspaceDirty = true;
      touched.push(rel);
      console.log(`Deleted: ${rel}`);
    }
  }
  return { touched, guardErrors };
}

function ensurePlaywrightInPackageJson() {
  if (!fs.existsSync('package.json')) return;
  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    pkg.devDependencies = pkg.devDependencies || {};
    let changed = false;
    if (!pkg.devDependencies['@playwright/test'] && !(pkg.dependencies && pkg.dependencies['@playwright/test'])) {
      pkg.devDependencies['@playwright/test'] = '^1.50.0';
      changed = true;
    }
    if (!pkg.devDependencies['@types/node'] && !(pkg.dependencies && pkg.dependencies['@types/node'])) {
      pkg.devDependencies['@types/node'] = '^22.10.0';
      changed = true;
    }
    pkg.scripts = pkg.scripts || {};
    if (!pkg.scripts.dev) {
      pkg.scripts.dev = 'vite';
      changed = true;
    }
    if (!pkg.scripts.build) {
      pkg.scripts.build = 'vite build';
      changed = true;
    }
    if (!pkg.scripts.preview) {
      pkg.scripts.preview = 'vite preview';
      changed = true;
    }
    if (changed) {
      fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      workspaceDirty = true;
      console.log('Ensured @playwright/test and @types/node exist in package.json devDependencies.');
    }
  } catch (err) {
    console.warn('Could not inspect package.json:', err.message);
  }
}

function runCommand(cmd, timeoutMs = 180000, extraEnv = {}) {
  try {
    const out = execSync(cmd, {
      stdio: 'pipe',
      timeout: timeoutMs,
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER_BYTES,
      env: { ...process.env, ...extraEnv },
    });
    return { ok: true, output: out || '' };
  } catch (err) {
    const stdout = err.stdout ? err.stdout.toString() : '';
    const stderr = err.stderr ? err.stderr.toString() : '';
    const extra = err.message ? `\n${err.message}` : '';
    return { ok: false, output: `${stdout}\n${stderr}${extra}`.trim() };
  }
}

function runFullCloudVerification(totalFilesWritten, activeId, subSplitPending, guardErrors = []) {
  if (guardErrors.length > 0) {
    return {
      ok: false,
      stage: 'anti-drift-guard',
      error: guardErrors.join('\n'),
    };
  }

  if (totalFilesWritten === 0) {
    return {
      ok: false,
      stage: 'empty-output',
      error: 'Model returned 0 valid writable files. You MUST output complete source files for the active milestone.',
    };
  }

  if (!fs.existsSync('package.json')) {
    return { ok: false, stage: 'scaffold', error: 'package.json is missing after M001.' };
  }

  ensurePlaywrightInPackageJson();

  const currentPkgText = readFileSafe('package.json');
  if (currentPkgText !== lastInstalledPkgHash || !fs.existsSync('node_modules')) {
    console.log('Gate 1/4: Installing dependencies (npm install)...');
    let res = runCommand('npm install --no-audit --no-fund', 240000);
    if (!res.ok) {
      console.warn('Standard npm install failed, retrying with --legacy-peer-deps...');
      res = runCommand('npm install --no-audit --no-fund --legacy-peer-deps', 240000);
    }
    if (!res.ok) {
      return { ok: false, stage: 'npm install', error: res.output.slice(-4000) };
    }
    lastInstalledPkgHash = currentPkgText;
  } else {
    console.log('Gate 1/4: package.json unchanged — skipping redundant npm install.');
  }

  if (fs.existsSync('server/package.json')) {
    const currentServerPkgText = readFileSafe('server/package.json');
    if (currentServerPkgText !== lastInstalledServerPkgHash || !fs.existsSync('server/node_modules')) {
      console.log('Gate 1b: Installing server/ dependencies (npm --prefix server install)...');
      let srvInstall = runCommand('npm --prefix server install --no-audit --no-fund', 180000);
      if (!srvInstall.ok) {
        srvInstall = runCommand('npm --prefix server install --no-audit --no-fund --legacy-peer-deps', 180000);
      }
      if (!srvInstall.ok) {
        return { ok: false, stage: 'server npm install', error: srvInstall.output.slice(-4000) };
      }
      lastInstalledServerPkgHash = currentServerPkgText;
    }
  }

  const tscCmd = fs.existsSync('tsconfig.app.json') ? 'npx tsc -p tsconfig.app.json --noEmit' : 'npx tsc --noEmit';
  console.log(`Gate 2/4: Running strict TypeScript check (${tscCmd})...`);
  let res = runCommand(tscCmd, 120000);
  if (!res.ok) {
    return { ok: false, stage: tscCmd, error: res.output.slice(-4000) };
  }
  if (fs.existsSync('server/tsconfig.json')) {
    console.log('Gate 2b: Running TypeScript check & standalone Render build on server/...');
    const srvRes = runCommand('npx tsc -p server/tsconfig.json --noEmit', 120000);
    if (!srvRes.ok) {
      return { ok: false, stage: 'server tsc --noEmit', error: srvRes.output.slice(-4000) };
    }
    if (fs.existsSync('server/package.json')) {
      try {
        const srvPkg = JSON.parse(fs.readFileSync('server/package.json', 'utf8'));
        const hasTs = Boolean(srvPkg?.devDependencies?.typescript || srvPkg?.dependencies?.typescript);
        const hasBuild = Boolean(srvPkg?.scripts?.build);
        const hasStart = Boolean(srvPkg?.scripts?.start);
        if (!hasTs || !hasBuild || !hasStart) {
          return {
            ok: false,
            stage: 'server/package.json Render standalone check',
            error: 'server/package.json MUST declare typescript in devDependencies (or dependencies) plus both "build" and "start" scripts so Render (rootDir: server) builds without root node_modules.',
          };
        }
      } catch (srvPkgErr) {
        return { ok: false, stage: 'server/package.json parse', error: srvPkgErr.message };
      }
      const srvBuild = runCommand('npm --prefix server run build', 120000);
      if (!srvBuild.ok) {
        return { ok: false, stage: 'server npm run build (Render check)', error: srvBuild.output.slice(-4000) };
      }
    }
  }

  console.log('Gate 3/4: Running Vite production build (npm run build)...');
  res = runCommand('npm run build', 180000);
  if (!res.ok) {
    return { ok: false, stage: 'npm run build', error: res.output.slice(-4000) };
  }

  console.log(`Gate 4/4: Running 18-Test Human-Grade Superhuman Playwright QA Suite (ACTIVE_MILESTONE=${activeId}, SUB_SPLIT=${subSplitPending})...`);
  if (!chromiumInstalledThisRun) {
    let installBrowser = runCommand('npx playwright install --with-deps chromium', 240000);
    if (!installBrowser.ok) {
      installBrowser = runCommand('npx playwright install chromium', 240000);
    }
    if (!installBrowser.ok) {
      return { ok: false, stage: 'playwright install', error: installBrowser.output.slice(-4000) };
    }
    chromiumInstalledThisRun = true;
  }

  const pwRes = runCommand('npx playwright test --reporter=line', 300000, {
    ACTIVE_MILESTONE: activeId,
    SUB_SPLIT_PENDING: subSplitPending ? 'true' : 'false',
  });
  if (!pwRes.ok) {
    return { ok: false, stage: 'playwright test', error: pwRes.output.slice(-6000) };
  }

  try {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    if (pkg.scripts && pkg.scripts['test:unit']) {
      console.log('Gate 5: Running unit tests (npm run test:unit)...');
      const unitRes = runCommand('npm run test:unit', 120000);
      if (!unitRes.ok) {
        return { ok: false, stage: 'test:unit', error: unitRes.output.slice(-4000) };
      }
    }
  } catch {
    // ignore
  }

  return { ok: true, stage: 'ALL_PASSED', error: '' };
}

function getProgressStats(progressText) {
  const done = (progressText.match(/^- \[x\] /gm) || []).length;
  const todo = (progressText.match(/^- \[ \] /gm) || []).length;
  return { done, todo, total: done + todo };
}

function writeRunReport({ status, details = '' }) {
  const progressText = readFileSafe('PROGRESS.md').replace(/\r\n/g, '\n');
  const stats = getProgressStats(progressText);
  const pct = stats.total > 0 ? ((stats.done / stats.total) * 100).toFixed(1) : '0.0';

  const summaryRows = completedMilestonesThisRun.map(
    (m) => `- **\`${m.id}\`** (\`${m.model}\` / \`${m.thinking}\`) — ${m.summary} (${m.files.length} files)`
  );

  const report = [
    `## Drifting Warrior Cloud Auto-Builder Report (v12.6 — 1,060-Milestone Ultimate Full-Scope Edition)`,
    `- **Status:** \`${status}\``,
    `- **Minimum Base Floor:** \`gemini-4-hydrogen (XHIGH)\``,
    `- **Completed This Run:** **${completedMilestonesThisRun.length} / ${MAX_MILESTONES_PER_RUN}** target`,
    `- **Token Telemetry This Run:** Output **${totalRunOutputTokens.toLocaleString()}** / ${RUN_OUTPUT_TOKEN_TARGET.toLocaleString()} target (Thought: ${totalRunThoughtTokens.toLocaleString()} | Code: ${totalRunCandidateTokens.toLocaleString()} | Input: ${totalRunInputTokens.toLocaleString()})`,
    `- **Overall Progress:** **${stats.done} / ${stats.total}** milestones (${pct}%)`,
    summaryRows.length > 0 ? `\n### Verified Milestones Committed\n${summaryRows.join('\n')}` : '',
    details ? `\n### Details\n\`\`\`\n${details.slice(0, 3000)}\n\`\`\`` : '',
  ]
    .filter(Boolean)
    .join('\n');
  fs.writeFileSync('.agent-run-report.md', report + '\n', 'utf8');
}

function appendArchitectureLog(activeId, note, filesTouched) {
  const logPath = 'ARCHITECTURE_LOG.md';
  const existing = readFileSafe(logPath) || '# Drifting Warrior — Autonomous Architecture Log\n\n';
  const date = new Date().toISOString().slice(0, 10);
  const cleanNote = String(note || 'Completed milestone.').replace(/\r?\n/g, ' ').trim();
  const entry = `- **${activeId}** (${date}): ${cleanNote} | Files: ${filesTouched.join(', ') || 'none'}\n`;
  fs.writeFileSync(logPath, existing + entry, 'utf8');
}

async function callGeminiWithSplitRecovery(prompt, activeId, canStillSplit = true) {
  try {
    return await callGemini(prompt);
  } catch (err) {
    if (err instanceof QuotaPausedError) throw err;
    if (err.finishReason === 'MAX_TOKENS' || /Invalid JSON/i.test(err.message)) {
      console.warn(`Response hit ${err.finishReason || 'JSON error'}. Retrying on XHIGH with compact auto-split instructions...`);
      const splitGuidance = canStillSplit
        ? `Split [${activeId}] cleanly by setting "sub_split_needed": true, listing remaining steps in "remaining_sub_steps", and outputting ONLY the first 1-2 compact, cleanly compiling files (~200 lines total).`
        : `Keep output concise and modular (modify ONLY the exact 1-2 files needed to pass all tests cleanly without truncation).`;
      const splitPrompt = `${prompt}\n\nIMPORTANT: Your previous response was truncated or produced invalid JSON (${err.message}). ${splitGuidance} Return strict valid JSON only.`;
      try {
        return await callGemini(splitPrompt);
      } catch (err2) {
        if (err2 instanceof QuotaPausedError) throw err2;
        err2.doubleTruncation = err2.finishReason === 'MAX_TOKENS' || /Invalid JSON/i.test(err2.message);
        throw err2;
      }
    }
    throw err;
  }
}

async function executeSingleTask(docsContext) {
  const fixesRaw = readFileSafe('FIXES.md').replace(/\r\n/g, '\n').trim();
  const progressText = readFileSafe('PROGRESS.md').replace(/\r\n/g, '\n');

  if (!progressText) {
    throw new Error('PROGRESS.md not found in repository root.');
  }

  let mode = 'milestone';
  let activeLine = '';
  let activeId = '';

  const cleanedFixes = fixesRaw.replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').trim();
  if (cleanedFixes.length > 0) {
    mode = 'fix';
    activeId = 'FIXES';
    activeLine = cleanedFixes;
  } else {
    const match = progressText.match(/^- \[ \] (M\d+(?:\.\d+)*): (.+)$/m);
    if (!match) {
      return { status: 'ALL_COMPLETE' };
    }
    activeLine = match[0];
    activeId = match[1];
  }

  console.log('==================================================');
  console.log(`ACTIVE TASK (${mode.toUpperCase()}): ${activeId}`);
  console.log(`MODEL WATERFALL: ${MODEL_WATERFALL.map((m) => `${m.model}:${m.thinkingLevel}`).join(' -> ')}`);
  console.log(`RUN OUTPUT TOKENS SO FAR: ${totalRunOutputTokens} / ${RUN_OUTPUT_TOKEN_TARGET}`);
  console.log('==================================================');

  const tree = listProjectFiles('.').join('\n');
  const archLog = readFileSafe('ARCHITECTURE_LOG.md').slice(-26000);
  const codebaseContext = loadCodebaseContext(340000, activeLine);
  // Windowed recent & upcoming milestones keep prompt context compact even at M900+
  const completedList = (progressText.match(/^- \[x\] .+$/gm) || []).slice(-20).join('\n');
  const upcomingList = (progressText.match(/^- \[ \] .+$/gm) || []).slice(mode === 'fix' ? 0 : 1, mode === 'fix' ? 5 : 6).join('\n');

  // STATIC-FIRST PROMPT ORDERING: Putting /docs first unlocks Gemini 4 Hydrogen automatic implicit context caching!
  const initialPrompt = `
[COMPLETE DESIGN, CANON & EXACT IMPLEMENTATION SPECS (/docs — ALL 6 ALIGNED v3.2 DOCS)]
${docsContext}

[ACTIVE_TASK (${mode.toUpperCase()})]
${activeLine}

[NEXT 5 UPCOMING MILESTONES (FOR CLEAN INTERFACE DESIGN ONLY — DO NOT IMPLEMENT YET)]
${upcomingList || '(Final milestone)'}

[RECENTLY COMPLETED MILESTONES (LAST 20)]
${completedList || '(None yet — starting cleanly from M001)'}

[ARCHITECTURE LOG (INSTITUTIONAL MEMORY)]
${archLog || '(Empty — first run)'}

[CURRENT REPOSITORY FILE TREE]
${tree}

[EXISTING SOURCE CODEBASE]
${codebaseContext}

Implement ONLY this single atomic task obeying every exact spec in docs/06_exact_art_physics_combat_world_narrative_audio_spec_v3_0.md and all canon rules in docs/01–05. Keep output crisp and modular (typically 1–3 focused files, ~120–260 lines) so it finishes cleanly under 22k output tokens on XHIGH. Maintain window.__DW_QA__ telemetry with REAL runtime verification (zero mocks, zero TODOs, zero stubs, zero truncated files). Output strict valid JSON only.
`;

  const baseIdMatch = activeId.match(/^(M\d+)/);
  const baseIdForCap = baseIdMatch ? baseIdMatch[1] : activeId;
  const existingSubCount =
    mode === 'milestone'
      ? (progressText.match(new RegExp(`^- \\[[ x]\\] ${baseIdForCap}\\.`, 'gm')) || []).length
      : 0;
  const canSplitMilestone = mode === 'milestone' && existingSubCount < 4;

  const sanitizeSteps = (steps) =>
    Array.isArray(steps)
      ? steps
          .map((s) => String(s || '').replace(/\r?\n/g, ' ').trim())
          .filter((s) => s.length > 0)
          .slice(0, 4 - existingSubCount)
      : [];

  let resp;
  try {
    resp = await callGeminiWithSplitRecovery(initialPrompt, activeId, canSplitMilestone);
  } catch (err) {
    if (err.doubleTruncation && canSplitMilestone) {
      rollbackWorkingTree();
      const splitInfo = await performPlanOnlySplit(activeId, activeLine, progressText, 4 - existingSubCount);
      completedMilestonesThisRun.push({
        id: `${activeId} (auto-split)`,
        model: splitInfo.modelUsed,
        thinking: splitInfo.thinkingUsed,
        summary: splitInfo.commitMsg,
        files: ['PROGRESS.md'],
      });
      return { status: 'SPLIT_COMMITTED', id: activeId };
    }
    throw err;
  }

  let { result, modelUsed, thinkingUsed } = resp;
  let applyOut = applyFileChanges(result.files, result.delete_files);
  let allTouched = new Set(applyOut.touched);
  let pendingGuardErrors = applyOut.guardErrors;

  let savedRemainingSteps = canSplitMilestone && Boolean(result.sub_split_needed) ? sanitizeSteps(result.remaining_sub_steps) : [];
  let effectiveSplitPending = savedRemainingSteps.length > 0;
  let savedSummary = result.summary || '';
  let savedArchNote = result.architecture_note || '';
  const failureHistory = [];

  const MAX_RETRIES = 3;
  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    const check = runFullCloudVerification(allTouched.size, activeId, effectiveSplitPending, pendingGuardErrors);
    pendingGuardErrors = [];

    if (check.ok) {
      console.log(`ALL VERIFICATION GATES PASSED for ${activeId}!`);

      if (mode === 'fix') {
        fs.writeFileSync(
          'FIXES.md',
          '# Priority Bug-Fix & Polish Queue\n<!-- EMPTY — Write any bug or polish note below (delete this comment) and the cloud bot will fix it first on the very next run! -->\n',
          'utf8'
        );
      } else {
        const checkedLine = activeLine.replace('- [ ]', '- [x]');
        let updatedProgress = progressText.replace(activeLine, () => checkedLine);

        if (effectiveSplitPending) {
          const existingIds = new Set(
            Array.from(updatedProgress.matchAll(/^- \[[ x]\] (M\d+(?:\.\d+)*):/gm), (m) => m[1])
          );
          const isAlreadySub = activeId.includes('.');
          const extraLines = savedRemainingSteps
            .map((step, idx) => {
              let subNum = isAlreadySub ? idx + 1 : idx + 2;
              let candidateId = `${activeId}.${subNum}`;
              while (existingIds.has(candidateId)) {
                subNum++;
                candidateId = `${activeId}.${subNum}`;
              }
              existingIds.add(candidateId);
              return `- [ ] ${candidateId}: ${step}`;
            })
            .join('\n');
          updatedProgress = updatedProgress.replace(checkedLine, () => `${checkedLine}\n${extraLines}`);
          console.log(`Auto-split inserted ${savedRemainingSteps.length} sub-milestone(s) into PROGRESS.md.`);
        }

        fs.writeFileSync('PROGRESS.md', updatedProgress, 'utf8');
      }

      const touchedArr = Array.from(allTouched);
      appendArchitectureLog(activeId, savedArchNote || savedSummary, touchedArr);

      const commitMsg = (savedSummary || `feat(${activeId}): complete autonomous milestone`).replace(/\r?\n/g, ' ').trim();
      commitVerifiedMilestoneLocally(commitMsg);

      completedMilestonesThisRun.push({
        id: activeId,
        model: modelUsed,
        thinking: thinkingUsed,
        summary: commitMsg,
        files: touchedArr,
      });

      return { status: 'PASSED', id: activeId };
    }

    failureHistory.push(`Attempt ${attempt} failed at [${check.stage}]: ${check.error.slice(0, 700)}`);
    console.error(`Verification FAILED at [${check.stage}] (attempt ${attempt}/${MAX_RETRIES + 1}).`);
    if (attempt > MAX_RETRIES) {
      rollbackWorkingTree();
      return { status: 'FAILED', id: activeId, stage: check.stage, error: check.error };
    }

    console.log(`Triggering changed-files-only self-healing pass ${attempt}/${MAX_RETRIES}...`);
    const refreshedCode = loadCodebaseContext(240000, `${activeLine}\n${check.error}`, Array.from(allTouched));
    const smokeSpecExcerpt = check.stage === 'playwright test' ? readFileSafe('tests/smoke.spec.ts') : '';
    const healPrompt = `
[COMPLETE DESIGN, CANON & EXACT IMPLEMENTATION SPECS (/docs — ALL 6 ALIGNED v3.2 DOCS)]
${docsContext}

[ACTIVE_TASK (${mode.toUpperCase()})]
${activeLine}

Your implementation for [${activeId}] FAILED verification at stage "${check.stage}" (retry ${attempt}/${MAX_RETRIES}).

[EXACT ERROR OUTPUT]
${check.error}

[PRIOR FAILURE HISTORY THIS RUN]
${failureHistory.join('\n---\n')}
${smokeSpecExcerpt ? `\n[EXACT PLAYWRIGHT TEST SUITE (READ-ONLY — DO NOT MODIFY tests/smoke.spec.ts)]\n${smokeSpecExcerpt}\n` : ''}
[CURRENT SOURCE FILES ON DISK]
${refreshedCode}

Diagnose the exact root cause and return ONLY the specific 1–2 files that need changes (untouched files remain safely on disk — NEVER re-emit unchanged files and NEVER truncate existing files!) so that:
1. Anti-drift guards pass (valid JSON, complete file contents).
2. Strict TypeScript check passes with 0 errors.
3. "npm run build" passes with 0 errors.
4. All 18 tests in tests/smoke.spec.ts pass cleanly with REAL engine/data implementations (zero mocks, zero TODOs, zero stubs).

Return strict valid JSON only.
`;
    let healResp;
    try {
      healResp = await callGeminiWithSplitRecovery(healPrompt, activeId, canSplitMilestone);
    } catch (healErr) {
      if (healErr.doubleTruncation && canSplitMilestone) {
        rollbackWorkingTree();
        const splitInfo = await performPlanOnlySplit(activeId, activeLine, progressText, 4 - existingSubCount);
        completedMilestonesThisRun.push({
          id: `${activeId} (auto-split)`,
          model: splitInfo.modelUsed,
          thinking: splitInfo.thinkingUsed,
          summary: splitInfo.commitMsg,
          files: ['PROGRESS.md'],
        });
        return { status: 'SPLIT_COMMITTED', id: activeId };
      }
      throw healErr;
    }
    result = healResp.result;
    modelUsed = healResp.modelUsed;
    thinkingUsed = healResp.thinkingUsed;
    if (canSplitMilestone && result.sub_split_needed) {
      const nextSteps = sanitizeSteps(result.remaining_sub_steps);
      if (nextSteps.length > 0) {
        savedRemainingSteps = nextSteps;
        effectiveSplitPending = true;
      }
    }
    if (result.summary) savedSummary = result.summary;
    if (result.architecture_note) savedArchNote = result.architecture_note;

    applyOut = applyFileChanges(result.files, result.delete_files);
    for (const f of applyOut.touched) allTouched.add(f);
    pendingGuardErrors = applyOut.guardErrors;
  }
}

async function main() {
  if (fs.existsSync('.verified_pass')) fs.unlinkSync('.verified_pass');

  const docsContext = loadAllDocs();
  let lastDetails = '';
  let finalStatus = 'PASSED';

  for (let slot = 1; slot <= MAX_MILESTONES_PER_RUN; slot++) {
    if (slot > 1) {
      const elapsedMs = Date.now() - RUN_STARTED_AT;
      if (elapsedMs > RUN_TIME_GUARD_MS) {
        console.log(`Time guard reached (${Math.round(elapsedMs / 60000)}m elapsed). Stopping batch cleanly after ${completedMilestonesThisRun.length} verified milestone(s).`);
        break;
      }
      if (totalRunOutputTokens >= NEXT_SLOT_TOKEN_GUARD) {
        console.log(`Token budget guard reached (${totalRunOutputTokens} output tokens used vs 50k target). Stopping batch cleanly after ${completedMilestonesThisRun.length} verified milestone(s).`);
        break;
      }
    }

    try {
      const outcome = await executeSingleTask(docsContext);
      if (outcome.status === 'ALL_COMPLETE') {
        console.log('ALL 1,060 MILESTONES COMPLETE! Drifting Warrior full-scope build queue finished.');
        finalStatus = completedMilestonesThisRun.length > 0 ? 'PASSED_AND_COMPLETE_100_PERCENT' : 'COMPLETE_100_PERCENT';
        lastDetails = 'All 1,060 milestones in PROGRESS.md are checked off!';
        break;
      }
      if (outcome.status === 'FAILED') {
        lastDetails = `Milestone ${outcome.id} failed at [${outcome.stage}] and was rolled back:\n${outcome.error}`;
        if (completedMilestonesThisRun.length > 0) {
          finalStatus = `PARTIAL_PASSED_${completedMilestonesThisRun.length}_MILESTONES`;
          console.warn(`Earlier milestone(s) succeeded and will be pushed; ${outcome.id} was rolled back cleanly.`);
          break;
        }
        writeRunReport({ status: `FAILED_ROLLED_BACK (${outcome.stage})`, details: lastDetails });
        process.exit(1);
      }
    } catch (err) {
      if (err instanceof QuotaPausedError) {
        rollbackWorkingTree();
        lastDetails = err.message;
        finalStatus =
          completedMilestonesThisRun.length > 0
            ? `PASSED_${completedMilestonesThisRun.length}_THEN_PAUSED_QUOTA`
            : 'PAUSED_QUOTA_FLOOR_HYDROGEN_XHIGH';
        console.log(lastDetails);
        break;
      }
      throw err;
    }
  }

  writeRunReport({ status: finalStatus, details: lastDetails });
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal Auto-Agent Error:', err);
  rollbackWorkingTree();
  writeRunReport({
    status: completedMilestonesThisRun.length > 0 ? 'PARTIAL_PASSED_THEN_ERROR' : 'FATAL_ERROR',
    details: String(err?.stack || err),
  });
  process.exit(completedMilestonesThisRun.length > 0 ? 0 : 1);
});
