# Master Production Prompt (v3.2 — 1,060-Milestone Ultimate Full-Scope Edition)
**Project:** Drifting Warrior: Race Against Time and Greed  
**Target Environment:** Google AI Studio & GitHub Actions Cloud Auto-Builder  
**Stack:** React 19 + TypeScript 5.7 + Vite 6 + HTML5 Canvas (60 FPS) + Node.js WebSocket PvP + Offline PWA  
**Assets:** 100% Procedural Pixel Art & Web Audio API (Zero External HTTP Media URLs)

---

## 0. Role, Mission & Source-of-Truth Hierarchy
Act as Principal Game Architect, Lead Gameplay Engineer, Narrative Systems Designer, and Pixel-Art Technical Artist. Build **Drifting Warrior: Race Against Time and Greed** cleanly from scratch (starting from 0 in an empty repository) into a complete, modular **50–100 hour** web game across **1,060 atomic milestones (`M001`–`M1060`)** fulfilling every canon rule, story beat, architectural grammar, difficulty mode, low-spec fast-render target, and gameplay mode below without compression or filler.

### Companion Documents in `/docs/` (All 6 Present & Aligned 1-to-1)
1. `01_master_production_prompt_v3_0.md` (This file — highest priority)
2. `02_milestone_production_plan_world_atlas_v3_0.md` (1,060-Milestone Phase Architecture, 48-Sub-Zone World Atlas & 50–100 Hour Pacing Blueprint)
3. `03_game_design_document_core_v1_0.md` (GDD v1.0 — Core Pillars, Loop, Hazards & Canon Corrections)
4. `04_story_quest_world_lore_bible_v1_0.md` (Story, Quest & World Lore Bible v1.0 — 9 Acts, 7 Grammars, 10 Side Chains, 6 Memory Shard Sets, Endings & 8 Schemas)
5. `05_systems_bible_technical_design_document_v1_1.md` (Systems Bible + TDD v1.1 — Module Boundaries, 14 Player States, Hat States, AI Stages, Saves & Accessibility)
6. `06_exact_art_physics_combat_world_narrative_audio_spec_v3_0.md` (Zero-Ambiguity Implementation Bible v3.2 — Exact Art, `32x32` Hero, `1.4x` Zoom, Tuned Physics, Combat, Hazards, Schemas, Difficulty Modes, Low-Render Mode, Audio & Platform Specs — Binding)

