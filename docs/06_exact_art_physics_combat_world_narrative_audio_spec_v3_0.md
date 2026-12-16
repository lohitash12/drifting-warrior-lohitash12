# Exact Production Specification — Zero-Ambiguity Implementation Bible (v3.2 — 1,060-Milestone Ultimate Complete Lock)
**Project:** Drifting Warrior: Race Against Time and Greed  
**Role:** Companion to `01`–`05` in `/docs/`. Eliminates all `TBD` gaps in visuals, `32x32` sprites, `1.4x` zoom, tuned physics, combat, 48 sub-zones, hazards, puzzles, 8 canonical data schemas, narrative depth, Web Audio, **4 Difficulty Modes**, and **Low-Spec Fast-Render Mode** across `M001`–`M1060`.

---

## 1. Procedural Pixel-Art, Palette, Auto-Tiling & Lighting Spec (`M004`, `M009`, `M141`–`M152`)

### 1.1 Virtual Canvas, Exploration Zoom & Pixel Grid Rules (MANDATORY)
- **Internal Resolution:** 640 × 360 virtual pixels (`16:9`), integer-scaled to fill viewport with `image-rendering: pixelated` and `ctx.imageSmoothingEnabled = false`.
- **Readable Exploration Camera Zoom (`M005`):** Default exploration zoom is **`1.4x`** (sharp ~`457 × 257` world px framed on screen so the hero and environment read crisply without squinting). Smoothly zooms out to **`1.0x`** inside wide boss arenas and Stumble Gauntlet races; legal zoom bounds **`1.0x`–`1.6x`**.
- **Tile Size:** 16 × 16 pixels. Pre-bake every world tile, sprite, and UI icon into offscreen `HTMLCanvasElement` atlases at startup—**NEVER** draw raw untextured `fillRect` boxes or flat `arc` circles for terrain, hero, or enemies.
- **Outline & Shading Rule:**
  - Every character, enemy, and foreground prop MUST have a **1px dark-tinted outline** (hue-shifted toward deep indigo/plum/umber—**never** pure `#000000`).
  - Every sprite and tile MUST use **at least 3-tone shading** (warm top-left highlight, saturated midtone, cool hue-shifted shadow) plus subtle `2×2` Bayer checkerboard dithering on stone, foliage, and sky gradients.
  - **Regime Layering Visual Rule:** Modern AI/regime tiles (bolted steel plates, rivets, red/amber LED strips) must visibly overlap weathered ancient carved stone seams, material joints, blocked staircases, water marks, and tool marks.

### 1.2 Locked 9-Biome Hex Color Ramps (Celeste × Stardew Valley Blend)
| Region | Sky Top -> Horizon | Primary Terrain (Light / Mid / Shadow) | Ancient Stone / Accent | Regime Metal / Hazard | Ambient Glow |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **0. The Low Crown** | `#2B3359` -> `#6A7AA6` | `#A89F91` / `#7C7267` / `#4A433D` | `#D8C7A8` / `#5CA4A9` | `#4F5D75` / `#E07A5F` | `#F2CC8F` |
| **1. Rootwater Basin** | `#2E5E6E` -> `#9AD1C8` | `#6AB04C` / `#3D7A47` / `#224833` | `#B8B29A` / `#48CAE4` | `#52606D` / `#F4A261` | `#90E0EF` |
| **2. Spindle Heights** | `#3A6EA5` -> `#DCEEFB` | `#C9D6DF` / `#8FA3B5` / `#52657A` | `#E8D8B0` / `#72EFDD` | `#3D4852` / `#FF9F1C` | `#CAF0F8` |
| **3. Drowned Archive** | `#14213D` -> `#284B63` | `#5C7AEA` / `#354F73` / `#1B2A4A` | `#C7B89E` / `#64DFDF` | `#3B4252` / `#E63946` | `#80FFDB` |
| **4. Emberglass Reach** | `#6B2D2C` -> `#F4A261` | `#E76F51` / `#B54834` / `#6A241E` | `#F1D3A1` / `#FFD166` | `#4A4E69` / `#FF4D6D` | `#FFE599` |
| **5. Hollow Meridian** | `#1A1423` -> `#372549` | `#774C60` / `#4A2E4B` / `#26162E` | `#B75D69` / `#C77DFF` | `#3C3F58` / `#FF5D8F` | `#E0AAFF` |
| **6. Verdant Circuit** | `#2D4A3E` -> `#A3C9A8` | `#84A98C` / `#52796F` / `#2F3E46` | `#CAD2C5` / `#56CFE1` | `#5C677D` / `#F9C74F` | `#B7E4C7` |
| **7. Aerie of Bells** | `#4A55A2` -> `#F8E8EE` | `#E2D9C8` / `#B4A792` / `#736859` | `#F4E2B8` / `#FFD700` | `#495057` / `#EF476F` | `#FFF3B0` |
| **8. Hall of Accord** | `#1F2937` -> `#8ECAE6` (Past) / `#3A1F2B` (Future) | `#D9C5A0` / `#9E8C6C` / `#5E503F` | `#F6E7CB` / `#00B4D8` | `#2B2D42` / `#D90429` | `#FFD166` |

### 1.3 Readable Sprite Dimensions & 14-State Hero Animation Mapping (1-to-1 with `05` Section 2)
- **Hero (Drifting Warrior):** **`32 × 32` px** sprite canvas (round body `20 × 20` px centered, unmistakable wide-brimmed ancient hat `24 × 9` px on top, dual side/bottom thruster nozzles `6 × 5` px; compact physics hitbox **`16 × 18` px**).
  - Required animation cycles covering **ALL 14 canonical `05` Player Movement States** (`M021`, `M142`):
    1. `GroundIdle` (4f, 6 FPS calm bob)
    2. `GroundWalk` (6f, 10 FPS bouncy round step)
    3. `GroundJump` (2f: rise/apex)
    4. `AirborneDrift` (4f, 8 FPS gentle float)
    5. `AirborneThrust` (4f, 12 FPS tilted into velocity + dual nozzle flare)
    6. `AirborneBoost` (4f, 16 FPS stretched + bright teal/gold core during `T` pulse-thrust burst peak)
    7. `AirBrake` (2f, 10 FPS flared counter-thrust stabilizer jets)
    8. `AirDash` (3f, 16 FPS teal streak + afterimage silhouette)
    9. `StaminaFall` (3f, 10 FPS sputtering gray smoke + tumbling arms)
    10. `WallSlide` (2f, 8 FPS braced wall friction sparks)
    11. `Possessing` (2f, 8 FPS glowing merged hat-crown atop possessed vessel)
    12. `Tumble` (4f, 14 FPS comical knockback spin)
    13. `HitKnockback` (2f: white impact flash + squash)
    14. `ScriptedCutscene` (2f: weary/exhausted posture for Act IX Parallel Realm)
    - Plus dedicated `HatThrow` overlay cycle (3f: windup/release/hatless head).
- **Round Enemies:** `28 × 28` px (standard) to `36 × 36` px (heavy). Round chassis with glowing optical eye/core flashing bright amber/red for **400ms** before every attack telegraph.
- **Bosses:** `56 × 56` px to `80 × 80` px multi-part articulated round/armored rigs with phase-damage cracks and glowing weak cores.
- **NPCs & Wildlife:** NPCs `28 × 32` px with unique silhouette props (Mira's satchel, Daya's water staff, Tavi's wind-goggles, Nemi's diving lens, Mahir's mason compass, Aven's root-shears, Iri's bell chime, Rivan's hooded cloak) + **`48 × 48` px** expressive pixel dialogue portraits (`neutral`, `happy`, `worried`, `determined`). Wildlife `10 × 10` px to `16 × 16` px (birds, glowing moths, pond frogs, root-foxes).

