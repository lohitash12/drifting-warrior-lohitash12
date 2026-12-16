# Systems Bible & Technical Design Document (v1.1 — Cloud Automation Edition)
**Project:** Drifting Warrior: Race Against Time and Greed

---

## 1. Engine Module Boundaries (`src/`)
Keep every system decoupled so changes in one module never corrupt another:
| Module | Owns | Must NOT Own |
| :--- | :--- | :--- |
| **Input (`src/engine/core/InputManager.ts`)** | Remappable keyboard (`KeyT` default thrust), mouse world-space aim cursor, gamepad sticks/haptics, multi-touch `pointerId` second-finger + directional-arrow aim -> unified actions + 120ms buffering. | Story flags or enemy rules. |
| **Player (`src/engine/physics/PlayerController.ts`)** | Tight ground walk/jump (`Space`), cursor/finger/arrow-aimed `T` pulse-thrust drifting jumps with slightly-slippery momentum, `Shift` air-brake, stamina pool (`100->220`), gravity fall, collision response. | Quest rewards or UI layout. |
| **Camera (`src/engine/core/Camera.ts`)** | Zoomed-out framing, look-ahead, clamps, 5-layer parallax math. | Gameplay truth (e.g., enemy HP). |
| **Hat (`src/engine/mechanics/HatPossession.ts`)** | Throw arc, target eligibility, possession timer/hand-off, remote switch routing. | Quest progression data. |
| **Combat & AI (`src/engine/entities/`)** | Hitboxes, i-frames, knockback, enemy state machines, bosses, `aiAwarenessStage`. | Save serialization or lore text. |
| **Sandbox (`src/engine/sandbox/`)** | Chunked $16 \times 16$ tiles, mining, `isAncientProtected`, placement, crafting, water flow. | Narrative dialogue state. |
| **World (`src/engine/world/`)** | Seeded PRNG (`worldSeed` + `#295150`), macro-region graph, Prefab Stamper + Safe-Zone Guarantee. | Editor-only UI controls. |
| **Narrative & Persistence (`src/state/`)** | Story flags, quests, books, Memory Shards, `EndingCalculator`, versioned IndexedDB `SaveManager`. | Low-level physics or rendering. |
| **UI (`src/ui/`)** | Thin React overlays (HUD, hotbar, dialogue, journal, Atlas minimap, editor, lobbies). | 60 FPS simulation loops. |

---

## 2. Core State Machines
- **Player Movement States:** `AirborneDrift`, `AirborneThrust`, `AirborneBoost`, `AirBrake`, `AirDash`, `StaminaFall`, `WallSlide`, `GroundIdle`, `GroundWalk`, `GroundJump`, `Possessing`, `Tumble`, `HitKnockback`, `ScriptedCutscene`.
- **Hat States:** `Ready` -> `InFlight` -> `TargetEval` -> (`Possessing` | `RemoteInteract`) -> `Returning` -> `Ready`. Failure/interruption must never leave the hat permanently unavailable.
- **AI Escalation Stages (`aiAwarenessStage`):** `0: Unaware` (Prologue–Act II) -> `1: Investigating` (Act III) -> `2: Active Pursuit` (Act IV) -> `3: Regional Lockdown` (Act V–VI) -> `4: Final Mobilization` (Act VII–IX).

---

## 3. Persistence & Save/Load Requirements (`SaveManager.ts`)
- **Versioned Schema:** Store `schemaVersion`, `worldSeed`, modified chunk diffs, player position/upgrades/Ancient Arts, inventory/hotbar, 7 main fragments (separate from optional shards/decoy), quests, books, Memory Shards, `aiAwarenessStage`, story flags, and settings.
- **Safety Rules:** Atomic writes with a backup slot so an interrupted save never corrupts the previous valid save. Loading must restore all related systems consistently (e.g., collected fragments never respawn).

---

## 4. Accessibility & Audio Specifications
- **Web Audio (`src/engine/audio/`):** Procedural multi-channel biome music, SFX, and a beat-synced `RhythmClock` driving music-timed gates and gong puzzles.
- **Accessibility:** Remappable controls, Gamepad API + mobile touch controls, optional 3-tier puzzle hints (Level 1: environmental cue, Level 2: journal reminder, Level 3: direct relationship hint), and **Visual Rhythm-Assist Mode** so all music puzzles are 100% playable muted.

---

## 5. Mandatory QA & Regression Acceptance Criteria
1. **Build & Boot:** `npm run build` succeeds with zero TypeScript errors; Playwright `tests/smoke.spec.ts` boots with zero console/page errors and responsive `<canvas>`.
2. **Movement:** Tight *Hollow Knight* / *PoP: Lost Crown* ground walk/jump (`Space`, zero stamina) paired with `KeyT` cursor/second-finger/arrow-aimed slightly-slippery pulse-thrust drifting jumps (`22` stamina/pulse, expandable `100->220` via Art #1 + 5 Rare AI-Guarded Stamina Core Vaults); real gravity pulls hero down after each burst, chainable mid-air until `StaminaFall`.
3. **Seed Safety:** Both baseline QA seed `#295150` and random seeds connect all 9 regions with clear-air buffers and solid floor pads around every NPC, sanctuary door, and exit.
4. **Sandbox Integrity:** Players mine/craft/build freely, but `isAncientProtected: true` tiles cannot be mined to bypass puzzles.
5. **Canon Lock:** AI starts unaware (Stage 0); 7 fragments open Ancient Gate (decoy excluded); past visit changes no history; origin revealed ONLY in Act IX Parallel Realm cutscene; all endings preserve power surrender.