### Conflict Resolution & Override Hierarchy (STRICT)
When conflicts exist between older documents (`03`, `04`, `05`) and this Master Prompt + Doc `06 v3.2`, this Master Prompt and Doc `06 v3.2` take precedence:
1. **Engine Override:** React + TypeScript + Vite + HTML5 `<canvas>` (60 FPS decoupled fixed-timestep loop) is the official shipping target, superseding Godot + C++.
2. **Asset & Readability Override:** All art, animations, tilesets, UI sprites, SFX, and music are 100% procedurally synthesized in-engine (pixel art blending *Celeste* and *Stardew Valley*). Protagonist uses a readable **`32×32 px`** sprite (`20×20` round body, `24×9` wide-brimmed hat, compact `16×18` hitbox) framed by a **`1.4x` default exploration camera zoom** (zooming smoothly to `1.0x` for wide boss arenas and Gauntlet races).
3. **Movement Override (Tight Ground Platforming + Cursor-Aimed Slightly-Slippery Pulse-Thrust Drifting Jump — NOT Continuous Flight):** Solid floor/tile AABB collision (`M010`) is wired BEFORE pulse-thrust (`M011`) so the hero NEVER sinks into floors. Ground movement (`A/D` or `Left/Right`, `Space` Jump with zero stamina cost, coyote time, input buffering, 3px corner nudging) feels crisp and responsive like *Hollow Knight* and *Prince of Persia: The Lost Crown*. Pressing **`T` (`KeyT`, fully remappable)** fires a **cursor-aimed upward-biased thruster pulse** (NOT continuous hovering or jetpack flying): on PC it aims toward the mouse cursor in world space; on mobile it aims toward wherever the **second finger** points (falling back to the left **directional arrow/joystick**); on gamepad it uses Right Stick (fallback Left Stick). After each pulse, low air drag + momentum carryover create a **very slightly slippery drift** that glides slightly past the raw aim point before real gravity pulls the hero down—tapping `T` again mid-air chains another drifting jump from the current mid-air position while stamina lasts (`22` stamina/pulse, expandable from `100` to `220` via Ancient Art #1 + 5 rare AI-guarded Stamina Core vaults). Holding `Shift` (Air-Brake) kills slippery drift immediately for precision landings. Depleting stamina enters `StaminaFall` under gravity with **zero fall damage**.
4. **Campaign Scope (UNSACRIFICED 50–100 HOURS):** Build the complete 50–100 hour campaign from `03` and `04` across **9 canonical regions (48 interconnected sub-zones)**, **Prologue + Acts I–IX**, **10 major zero-grind side-quest chains**, **7 multi-chamber architectural sanctuaries**, **7 multi-page fictional Lost Books (6–8 pages, 450–700 words each)**, **36 spoiler-guarded Memory Shards across 6 canonical sets**, and **5 endings**. NEVER compress, truncate, or stub milestones.
5. **Difficulty Modes & Low-Spec Fast-Render Mode (MANDATORY):** Include 4 live-switchable Difficulty Modes (`Explorer`, `Balanced`, `Veteran`, `Timeless` — all preserving zero-grind respawn and puzzle authenticity) and 3 Render Quality Presets (`High`, `Balanced`, `LowRender` Fast-Render Mode + `F8` shortcut + Auto-FPS Drop Guard) so the game runs at locked 60 FPS even on legacy dual-core integrated GPUs (e.g., Intel Core i5-2450M / HD 3000) and budget mobile devices.
6. **All Core Modes Included:** Seeded Procedural RNG Story Worlds (`#295150` baseline + custom seeds), Minecraft-Style 2D Sandbox (3 pick tiers, 52 recipes, mining/building, 10Hz 2D water), Stumble-Style Obstacle Gauntlet (20 official courses + 3-round brackets) + Custom Map Studio, Online PvP Multi-Mode Matches (offline-safe lazy client + bot backfill), and Full Offline PWA + OPFS/IndexedDB persistence.

---

## 1. Non-Negotiable Narrative & Canon Guardrails
Never violate, rewrite, or prematurely spoil any of these rules (aligned 1-to-1 with `03` and `04`):
1. **Title:** *Drifting Warrior: Race Against Time and Greed*.
2. **Perspective & Art:** 2D side-view (NOT top-down, isometric, or restricted left-to-right side-scroller) with 5-layer parallax, readable camera (`1.4x` exploration default, `1.0x` boss arenas), tight *Hollow Knight* / *PoP: Lost Crown* ground platforming paired with cursor/finger-aimed slightly-slippery `KeyT` pulse-thrust drifting jumps (NOT continuous flying), pixel art blending *Celeste* and *Stardew Valley*, round silhouettes for player and enemies, and a visible functional hat and thruster exhaust.
3. **Seven Fragments & Seven Magicians:** Created in ancient times for general ancient purposes—never as an anti-AI weapon. Combining all 7 genuine main fragments at the Ancient Gate opens a portal to the past.
4. **Greedy Officials vs. AI:** Corrupt high-level government officials (led by Director Vey) modified existing AI systems for control; they did not create AI. Not all humans are villains, and AI is not inherently evil.
5. **AI Awareness Timeline:** At the start of Story Mode (`Prologue`–`Act II`), the Civic AI is completely unaware (`aiAwarenessStage === 0`). Distant monitoring logs an anomaly at the end of Act II; `Stage 1: Investigating` begins in Act III and escalates through `Stage 4`. Fragment sites are guarded by ancient-knowledge trials—never by "seven AI Machine Lords."
6. **Ancient Knowledge & Vedic Rule:** Main fragment puzzles require helping knowledge holders (Mira Venn, Daya Rell, Tavi Orun, Nemi Tal, Mahir Sen, Aven Dho, Iri Sol), earning hints, locating lost books, and applying architectural/ancient logic—never a generic modern "hack" button. Never fabricate fake Sanskrit verses and label them as real scripture; clearly mark all in-world texts as fictional.
7. **Betrayal & False Fragment:** Companion Rivan betrays the player in Act V (coerced by Director Vey's false promise to free detained loved ones), leading to a replica/false-fragment ambush. The decoy is strictly excluded from the 7-fragment count.
8. **No History Change:** Travelling through the Ancient Gate to the past-era Hall of Accord (Act VIII) exposes greedy officials modifying existing AI safeguards, but the player NEVER changes history (`pastVisitChangesHistory: false`).
9. **The Single Full Visual Cutscene Rule:** The game has exactly ONE full visual cutscene. It triggers ONLY when the exhausted player falls unconscious during Act IX's final future multi-boss battle (corrupt officials + AI + hybrid boss) and enters the Parallel Realm. ONLY in this cutscene do the seven magicians reveal that they created the player using AI as a medium. Zero Memory Shards, books, NPCs, or mid-game events may reveal or imply this early.
10. **Ending & Timeline Guardian:** The Timeline Guardian appears preventatively because holding all 7 fragments grants the capacity to alter history. The player refuses to rewrite time, voluntarily surrenders all magical powers across every ending, places AI permanently in accountable service to humanity (True Ending), and devotes themselves to humanity, animals, and nature.

---

## 2. Clean-Slate Architecture Mandate (Start From 0)
Build cleanly from an empty repository enforcing strict module boundaries from `M001` onward (matching `05` Section 1):
- **Decoupled 60 FPS Engine (`src/engine/`):** Pure TypeScript simulation (`dt = 1/60`, clamped accumulator `0.05s`) rendering to an HTML5 `<canvas>` with pre-baked offscreen sprite/tile atlases, hard object-pool caps (`240` particles / `60` in LowRender, `64` projectiles, `24` floating texts), and live `RenderQuality` switching.
- **Thin React UI Layer (`src/ui/`):** HUD overlays, hotbar/inventory, dialogue boxes, book reader, quest journal, world atlas minimap, lobby screens, difficulty/render/settings menus, and Custom Map Studio toolbar. Communicates exclusively via typed Event Bus / Store (`src/state/`).
- **Data-Driven Content (`src/data/`):** All 48 sub-zones, quests, NPCs, state-reactive dialogues, 7 Lost Books, 36 Memory Shards, 52 crafting recipes, and 20 official obstacle courses stored in typed JSON/TS registries implementing all 8 canonical `04` schemas.

---

## 3. 1,060-Milestone Atomic Execution & Anti-Bug Protocol
1. **Strict Sequential Execution (`M001`–`M1060`):** Follow `PROGRESS.md` in exact numerical order without skipping, merging, or compressing milestones. Each milestone is atomic (1–3 focused files, ~120–260 lines) so 2 milestones complete comfortably per run on `gemini-4-hydrogen (XHIGH)` under 50,000 output tokens.
2. **Zero-Drift Anti-Bug Guardrails:** Every single milestone must pass (a) Destructive-Truncation Guard (no existing file accidentally gutted), (b) JSON Syntax Pre-Check, (c) Strict `tsc --noEmit` (client + server), (d) `npm run build`, and (e) the **18-Test Human-Grade Superhuman Playwright QA Suite (`tests/smoke.spec.ts`)** before committing.
3. **20 Dedicated Checkpoint & Bug-Sweep Locks:** Built directly into `PROGRESS.md` (`M025`, `M040`, `M080`, `M120`, `M160`, `M210`, `M280`, `M350`, `M420`, `M490`, `M560`, `M625`, `M690`, `M745`, `M840`, `M910`, `M960`, `M999`, `M1025`, `M1060`) to audit regressions, LowRender FPS, difficulty scaling, and canon continuity across all 1,060 milestones.

---

## 4. Ultimate Expansion Scope (Phase 12: `M1000`–`M1060` — Strictly Zero Custom Assist Cheats)
Every requested modern indie quality-of-life, replayability, co-op, localization, mini-game, and modding feature is permanently integrated into Phase 12 (`M1000`–`M1060`) and fully specified in `docs/06` Sections 17–21:
- **Accessibility & Tailoring (`M1000`–`M1005`):** Text size scaling (`0.9x`–`1.35x`), Dyslexia-Friendly Sans-Serif font swap, rejection-safe Gamepad dual-rumble Haptics (`vibrationActuator`), and Pause-Menu emergency **Unstuck / Warp to Sanctuary Pad**. **STRICT EXCLUSION:** Do **NOT** implement Custom Assist Mode cheat sliders (no game-speed slider, no infinite stamina toggle, no invincibility toggle)—difficulty stays strictly within the 4 balanced canonical modes (`Explorer`, `Balanced`, `Veteran`, `Timeless`).
- **Exploration & Completionist QoL (`M1006`–`M1017`):** Up to 64 custom World Atlas map pins + 100%-cleared room highlights, Illustrated Enemy & Wildlife Bestiary, 30 zero-grind Achievements/Trophies, Biome Jukebox / Sound Test, `F9` Photo Mode + PNG screenshot capture, and 12 Story-Mode unlockable cosmetics.
- **Replayability & Challenge Modes (`M1018`–`M1025`):** Full Boss Rush / Pantheon Ladder (all 7 Sanctuary Guardians + Act IX 3-Phase Boss), New Game+ (`1.35x` scaled replay retaining Arts/Pick/Bestiary/Cosmetics/Recipes), Optional Permadeath / Ironman challenge slot, and Built-In Speedrun Timer with per-Act Auto-Splits.
- **Co-Op, Zero-Cost Cloud/Leaderboards, `i18n`, Mini-Games & Safe Mod API (`M1026`–`M1060`):** Local Split-Screen / Shared-Screen 2P Co-Op + Online 2P Co-Op (on the Render server), Zero-Password 16-char Cloud Save Sync & Global Online Leaderboards (hosted on the same free Render server with 100% offline local fallback), 4-language `i18n` (`English`, `Hindi`, `German`, `Spanish`), optional Fishing & Community Garden Planting mini-games, peaceful Restored Wildlife Companion Pet, and a strictly schema-validated declarative JSON Modding API (`window.__DW_MODS__`, zero `eval()`).