### 1.4 4-Bit Auto-Tiling & 5-Layer Parallax Depth
- **16-Variant Neighbor Bitmask (`N=1, E=2, S=4, W=8`):** Exposed top (`N=0`) grass/moss/metal lip + 2px top highlight; exposed bottom (`S=0`) beveled underside + vines/stalactites; exposed sides (`E=0`/`W=0`) 2px corner chamfer; interior (`15`) mortar seams + 10% decorative crack/fossil/rivet variants.
- **5-Layer Parallax Math:** Layer 0 (Sky gradient + celestial body, 0.05x), Layer 1 (Distant silhouettes tinted 45%, 0.15x), Layer 2 (Mid-far architecture tinted 25%, 0.35x), Layer 3 (Near-background ruins/trees, 0.65x), Layer 4 (Gameplay tilemap + entities, 1.0x), Layer 5 (Optional foreground beams/vines, 1.15x).
- **Dynamic 2D Lighting & Bloom:** Half-res (`320 × 180`) offscreen ambient tint canvas using `destination-out` radial light cones and `35%` additive `'lighter'` bloom halos (bypassed cleanly in `LowRender` mode — see Section 16).

---

## 2. Exact Tight Platforming, Cursor-Aimed Slightly-Slippery Pulse-Thrust Drift & Stamina Constants (`M010`–`M025`)

All simulation runs in `src/engine/physics/PlayerController.ts` at fixed `dt = 1/60 s` (clamped max frame delta `0.05 s`). Tuned specifically for crisp *Hollow Knight* / *Prince of Persia: The Lost Crown* responsiveness at **`1.4x` zoom** on `640×360`, paired with the signature **slightly-slippery pulse-thrust drifting jump** (NEVER continuous helicopter flying or hovering!).
**CRITICAL ORDER RULE (`M010` before `M011`):** Solid Floor & Tile AABB Collision (`M010`) MUST be active BEFORE pulse-thrust drifting (`M011`) so the hero NEVER sinks into brick floors or falls to the bottom canvas edge.

### 2.1 Cursor/Finger-Aimed Pulse-Thrust Drifting Jump (`KeyT` Default — NOT Continuous Flight!)
- **Hitbox:** Rounded-AABB **`16 × 18` px** centered inside the `32×32` hero sprite; hero feet rest flush on top of solid floor tiles.
- **Strict Separation from Jump:** `Space` is **Ground Jump ONLY** (zero stamina). **`T` (`KeyT`, fully remappable)** fires a discrete **Pulse-Thrust Drifting Jump** burst from grounded OR mid-air positions (holding `T` does NOT hover or fly continuously!).
- **Unified Multi-Platform Aim Vector (`InputManager.ts` from `M007`):**
  - **PC:** Projects the mouse cursor through the `1.4x` camera into world coordinates and computes the unit vector from hero center to cursor (falls back to held directional arrows/`WASD`, or upward-forward facing angle `(-0.45/+0.45, -0.89)` if cursor hasn't moved).
  - **Mobile / Touch (`TouchControls.tsx`):** Tracks independent multi-touch `pointerId` slots — when a **second finger** touches/points anywhere on screen, thrust aims directly toward that second finger's world position; when no second finger is active, thrust aims wherever the left **directional arrow / virtual joystick** points (or upward-forward if neutral).
  - **Gamepad (`GamepadAdapter.ts`):** Aims along the **Right Stick** (falling back to Left Stick if neutral), triggered by `RB` or `RT` (remappable).
- **Upward-Biased Pulse Impulse & Slightly-Slippery Momentum Drift:**
  - Each `T` pulse triggers a `140ms` crisp burst (`AirborneThrust`/`AirborneBoost`) with impulse speed **`265 px/s`** along the aim vector, blending **`0.38x`** of the hero's existing horizontal velocity (`vx = clamp(vx * 0.38 + aimX * 265, -240, 240)`). When aiming upward or horizontally (`aimY <= 0.15`), apply a guaranteed minimum upward pull (`vy = Math.min(aimY * 265, -185)`).
  - **Slightly-Slippery Drift ("Off by a Small Distance"):** Because existing inertia blends into the pulse and airborne horizontal drag is intentionally light (**`vx *= (1 - 1.8 * dt)`** while coasting), the hero carries a smooth, slightly-slippery glide slightly past/off the raw burst point without unfair RNG—rewarding rhythm, air-control (`A/D` `320 px/s^2`), and `Shift` air-braking.
  - **Real Gravity Fall & Mid-Air Chaining:** Once the `140ms` pulse completes, normal airborne gravity (**`440 px/s^2`**, terminal velocity `280 px/s`) genuinely pulls the hero back toward the ground. Pressing **`T`** again while still airborne fires another drifting jump directly from the hero's current mid-air position as long as stamina allows!
  - **Anti-Double-Tap Cooldown & Buffer:** `140ms` cooldown between consecutive `T` pulses prevents accidental jittery double-drains; `100ms` thrust input buffer ensures responsive chaining.
- **Air-Brake / Stabilize (`Shift` / `LT`):** Engages strong counter-thrust damping **`vx *= (1 - 10.5 * dt)`** (zeroes micro-drift below `6 px/s`) to cancel slippery carry for pinpoint ledge landings.

### 2.2 Thruster Stamina Pool, Segmented Bar & Permanent Expansion (`100 -> 220`)
- **Pool Range:** Starts at **`100.0`** max stamina; expands permanently across the campaign up to **`220.0`** via **Ancient Art #1** (`+20` in Act II -> `120`) plus **5 Rare AI-Guarded Stamina Core Vaults** (`+20` per cleared vault = `+100` across Acts I, II, IV, V, VII).
- **Per-Pulse Drain (Balanced):** **`22.0`** stamina per `KeyT` thrust pulse (usable from grounded OR mid-air positions) (multiplied by `DifficultyManager.staminaDrainMult` — `4–5` chained drifting jumps at base `100` stamina, scaling up to **`10` chained drifting jumps** at `220` max stamina!). Grounded `Space` jump costs **`0`** stamina.
- **Segmented HUD Bar & Progressive Audio:** HUD stamina bar renders subtle tick notches every `22` stamina so remaining bursts are readable at a glance; consecutive mid-air `T` pulses rise slightly in harmonic pitch, with low-fuel amber pulse + triangle icon + sputter SFX below `25.0`.
- **Final-Burst & Depletion (`stamina <= 0`):** Any positive stamina (`stamina > 0` while `!isStaminaLocked`) permits a final `KeyT` pulse that drains `22.0` (clamping to `0`) and immediately enters `StaminaFall` (`isStaminaLocked = true`). Gravity increases to `680 px/s^2` (terminal velocity `310 px/s`). Horizontal air steering remains responsive (`260 px/s^2`). **Zero fall damage ever.**
- **Regeneration & Re-Engage:** On solid ground `+55/s` (`+70/s` with Art #1, multiplied by `DifficultyManager.staminaRegenMult`); `isStaminaLocked` clears once `stamina >= 22.0` (1 full pulse) or `>= 20%` of `maxStamina`.

### 2.3 Tight Ground Walking, Jumping & Movement Juice (*Hollow Knight* × *PoP: Lost Crown* Feel)
- **Walk / Run Speed:** `105 px/s`, crisp ground acceleration `900 px/s^2`, crisp ground deceleration `1150 px/s^2` (with a subtle `90ms` landing traction settle when touching down from a fast horizontal drift so feet slide ~3–5px before locking grip).
- **Jump Physics (`Space` — Separate from `T` Thrust):** Initial velocity `-245 px/s`; early release multiplies `vy *= 0.48`; **zero stamina cost**.
- **Coyote Time, Corner Nudging & Input Buffering:** `100ms` coyote time; `120ms` jump/thrust/hat/parry/interact input buffer; `3px` Celeste-style corner nudging on head/ledge clips.
- **Wall-Slide & Bounce:** Wall-slide cap `80 px/s`; high-speed wall impact (`|v| > 160 px/s`) elastic bounce restitution `e = 0.32` + 2-frame hit-stop + dust puff.
- **Movement Juice:** Landing squash `(1.20, 0.80)` -> `(1.0, 1.0)` over `140ms`; jump stretch `(0.85, 1.16)`; hit-stop `50ms`; micro screen-shake `2.5px` decaying over `160ms`.

---

## 3. Hat Possession, 6 Archetypes, Combat & Act IX Multi-Boss Spec (`M041`–`M080`, `M755`–`M792`)

### 3.1 Hat Boomerang & Possession Constants
- **Throw Speed:** `320 px/s`, **Max Range:** `165 px`, **Return Speed:** `380 px/s` (hard safety timeout `1.4s` guarantees hat never gets stuck).
- **Remote Interaction & Emblem-Coded Enemy Door Locks:** Hits levers, switches, and ancient bells with golden chime + ripple without bypassing `isAncientProtected` locks. Regime security doors, biometric terminals, and rare AI-Guarded Stamina Vault gates display an emblem matching the nearby enemy archetype required to unlock them via Hat Possession (e.g., Scout Drone Phase Cloak through laser doors, Crusher Orb Seismic Slam through cracked blast-doors, Thermal Core Solar Vent on cryo-locks, Resonance Bot Harmonic Pulse on acoustic seals, Magnet Bot Polarity Tether on counterweight gates, Shield Sphere Reflector Dome on turret locks).
- **Possession Rules:** Duration `10.0s` (visible circular ring gauge). Early `E` / `Right-Click` release ejects hero upward with `400ms` i-frames and full stamina. `1.5s` post-release possession immunity prevents infinite chain-stunning.

### 3.2 The 6 Possessable Round Enemy Archetypes
| Archetype | Base HP | Movement While Possessed | Unique Primary Ability (`Left-Click` / `Space`) | Puzzle / Combat Role |
| :--- | :---: | :--- | :--- | :--- |
| **1. Crusher Orb** | 60 | Heavy ground roll (`120 px/s`), high knockback | **Seismic Slam:** Smashes cracked stone walls & stuns nearby bots (`35 dmg`). | Opens hidden caves & breaks armored shields. |
| **2. Scout Drone** | 35 | Fast 360-degree flight (`185 px/s`), zero stamina drain | **Phase Cloak:** Passes safely through timed laser/electric gates for `2.5s`. | Reaches switches behind security beams. |
| **3. Resonance Bot** | 45 | Smooth hover (`115 px/s`) | **Harmonic Pulse:** Emits visible soundwave ring revealing hidden walls & ringing tuning pillars. | Core Hollow Meridian & Aerie acoustics. |
| **4. Shield Sphere** | 75 | Slow hover (`90 px/s`) | **Reflector Dome:** Blocks & reflects enemy energy bolts back at `1.5x` damage. | Counters executive turrets & boss lasers. |
| **5. Magnet Bot** | 50 | Agile hover (`130 px/s`) | **Polarity Tether:** Pulls metal counterweights/crates or flings scrap projectiles (`25 dmg`). | Spindle Heights & Verdant Circuit mechanisms. |
| **6. Thermal Core** | 55 | Float (`110 px/s`), heat-immune | **Solar Vent:** Melts frozen/sealed wax locks & powers thermal updraft vents. | Emberglass Reach & Drowned Archive locks. |

### 3.3 Combat Scaling & AI Escalation Formula
- **Hero Base Stats:** Max HP `100` -> `180` (`+10` per genuine main Fragment, `+10` at 3 community restorations), Hat/Melee Strike `14–18` base dmg scaling to `38–48`, Invulnerability Frames `750ms`.
- **Asymmetric Scaling Rule:** Player effective DPS scales by `x1.28` per Act via Ancient Arts, while enemy HP scales by only `x1.12` per `aiAwarenessStage` (`0`–`4`) (scaled further by Difficulty Mode in Section 15).

### 3.4 Act IX 3-Phase Multi-Boss & Timeline Guardian Spec (`M755`–`M792`)
1. **Phase 1 — Director Vey's Executive Mech (`450 HP`):** Armored bipedal/hovering round-core mech. Sweeping Gold Laser (`600ms` telegraph), Deployable Shield Turrets (possessable), Ground Shockwave. Helped communities disable its outer shield generator at 50% HP.
2. **Phase 2 — Civic AI Avatar (`520 HP`):** Geometric floating sphere surrounded by rotating data-rings. Beat-Synced `RhythmClock` Beams, `3s` Gravity-Flip Pulse, possessable Seeker Orbs.
3. **Phase 3 — Combined Human-AI Hybrid (`650 HP`):** Combined lasers, collapsing arena floor tiles, high-speed dashes.
   - **Mandatory Exhaustion Trigger:** At `15% HP` (or after `75s` survival), a scripted surge drains stamina to `0` and drops hero unconscious -> triggers **THE ONLY FULL VISUAL CUTSCENE (Parallel Realm, `M777`–`M781`)** where the 7 magicians reveal they created the player using AI as a medium -> hero returns with restored resolve to finish the Hybrid, then faces the **Timeline Guardian** preventatively (`M786`–`M792`).

---

## 4. 48-Sub-Zone World Dimensions, Ore Curves, Liquid Sim & 7 Architectural Puzzles (`M081`–`M120`, `M129`–`M132`)

### 4.1 48-Sub-Zone Macro-Graph & Seed `#295150`
- **World Scale (50–100 Hr Foundation):** All 9 canonical regions contain **5 to 6 interconnected sub-zones** (**48 sub-zones total**, see Doc 02 World Atlas). Each sub-zone spans **`12 × 8` chunks** (`192 × 128` tiles = `3072 × 2048` virtual px), linked via verified bi-directional sub-zone portals and region gates on baseline QA seed `#295150` and all random seeds.
- **Prefab Safe-Zone Guarantee:** Before blending RNG Simplex noise terrain, `PrefabStamper.ts` MUST carve a clear-air rectangle of at least **`20 × 14` tiles** above a **`22 × 3` tile** solid `isAncientProtected: true` floor pad for every Knowledge Holder NPC, settlement hub, Sanctuary Pad, Fragment Sanctuary entrance, and portal.
- **Ore & Resource Distribution:** Stone/Timber (`12%`), Scrap Metal (`8%`), Emberglass (`5%`), Resonance Crystal (`4%`).
- **2D Water Simulation (`M099`–`M100`):** Runs at `10 Hz` on active chunks only (levels `0..8`), flowing downward first then equalizing horizontally; sluice gates toggle `isSolid` to visibly flood/drain Rootwater Basin and Drowned Archive basins.

### 4.2 Concrete Mechanics for All 7 Architectural Grammars (Multi-Chamber Sanctuaries, Zero Generic Hack Buttons)
| Grammar | Region | Interactive World Elements | Exact Solution Rule |
| :--- | :--- | :--- | :--- |
| **1. Water Stewardship** | Rootwater Basin (`1F`) | Stepped stone cisterns, 3 sluice valves, mineral water-line marks | Match water levels in all 3 stepped tanks to carved mineral marks so overflow floats the counterweight bridge across 3 sanctuary chambers. |
| **2. Air & Balance** | Spindle Heights (`2F`) | Rotatable wind vanes, counterweight pulleys, visible wind tunnels | Rotate wind vanes across upper/lower shafts to redirect gusts into the central hollow tower, lifting the stone counterweight to align the observatory sightline. |
| **3. Memory & Record** | Drowned Archive (`3F`) | Dry/wet index plaques, acoustic echo tubes, water-lock doors | Cross-reference 3 catalogue symbols across dry, flooded, and cave stacks to set the 3-dial archive index (unsolvable without recovered clues). |
| **4. Heat & Shade** | Emberglass Reach (`4F`) | Pivoting bronze mirrors, sun-shaft beams, thermal vents | Angle mirrors through shade corridors onto the solar receiver while managing heat gauge in shade pockets. |
| **5. Resonance & Structure** | Hollow Meridian (`5E`) | 4 tuned crystal pillars, Resonance Bot / Hat bell strikes | Strike pillars in ascending pitch order matching hidden wall echo ripples to shatter the harmonic seal. |
| **6. Ecological Integration** | Verdant Circuit (`6F`) | Local maintenance bots, irrigation valves, solar shutters | Reroute 2 local maintenance bots (via Hat/local terminal) to balance water and light simultaneously so living roots bridge to the Living Foundry. |
| **7. Assembly & Consent** | Aerie of Bells (`7E`) | 5 aligned civic bell towers synced to `RhythmClock` | Ring 5 bells on-beat (with full Visual Rhythm-Assist rings) synthesizing all 6 prior regional glyphs to open the Assembly Sanctuary. |

---

## 5. Expanded Narrative Depth, Book Prose & Exact Ending Thresholds (`M161`–`M840`)

### 5.1 Anti-Compression Content Minimums (50–100 Hour Substantive Lore)
- **Knowledge Holder & Major NPC Dialogues:** Every major NPC (Mira Venn, Daya Rell, Tavi Orun, Nemi Tal, Mahir Sen, Aven Dho, Iri Sol, Rivan, Tunnel Keeper Elder) MUST scale up to **8–12 distinct state-reactive dialogue trees** across their arc (`initial`, `lore_inquiry`, `task_active`, `clue_shared`, `sanctuary_ready`, `region_restored`, `post_betrayal`, `finale_alliance`, etc.), with **12–24 substantive lines** per major story beat and meaningful player choices. **Anti-Orphan Rule:** Starter NPC at `M124` MUST be **Mira Venn** (`id: 'mira_venn'`) so zero orphan stub NPCs exist.
- **Lost Books & Architectural Notes (7 Required Books):** Each Lost Book MUST contain **6–8 readable pages (`450–700 words` total)** clearly labeled as fictional in-world texts (`isFictionalInWorld: true` — zero fabricated real Vedic/Sanskrit scripture), embedding multi-clue architectural logic needed for that region's 3-chamber Sanctuary.
- **Memory Shards (36 Total Across the 6 Canonical `04` Sets):** 6 shards per set (*Hands That Built*, *Voices of the Hall*, *The Quiet Override*, *A Shelter for Wings*, *The Last Repair*, *The Dissenting Engineer*). Each shard contains a vivid 5–8 line echo transcript and `spoilerGuardPassed: true`. **Zero** shards may reveal or imply that the 7 magicians created the player.
- **Side-Quest Geography Lock:** *The Grammar of Stone* spans **Act IV (Emberglass Reach tool marks)** AND **Act V (Hollow Meridian bridge anchor repair)**; *The Small Lives Route* spans multi-habitat animal rescues culminating in Verdant Circuit's Quiet Wildlife Refuge.

### 5.2 Exact 6-Variable Ending Calculator (`src/state/EndingCalculator.ts`)
Tracked on a `0`–`100` scale:
- `communityTrust` (0–100): `+15` per major region restoration + `+10` per completed civic side chain.
- `knowledgeRecovery` (0–100): `+12` per recovered Lost Book + `+5` per architecture investigation / Memory Shard set.
- `aiAccountability` (0–100): `+25` Drowned Archive preservation AI, `+35` *A Garden in the Machine*, `+40` *The Robot Who Kept the Garden*.
- `ecologicalRecovery` (0–100): `+35` Rootwater Basin restoration, `+35` *The Small Lives Route*, `+30` Verdant Circuit pollinator corridor.
- `rivanResolution`: **`'unconfronted' | 'rejected' | 'supervised_restitution' | 'cooperation_without_forgiveness'`** (exact `04` canon wording!).
- `officialControl` (0–100, starts at `100`): `-15` per exposed regime override/ledger/detention record.

**Deterministic Ending Selection Priority (ALL 5 Endings Enforce Voluntary Surrender of Magical Powers):**
1. **Optional Secret Ending (*The Quiet Horizon*):** True Ending criteria met **AND** `hasFragmentOfWill === true` (optional 8th fragment).
2. **True Ending (*The Eternal Balance*):** `communityTrust >= 65` AND `aiAccountability >= 60` AND `ecologicalRecovery >= 60` AND `officialControl <= 40` AND `rivanResolution !== 'unconfronted'`.
3. **Betrayal Ending (*Fractured Accord*):** `rivanResolution === 'unconfronted'` OR (`officialControl > 70` AND `aiAccountability < 30`).
4. **Bad Ending (*Cycle Repeats*):** `officialControl > 60` AND `communityTrust < 40`.
5. **Neutral Ending (*The Guardian's Choice*):** Fallback when crisis resolves with partial reform.

---

## 6. Procedural Web Audio Music, Mixing & RhythmClock Spec (`M153`–`M158`)

### 6.1 Master Audio Graph (Zero Ear Fatigue)
`[4 Voices] -> [BiquadFilter (LowPass 2800Hz)] -> [StereoPanner] -> [Master Gain (0.65)] -> [DynamicsCompressorNode (-18dB, 4:1)] -> [AudioContext.destination]`.
- **4 Channels:** (1) Triangle/Sine Sub-Bass, (2) Filtered Ambient Pad (`1.2s` attack/release), (3) Plucked Sine/FM Lead with delay echo, (4) Soft Noise-Burst Percussion.

### 6.2 Locked 9-Biome Musical Scales & BPM Table
| Region | Musical Mode / Scale | Root | BPM | Mood & Instrumentation |
| :--- | :--- | :---: | :---: | :--- |
| **0. Low Crown** | Dorian | D | 92 | Reflective urban pulse, soft Rhodes-like sine chords |
| **1. Rootwater Basin** | Major Pentatonic | G | 86 | Warm plucked harp & gentle water marimba |
| **2. Spindle Heights** | Lydian | F | 104 | Airy flute-sine lead, sweeping wind filter pad |
| **3. Drowned Archive** | Natural Minor | C | 76 | Echoing underwater glass-bell tones, deep sub-bass |
| **4. Emberglass Reach** | Phrygian Dominant | E | 98 | Sun-baked plucked strings, dry shaker percussion |
| **5. Hollow Meridian** | Whole-Tone / Dorian | A | 82 | Resonant crystal chimes, long cavern delay tail |
| **6. Verdant Circuit** | Mixolydian | D | 100 | Hopeful organic synth-pluck + warm rhythmic pulse |
| **7. Aerie of Bells** | Major / Lydian | Bb | 110 | Sweeping brass-pad + harmonic temple bell overtones |
| **8. Hall of Accord / Boss** | Harmonic Minor | D | 124 (Boss) / 80 (Past) | Driving bass ostinato + arpeggio (Boss); solemn choral pad (Past) |

### 6.3 Beat-Synced `RhythmClock` & Procedural SFX
- `RhythmClock` uses `AudioContext.currentTime` (with `performance.now()` fallback when muted/locked), firing `onBeat`, `onHalfBeat`, and `beatProgress (0..1)` so music-timed gates, poles, and Aerie bells are **100% playable muted** via Visual Rhythm-Assist rings.
- Required SFX (`SfxSynth.ts`): Progressive pitch-escalating `T` pulse-thrust burst, low-stamina sputter, footstep tap, hat boomerang whoosh, possession chime (major 7th arpeggio), mining crack/break, parry clang, fragment fanfare (Lydian 4-note chord).

---

## 7. Controls, Gamepad/Touch, Camera, Platforming, Biome Physics & Core Hazards (`M005`–`M040`, `M961`–`M972`)

### 7.1 Zero-Conflict PC Controls & Full Key Remapping (`M007`, `M962`)
- `A` / `D` or `ArrowLeft` / `ArrowRight`: Crisp Ground Walk/Run (`105 px/s`) and subtle airborne drift steering (`320 px/s^2`); `W`/`S` or `Up`/`Down`: Look / Directional fallback aim / `S+Space` one-way drop-through / `S+Attack` Aerial Pogo.
- `Space`: **`GroundJump` ONLY** (`-245 px/s`, early release `x0.48`, `100ms` coyote time, `120ms` buffer, **zero stamina**).
- **`KeyT` (Default — Fully Remappable):** **Pulse-Thrust Drifting Jump** — fires a `265 px/s` upward-biased thruster burst toward the **mouse cursor** (world-space projected through `1.4x` zoom) with slightly-slippery momentum carry (`1.8` air drag) followed by real gravity fall (`440 px/s^2`); tap `T` again mid-air to chain another drifting jump from the current position while stamina lasts (`22` stamina/pulse).
- `ShiftLeft` / `ShiftRight`: `AirBrake` (`10.5` damping — cancels slippery drift immediately).
- `Right-Click` (`preventDefault` on `contextmenu`) or `KeyE`: Hat Boomerang / Possess Enemy / Unlock Emblem Door / Release Possession.
- `Left-Click`: Slot 1 = Combat Strike (default active), Slot 2 = Energy-Pick Mine, Slots 3–9 = Place Block / Use Item; during possession ALWAYS triggers Possessed Ability.
- `KeyJ`: Primary Combat Strike | `KeyF`: Interact / Rest / Sling-Rescue | `KeyQ`: Heal | `KeyR` / `KeyC` / `KeyV`: Ancient Arts #2, #3, #4 | `Digit1`–`Digit9` / Wheel: Hotbar | `KeyI`: Inventory | `KeyM`: Atlas Minimap | `KeyB`: Journal/Books | `KeyH`: Puzzle Hints | **`F8`**: Toggle Low-Spec Fast-Render Mode | **`F9`**: Photo Mode | `Escape`: Pause Menu.
- All actions are click-to-rebind with conflict-swap and Reset-to-Defaults, persisting in `localStorage['dw_keybinds_v1']` and `SaveDataV1.settings`.

### 7.2 Console Gamepad (with Vibrations) & Multi-Touch Mobile Controls (`M963`–`M964`, `M1001`–`M1002`)
- **Gamepad API (`GamepadAdapter.ts`):** Left Stick (0.15 deadzone) walk/drift steer/fallback aim, Right Stick (0.20) Thrust & Hat aim, `A` Ground Jump, `RT` Pulse-Thrust Drifting Jump, `LT` Air-Brake, `RB` Hat/Release, `X` Attack/Tool, `Y` Interact, `B` Air-Dash, `LB` Heal, `D-Pad` Hotbar/Arts, `Start` Pause, `Select` Atlas — all remappable with `dual-rumble` Controller Vibrations (`HapticsManager.ts`) on `T` thrust kick, low-stamina sputter, hard landings, parries, possession, Seismic Slam, and Thruster Core absorption.
- **Mobile Multi-Touch (`TouchControls.tsx` + `InputManager.ts`):** Auto-activates on `(pointer: coarse)` or Settings toggle. `96×96` left virtual directional arrow/joystick for movement, dedicated `52px` **Jump** and **Thrust Drift** pads, drag-aim Hat pad, `48px` Attack/Tool, `38px` Brake/Interact/Heal pills. **Second-Finger & Arrow Aiming:** independent `pointerId` tracking detects any **second finger** touching/pointing on the playfield and aims the Thrust Drift pulse directly toward that finger; when no second finger is present, Thrust automatically aims wherever the **directional arrow / virtual stick** points.

### 7.3 Camera Tracking, Framing & Transitions (`M005`)
- Central deadzone `28×18 px`; velocity look-ahead `clamp(vx*0.24, -36, 36)`, `clamp(vy*0.20, -22, 22)` smoothed at `4.0/s`; follow damping `6.5/s`; round `Math.round(camX), Math.round(camY)` strictly at draw time.
- **Zoom:** `1.4x` default exploration; `1.0x` wide boss arenas & Gauntlet races; `1.5x` sanctuary dialogue close-ups (bounds `1.0x`–`1.6x`).
- **Portal Transition:** `250ms` indigo fade (`#14182B`, never `#000000`) -> chunk load & `1.2s` audio crossfade -> `250ms` fade-in with `600ms` spawn i-frames.

### 7.4 Slopes, One-Way Platforms, Moving Platforms & Corner Nudging (`M017`–`M018`)
- `45°` (`1:1`) and `26.5°` (`2:1`) smooth slope snapping (`0.90x` uphill, `1.05x` downhill); one-way platforms (`S+Space` `220ms` drop-through); moving platform delta applied before AABB collision; Celeste-style `3px` corner nudging.

### 7.5 Elemental & Biome Physics (`M026`–`M030`)
- **Underwater (Rootwater & Drowned Archive):** Zero suffocation meter; `0.78x` max speed, fluid drag `4.2`, upward buoyancy `-35 px/s^2`, `0.75x` stamina drain, `1100 Hz` muffled low-pass, bubble particles.
- **Wind Tunnels (Spindle Heights):** Directional force `320 px/s^2` (capped `185 px/s` drift), wind ribbons, explicit `0`-force Calm Pockets behind solid wind-breaks.
- **Heat & Shade (Emberglass Reach):** Direct sun shafts `+14/s` `heatGauge (0..100)`, shade cools `-35/s`; `>80` = `1.35x` stamina drain; `100` = `6 HP/s` (`Thermal Core` & `Amber Salve` = 100% immune).
- **Gravity-Reversal Zones:** Invert airborne drift gravity (`-440`) and `StaminaFall` gravity (`-680`), flip sprite vertically, ceilings become walkable ground (`WASD` controls NEVER invert).

### 7.6 Full Core & Optional Hazards Spec (Aligned 1-to-1 with `03` Section 4 — `M031`–`M036`, `M841`–`M850`)
Every hazard from `03` is implemented in `src/engine/mechanics/Hazards.ts` for BOTH Story sub-zones AND Stumble Gauntlet:
1. **Music-Timed Poles & Closing Gates:** Strictly synced to `RhythmClock` (`2 beats extended/open`, `2 beats retracted/shut`, `0.5`-beat Visual Rhythm-Assist warning flash).
2. **Moving Rock Formations & Rolling/Swinging Boulders:** Patrol `75–130 px/s` or `2.6s` pendulum; impact `18 dmg` + `220 px/s` knockback.
3. **Spinning Hazard Rings:** `1.4–2.6 rad/s`; bumper arms impart `210 px/s` knockback + `380ms` tumble.
4. **Collapsing Platforms:** Shake `0.65s` on touch -> drop for `3.0s` -> fade-respawn `0.4s`.
5. **Timed Electric Fields:** `2.0s` ON / `1.5s` OFF (`0.45s` spark-up telegraph); passable via `Scout Drone` Phase Cloak or `Air-Dash`.
6. **Floating Debris & Minefields (`03` Gauntlet/Story Hazard):** Drifting buoyant scrap clusters (`25–45 px/s` bobbing sine paths); proximity mines arm for `500ms` with concentric amber pulse before a `44 px` burst (`20 dmg` + knockback, destroyable safely by Hat throw or Shield reflection).
7. **Timed Laser / Energy Traps (`03` Gauntlet/Story Hazard):** Emitter pairs telegraph a thin dotted beam for `550ms` before firing a `1.2s` solid plasma beam (`22 dmg`, deflectable by `Shield Sphere` Reflector Dome or bypassed by `Scout Drone` Phase Cloak).
8. **Bounce Pads, Conveyors & Narrow Flappy-Style Boost Gates:** Bounce launch `320 px/s`, conveyor `±90 px/s`, boost gate restores `+40` stamina + `0.7s` speed surge (`240 px/s`).

---

## 8. Tactical Enemy AI, Hero Combat, Healing/Respawn & Boss Pacing (`M051`–`M080`)
- **Tactical Enemy AI:** `Patrol -> Alert -> Reposition/Flank -> 400ms Telegraph -> Attack -> Recovery -> Stun`. LoS vision `220 px` (`280 px` at Stage 3+), leash `360 px / 4.0s`, role-based spacing (`95–155 px` ranged orbit + 8-ray `32 px` whisker avoidance), velocity lead-aiming capped by Stage & Difficulty, `28 px` anti-stacking repulsion, **`CombatCoordinator` max `2` Attack Tokens** (`3` on Veteran/Timeless), Stage 2+ Scout Drone evasive sidestep & Shield Sphere frontal arc rotation, Stage 0 non-hostile hub service drones, zero mid-room respawn spam.
- **Hero Melee, Pogo & Parry:** 2-hit wind-arc sweep (`26×22 px`, `260ms` cd, `14/18` base dmg scaling to `38/48`); downward aerial pogo bounces `vy = -190 px/s` + `+12` stamina; Hat-Deflect Parry (`160ms` Balanced window, scaled by Difficulty) reflects bolts at `1.5x` dmg, staggers melee `0.9s`, refunds `+25` stamina.
- **Ancient Arts #1–#4 & Rare AI-Guarded Stamina Core Vaults (`100 -> 220` Max Stamina):** #1 Stamina Expansion (`+20` max stamina `100->120`, `+55->+70/s` ground regen, Act II) + **5 Rare AI-Guarded Structures (`Regime Relay Vaults` / `Sealed Thruster Sanctums` in Acts I, II, IV, V, VII)** protected by tactical AI squads, turrets, and emblem-coded enemy-possession doors—each cleared vault awards a permanent **Thruster Core (`+20` max stamina, 5 × 20 = +100 -> `220` total max stamina / 10 chained drifting jumps)**; #2 Resonance Pulse (`KeyR`, `4s` cd, `110px` ring, Act IV), #3 Air-Dash (`KeyC`, `1.8s` cd, `220ms` burst `300 px/s`, `180ms` i-frames, Act VI), #4 Shield Aura (`KeyV`, `8s` cd, `1.4s` ward absorbing 1 hit & reflecting bolts, Act VII).
- **Sanctuary Pads, Healing & Zero-Grind Respawn:** `KeyF` on Sanctuary Pad refills HP, stamina, all Repair Charges (3 Balanced / 5 Explorer / 2 Veteran+Timeless), auto-saves, sets respawn anchor. `KeyQ` channels `0.65s` to restore HP (`35` Balanced). At `0 HP`, respawn at last Sanctuary Pad with **ZERO lost items, resources, quests, or fragments**.
- **Boss Cadence & Timeline Guardian:** Mandatory 3-Beat cadence (Telegraph `500–650ms` -> Active -> `1.3–1.8s` Punish Window). Timeline Guardian (`M786`–`M792`) is a `45s` / 3-pillar playable restraint trial + 3 philosophical probes with steadfast resolve shield (`0` cheap-shot deaths), ending in voluntary power surrender.

---

## 9. Sandbox Economy, Mining Tiers, Anti-Cheese, 52 Recipes, Fast Travel & Echo Zones (`M094`–`M120`)
- **3 Pick Tiers (Reach `5 tiles` = `80 px`):** T1 Starter (`1.0`: Dirt/Wood/Stone/Scrap), T2 Tempered (`1.8`: Emberglass/Regime Alloy), T3 Harmonic (`2.6`: Resonance Crystal).
- **Anti-Build-Cheese:** Strictly block mining/explosions on `isAncientProtected: true` AND block placing blocks inside active boss arenas, `isPuzzleZone: true` rooms, or overlapping entities.
- **36-Slot Inventory (`9` Hotbar + `27` Backpack) & 52 Recipes:** 6 Tools/Upgrades, 8 Consumables, 10 Traversal/Exploration Gadgets, 10 Community Restoration Kits, 18 Structural/Biome Building Blocks.
- **Atlas Fast Travel (`KeyM`) & Echo Zones:** Click any unlocked Sanctuary Pad to fast-travel; `64×64` Echo Zones phase-shift hidden ancient geometry for `12s` via `KeyF` or `Resonance Pulse` (`KeyR`).

---

## 10. Living World Clock, NPC Routines, Wildlife Sling-Rescue & Post-Credits (`M121`–`M134`, `M803`–`M840`)
- **12-Minute Day/Night Clock:** Night tint strictly `<= 0.42` opacity.
- **NPC Safe-Zone Routines:** 2–3 waypoints strictly inside Prefab Safe-Zone + golden diamond pin on World Atlas Minimap.
- **Wildlife & Animal Sling-Rescue:** Restored areas spawn 4–8 ambient wildlife; `KeyF` lifts injured animals into a `0`-damage protective sling (`0.85x` air speed) for *The Small Lives Route*.
- **Dialogue UX & Post-Credits Free-Roam:** First press finishes typewriter line, second advances; `Log` shows last 20 lines. Post-credits sets `campaignCompleted: true` and returns hero directly outside Act IX Hall of Accord for free-roam/completion.

---

## 11. Exact Canonical Data Schemas & Persistence Contract (ALL 8 `04` Schemas + `SaveDataV1`)
All registries in `src/data/` and `src/state/` MUST conform to these exact TypeScript interfaces:
1. **`QuestObjective`:** `{ id: string; text: string; type: 'talk' | 'investigate' | 'restore' | 'puzzle' | 'deliver' | 'defeat_trial' | 'locate'; targetId: string; requiredCount: number /* STRICTLY <= 14 zero-grind */; completed?: boolean }`
2. **`QuestDefinition`:** `{ id: string; title: string; regionId: number; subZoneId: string; giverNpcId: string; category: 'main' | 'side' | 'restoration'; prerequisites: string[]; objectives: QuestObjective[]; rewards: { storyFlags?: Record<string, boolean | string | number>; endingDeltas?: Partial<EndingVariables>; restorationId?: string; itemDrops?: Array<{ itemId: string; count: number }> } }`
3. **`CharacterDefinition`:** `{ id: string; name: string; role: 'knowledge_holder' | 'companion' | 'caretaker' | 'friendly_ai' | 'antagonist' | 'guardian'; regionId: number; subZoneId: string; spriteProp: string; portraitId: string; safeZoneWaypoints: Array<{ x: number; y: number }>; dialogueTreeIds: string[] }`
4. **`RegionDefinition`:** `{ id: number; key: string; name: string; verticalTier: string; architecturalGrammar: string; knowledgeHolderId: string | null; subZones: Array<{ id: string; name: string; widthChunks: 12; heightChunks: 8; sanctuaryPadId?: string; portalTargets: string[] }>; paletteKey: string; musicKey: string }`
5. **`LoreEntry`:** `{ id: string; kind: 'lost_book' | 'memory_shard' | 'architectural_note'; regionId: number; title: string; isFictionalInWorld: true; fictionalDisclaimer?: string; pages?: string[] /* 6-8 pages for Lost Books */; echoLines?: string[] /* 5-8 lines for Memory Shards */; setId?: string; puzzleClueKey?: string; spoilerGuardPassed: true }`
6. **`StoryFlag`:** `{ key: string; value: boolean | string | number; setInAct: number; description: string }`
7. **`FragmentRecord`:** `{ id: 'frag_1' | 'frag_2' | 'frag_3' | 'frag_4' | 'frag_5' | 'frag_6' | 'frag_7' | 'decoy_vey' | 'frag_8_will'; name: string; regionId: number; countsTowardSevenGate: boolean /* true ONLY for frag_1..frag_7 */; collected: boolean; exposedAsDecoy?: boolean }`
8. **`EndingProfile`:** `{ id: 'secret' | 'true' | 'betrayal' | 'bad' | 'neutral'; title: string; surrendersAllPowers: true; summaryCards: string[]; communityOutcome: string; aiOutcome: string; ecologyOutcome: string }`
9. **`DialogueTree`:** `{ id: string; npcId: string; stateKey: string; lines: Array<{ speaker: string; mood: 'neutral' | 'happy' | 'worried' | 'determined'; text: string }>; choices?: Array<{ label: string; setsFlag?: string; endingDelta?: Partial<EndingVariables>; nextLineIndex?: number }> }`
10. **`SaveDataV1` (`SaveManager.ts` — OPFS primary + IndexedDB fallback, dual-slot primary+backup):** `{ schemaVersion: 1; slotId: 1 | 2 | 3; savedAtIso: string; playtimeSec: number; worldSeed: number; regionId: number; subZoneId: string; lastSanctuaryId: string; player: { x: number; y: number; hp: number; maxHp: number; stamina: number; maxStamina: number; repairCharges: number; unlockedArts: number[]; pickTier: 1 | 2 | 3 }; inventory: { hotbar: ItemSlot[]; backpack: ItemSlot[]; activeSlot: number }; modifiedChunks: Record<string, TileDelta[]>; quests: Record<string, 'Available' | 'Active' | 'Completed'>; genuineFragments: string[]; decoyFragmentExposed: boolean; hasFragmentOfWill: boolean; aiAwarenessStage: 0 | 1 | 2 | 3 | 4; booksRead: string[]; memoryShardsFound: string[]; restorationsCompleted: string[]; clearedStaminaVaults?: string[]; unlockedSanctuaries: string[]; storyFlags: Record<string, boolean | string | number>; endingVars: EndingVariables; campaignCompleted: boolean; isNgPlus?: boolean; isIronman?: boolean; customMapPins?: Array<{ id: string; subZoneId: string; x: number; y: number; icon: string; label?: string }>; gardenPlots?: Record<string, { seedId: string; plantedAtSec: number; watered: boolean }>; activeCompanionPet?: string | null; activeCosmetic?: string | null; settings: { difficulty: DifficultyId; renderQuality: RenderQualityId; autoAdaptiveLowRender: boolean; musicVol: number; sfxVol: number; screenShake: boolean; visualRhythmAssist: boolean; highContrast: boolean; touchControls: 'auto' | 'on' | 'off'; keybinds: Record<string, string>; textScale?: 0.9 | 1.0 | 1.18 | 1.35; dyslexiaFont?: boolean; hapticsIntensity?: 0 | 0.5 | 1; locale?: 'en' | 'hi' | 'de' | 'es' } }`

---

## 12. Stumble Gauntlet (20 Courses), Anti-Pinball Physics & Custom Map Studio (`M841`–`M910`)
- **Anti-Pinball Physics:** Restitution `0.65`, tumble lock `450ms`, max knockback velocity `310 px/s`, `600ms` post-tumble knockback immunity, `350ms` void checkpoint respawn with `100%` stamina.
- **3-Round Knockout Brackets:** 16 racers -> Round 1 Qualify Race (top 8) -> Round 2 Survival Arena (last 4 after 60s) -> Round 3 Crown/Fragment Final. Fair waypoint AI bots (`Casual 240ms`, `Agile 140ms`, `Ace 75ms`, zero rubber-band cheating).
- **20 Official Obstacle Courses (`src/data/official_obstacle_maps.json`):** 2+ distinct courses per biome across all 9 biomes + 2 Grand Synthesis finals, all validated for spawn, checkpoints, and finish.
- **Custom Map Studio:** `40–180 × 24–90` tiles, max **`64`** dynamic hazards, `50`-step Undo/Redo, Base64 JSON share codes `<= 64 KB`, IndexedDB local library.

---

## 13. Online PvP Authoritative Netcode, Wire Protocol & 4 Modes (`M911`–`M960`)
- Authoritative Node.js WebSocket server (`server/index.ts`, `render.yaml` ready) at `25 Hz` snapshots (`40ms`), `5s` heartbeat, `80ms` interpolation jitter buffer, `5s` disconnect grace + bot backfill, auto host migration.
- Lazy offline-safe client (`VITE_PVP_SERVER_URL` + editable Lobby Server URL; NEVER auto-connects on page load).
- Zero-grief hat policy (disarms rival hat `2.5s` without hijacking human controls; shared neutral Arena Robots spawn every `18s`).
- 4 Modes: Stumble Gauntlet Race, Hat-Possession Arena Brawl, Fragment Rush, Build & Battle.

---

## 14. Rendering Z-Order, SFX Envelopes, Platform Hardening & Runtime Caps (`M961`–`M999`)
- **12-Layer Draw Order:** `0` Sky -> `1` Far Horizon -> `2` Mid-Far -> `3` Near-Bg -> `4` Bg Tiles -> `5` Water -> `6` Foreground Auto-Tiled Terrain -> `7` Interactables/Pads/Wildlife/NPCs -> `8` Enemies/Bosses/Hero/Hat/Projectiles -> `9` Particles/Weather -> `10` Half-Res Lighting & Bloom (bypassed in `LowRender`) -> `11` Diegetic Prompts, Rhythm Rings & Foreground Beams.
- **Browser Lifecycle & PWA:** `LifecycleGuard.ts` auto-pause on `visibilitychange` + focus-gated `blur`; `FullscreenController.ts` with rejection-safe guards; OPFS primary + IndexedDB fallback + JSON export/import + Desktop Folder Sync; Mobile `touch-action: none` + `OrientationGuard.tsx` + iOS Safari `touchend/pointerup` audio unlock; Offline `manifest.webmanifest` + WebSocket-safe `public/sw.js` using local `public/` icons only.
- **Single-Click Main Menu (`MainMenu.tsx`):** Inline Story Seed (`#295150`), inline **Difficulty selector**, inline **LowRender quick toggle**, and 1-click **`Play Story`** button.

---

## 15. Four Canonical Difficulty Modes (`src/state/DifficultyManager.ts` — `M022`)
Switchable live anytime from Main Menu, Pause Menu, or Settings Menu without restarting or breaking saves. All 4 modes preserve **Zero-Grind Respawn** (zero item/fragment loss) and authentic architectural puzzles:

| Difficulty | Damage Taken | Enemy HP | Stamina Drain | Ground Stamina Regen | Parry Window | Repair Charges (Heal) | Lead-Aim Cap | Max Enemy Attack Tokens | Boss Telegraph Scale |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`Explorer`** | `0.60x` | `0.75x` | `0.70x` | `1.25x` | `220ms` | `5` (`+45 HP`) | `0.25` | `2` | `1.15x` |
| **`Balanced`** *(Default)* | `1.00x` | `1.00x` | `1.00x` | `1.00x` | `160ms` | `3` (`+35 HP`) | `0.78` | `2` | `1.00x` |
| **`Veteran`** | `1.40x` | `1.25x` | `1.15x` | `0.90x` | `125ms` | `2` (`+30 HP`) | `0.85` | `3` | `0.88x` |
| **`Timeless`** | `1.75x` | `1.45x` | `1.25x` | `0.85x` | `100ms` | `2` (`+25 HP`) | `0.92` | `3` | `0.82x` *(min 450ms)* |

---

## 16. Low-Spec Fast-Render Mode (`src/engine/render/RenderQuality.ts` — `M023`)
Engineered so *Drifting Warrior* holds a locked **60 FPS** on legacy dual-core integrated GPUs (e.g., Intel Core i5-2450M / Intel HD 3000) and budget mobile hardware. Toggleable live via Settings, Pause Menu, Main Menu, or **`F8`**, plus an optional **Auto-Adaptive FPS Drop Guard** (activates `LowRender` with a subtle toast if rolling FPS stays `< 48` for `5.0s`):

| Render Preset | Parallax Layers | 2D Lighting Pass | Additive Bloom (`lighter`) | Max Active Particles | Weather & Heat Shimmer | Chunk Cache Strategy |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **`High`** *(Default)* | Full 5 layers + fg beams | Active (`320×180` offscreen) | Active (`35%` halos) | `240` | Full rain/spores/shimmer/ripples | Pre-baked chunk canvas cache |
| **`Balanced`** | Full 5 layers | Active (`320×180` offscreen) | Disabled | `140` | Standard particles, no heat shimmer | Pre-baked chunk canvas cache |
| **`LowRender`** *(Fast-Render)* | Compact 3 cached layers | **Bypassed** (flat ambient tint only) | **Bypassed** | `60` | Minimal essential gameplay cues only | Aggressive static chunk caching; zero per-frame shadow/composite allocations |


---

## 17. Extended Accessibility, Haptics & Unstuck Spec (`M1000`–`M1005` — Zero Custom Assist Cheats)
- **STRICT EXCLUSION RULE:** Never add Custom Assist Mode sliders (no game-speed multiplier, no infinite stamina toggle, no invincibility toggle). Difficulty stays strictly within the 4 balanced modes (`Explorer`, `Balanced`, `Veteran`, `Timeless`).
- **Text Scaling & Dyslexia-Friendly Font (`M1000`):** CSS custom properties `--dw-text-scale` (`0.9`, `1.0`, `1.18`, `1.35`) and `--dw-font-mode` (`pixel` vs `dyslexia-sans` using clean open-counter sans-serif stack with increased letter/line spacing) persisted in `SaveDataV1.settings`.
- **Gamepad Dual-Rumble Haptics (`src/engine/core/HapticsManager.ts` — `M1001`–`M1002`):** Uses `gamepad.vibrationActuator?.playEffect('dual-rumble', { startDelay: 0, duration, weakMagnitude, strongMagnitude }).catch(() => {})` so Firefox, iOS Safari, and headless Playwright never throw errors. Profiles: Landing (`45ms, 0.25/0.15`), Hit (`110ms, 0.7/0.5`), Parry (`85ms, 0.9/0.4`), Seismic Slam (`160ms, 1.0/0.8`), Boost (`60ms, 0.2/0.35`). Scaled by Settings rumble intensity (`0%` / `50%` / `100%`).
- **Emergency Unstuck Warp (`M1003`):** Pause Menu button `"Unstuck: Warp to Sanctuary Pad"` teleports hero cleanly to `lastSanctuaryId` with full ground alignment, zero velocity, zero penalty, and a 3-second confirmation/cooldown (disabled during `ScriptedCutscene`).

---

## 18. Exploration QoL, Codex, Jukebox, Photo Mode & Cosmetics (`M1006`–`M1017`)
- **Custom World Atlas Map Pins & Cleared Rooms (`M1006`–`M1007`):** Up to `64` manual pins (`{ id, subZoneId, x, y, icon: 'lock'|'crack'|'wax'|'treasure'|'star'|'note', label? }`) persisted in `SaveDataV1`. Sub-zones with 100% discovered shards/books/restorations receive a warm golden atlas border.
- **Enemy & Wildlife Bestiary (`BestiaryStore.ts` / `BestiaryModal.tsx` — `M1008`–`M1009`):** Tracks every encountered round archetype (6), Sanctuary Guardian (7), Act IX Multi-Boss phases (3), Timeline Guardian (1), wildlife species (4), and fishing species (12) with live pre-baked pixel sprites and tactical counterplay entries.
- **30 Zero-Grind Achievements (`AchievementManager.ts` — `M1010`–`M1011`):** Stored globally in IndexedDB (`dw_achievements_v1`). Examples: *First Flight*, *Names We Remember*, *All 7 Lost Books*, *All 36 Memory Shards*, *Master Artisan (52 Recipes)*, *All 10 Side Chains*, *Eternal Balance (True Ending)*, *Quiet Horizon (Secret Ending)*, *All 5 Endings*, *Timeless Victor*, *Pantheon Clear (Boss Rush)*, *Iron Will (Ironman Clear)*, *Angler of the Basin*, *Community Gardener*, *Co-Op Accord*.
- **Biome Jukebox (`JukeboxModal.tsx` — `M1012`):** Plays/loops all 9 procedural Web Audio biome scales + Past Hall choral track + 124 BPM Boss track with live beat-ring visualizer.
- **Photo Mode (`PhotoMode.ts` — `M1013`–`M1014`):** `F9` or Pause button freezes fixed-timestep simulation, hides HUD, allows smooth WASD/arrow camera pan (`±240 px`) and `1.0x`–`2.0x` zoom, plus 1-click crisp PNG download.
- **12 Story-Mode Unlockable Cosmetics (`CosmeticsStore.ts` — `M1015`–`M1016`):** 12 earnable hat trims & round-body color ramps (strictly zero pure `#000000` hexes) usable across Story, Gauntlet, and PvP.

---

## 19. Replayability Modes: Boss Rush, NG+, Ironman & Speedrun Splits (`M1018`–`M1025`)
- **Boss Rush / Pantheon Ladder (`BossRushMode.ts` — `M1018`–`M1019`):** Sequential gauntlet of all 7 Sanctuary Guardians + Act IX 3-Phase Multi-Boss at `1.0x` boss camera zoom with Sanctuary Pad intermission rooms (refills HP/stamina/charges), Difficulty selector, and personal-best IGT.
- **New Game+ (`M1020`):** Launches from any `campaignCompleted: true` slot retaining Ancient Arts #1–#4, Pick Tier, Bestiary, Cosmetics, and 52 unlocked recipes while scaling enemy HP by `1.35x` and resetting story flags, quests, and all 7 genuine fragments.
- **Optional Permadeath / Ironman Mode (`M1021`):** Opt-in toggle on New Game slot creation (`isIronman: true`). Displays an Ironman crest; on `0 HP`, converts the run cleanly to an archived Ironman record (or optional standard continue with badge removed) without corrupting other slots.
- **Built-In Speedrun Timer & Auto-Splits (`SpeedrunTimer.ts` — `M1022`–`M1023`):** Tracks exact active gameplay milliseconds (excluding pause/loading screens), auto-splits on Prologue completion and Acts I–IX, and displays live gold (best segment) / green (ahead) / red (behind) deltas stored per category (`Any%`, `True Ending`, `100%`, `Boss Rush`).

---

## 20. Local & Online 2-Player Co-Op, Zero-Cost Cloud Sync & Leaderboards (`M1026`–`M1040`)
- **Local Split-Screen & Shared-Screen 2P Co-Op (`CoopManager.ts` — `M1026`–`M1029`):** Player 2 drops in via 2nd Gamepad or secondary keyboard (`J`/`L` walk, `I`/`K` aim/pogo, `RightShift` Ground Jump, `;` Pulse-Thrust Drift, `U`/`O` Hat/Strike). Unified shared camera when `dist(P1, P2) <= 220 px`; smooth dual `320×360` left/right split-screen viewports when farther apart (100% LowRender compatible). Shared story flags, switches, quests, and genuine fragments prevent desync or duplication.
- **Online 2P Co-Op (`server/coopRoom.ts` & `src/net/CoopClient.ts` — `M1030`–`M1033`):** Uses the same free Render WebSocket server (`render.yaml`) with 6-char Co-Op Room Codes and 25Hz state sync. Strictly lazy client—NEVER connects on boot.
- **Zero-Cost Cross-Device Cloud Save Sync (`server/cloudStore.ts` & `CloudSyncClient.ts` — `M1034`–`M1036`):** Optional manual save upload/download on the same Render server using a cryptographically random 16-character Sync Code (mounted on the SAME `process.env.PORT` HTTP/WS server; RAM cache + safe optional JSON snapshot in `process.env.CLOUD_DATA_DIR || '/tmp/dw-cloud'` with graceful error handling; no passwords or paid database; max `512 KB` validated `SaveDataV1` JSON; rate-limited; NEVER auto-connects on boot).
- **Global Online + Local Offline Leaderboards (`LeaderboardClient.ts` & `LeaderboardModal.tsx` — `M1037`–`M1040`):** Top-50 validated times per board (Speedrun categories, Boss Rush, and all 20 Official Gauntlet courses) hosted on the same Render server with server-side minimum plausible clear-time anti-tamper checks and automatic local IndexedDB leaderboard fallback when offline.

---

## 21. 4-Language Localization (`i18n`), Stardew Side Mini-Games, Companion Pet & Safe Modding API (`M1041`–`M1057`)
- **Multi-Language `i18n` (`src/i18n/LocaleManager.ts` — `M1041`–`M1046`):** Supports live switching across **`en` (English)**, **`hi` (हिन्दी / Hindi)**, **`de` (Deutsch / German)**, and **`es` (Español / Spanish)** with automatic lossless English fallback, persisted in `localStorage['dw_locale_v1']` and `SaveDataV1.settings`.
- **Fishing Mini-Game (`FishingMiniGame.ts` — `M1047`–`M1048`):** Optional timing-bar cast/reel mini-game at Rootwater Basin, Drowned Archive, and Past Hall waters (100% playable muted via visual ripple/tension bar) with 12 procedural pixel-art species feeding Bestiary & optional culinary/restoration ingredients.
- **Community Garden Planting (`GardenPlanting.ts` — `M1049`–`M1050`):** Optional 8-seed botanical planting/watering on restored Low Crown, Rootwater, and Verdant Circuit plots synced to `WorldClock` (grows herbal tea/salve ingredients; zero mandatory grind).
- **Peaceful Wildlife Companion Pet (`CompanionPet.ts` — `M1051`–`M1052`):** Toggleable rescued root-fox, glowing lantern moth, or sky-swift gently following the hero in hubs/exploration (safely perches away during bosses and cutscenes) with grounded `KeyF` pet emotes.
- **Safe Sandboxed Declarative Modding API (`ModApi.ts` & `ModManagerModal.tsx` — `M1053`–`M1056`):** Exposes `window.__DW_MODS__` accepting strictly schema-validated `.dwmod.json` packs (`<= 256 KB`) for custom biome hex palettes (rejecting pure `#000000`), crafting recipes, cosmetic hat skins, obstacle courses, and locale packs stored in IndexedDB. **SECURITY LOCK:** Strictly forbids `eval()`, `new Function()`, external HTTP URLs, or mutating canonical story flags / `isAncientProtected` locks.
