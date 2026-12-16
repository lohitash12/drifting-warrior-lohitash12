# Drifting Warrior: Race Against Time and Greed — v12.6 Ultimate 1,060-Milestone Complete Edition

**Complete, zero-loose-ends autonomous production package** for building the full **50–100 hour** 2D action-exploration game (`React 19 + TypeScript 5.7 + Vite 6 + HTML5 Canvas 60 FPS + Node.js WebSocket PvP/Co-Op/Cloud Server + Offline PWA`) cleanly from `M001` to `M1060`.

Nothing needs to be added manually—all 6 aligned specification docs (`docs/01`–`06`), local pixel-art assets (`public/`), anti-drift automation script, **18-Test Human-Grade Playwright QA Suite**, sole hourly Cloudflare Worker cron (`27 * * * *`, zero GitHub native cron), smart Cloudflare Pages deploy, and Render server blueprint are pre-bundled inside this archive.

---

## Everything Included in v12.6 Ultimate (Zero Custom Assist Cheats)
1. **All 6 Design Documents Aligned 1-to-1 (`docs/01`–`06`):** Every schema (`04`), all 14 movement states (`05`), all hazards (`03`), tuned `1.4x` zoom & `32×32` hero (`06`), and all 10 Non-Negotiable Canon Guardrails locked end-to-end.
2. **True 50–100 Hour Unsacrificed Campaign (`M001`–`M999`):** 9 canonical regions / **48 interconnected sub-zones**, 3-chamber Architectural Sanctuaries, 8–12 state NPC dialogue arcs, 7 fictional Lost Books (6–8 pages), 36 spoiler-guarded Memory Shards (6 sets), 10 zero-grind side chains, 52 crafting recipes, 10Hz 2D water, 20 official Gauntlet courses, Custom Map Studio, 4 Online PvP modes (+ offline bot fallback), and all 5 endings.
3. **4 Difficulty Modes (`M022`) & Low-Spec Fast-Render Mode (`M023`):** `Explorer`, `Balanced`, `Veteran`, and `Timeless` (**strictly ZERO Custom Assist cheat sliders**), plus `High` / `Balanced` / `LowRender` (`F8` + `<48 FPS` auto-guard) for locked 60 FPS on legacy dual-core integrated GPUs.
4. **Tight *Hollow Knight* × *PoP: Lost Crown* Ground Platforming + `T` (`KeyT`) Cursor-Aimed Slightly-Slippery Pulse-Thrust Drifting Jump (`M007`–`M025`, `M092`–`M093`):** Separate zero-stamina `Space` Ground Jump + `KeyT` upward-biased thruster pulse aimed toward your PC mouse cursor (or mobile second-finger touch with directional-arrow fallback; Right Stick on gamepad), slightly-slippery momentum carry into real gravity fall, mid-air re-thrust chaining, `Shift` Air-Brake, emblem-coded Hat-Possession door locks, full button remapping (`M962`), dual-rumble Controller Vibrations (`M1001`–`M1002`), and **5 Rare AI-Guarded Stamina Core Vaults** permanently expanding max stamina from `100` to `220`.
5. **Phase 12 Ultimate Expansion (`M1000`–`M1060`):**
   - **Accessibility, Haptics & Unstuck:** Text Size Scaling (`0.9x`–`1.35x`) + Dyslexia-Friendly Sans-Serif font swap, rejection-safe Gamepad dual-rumble Haptics, and Pause-Menu `"Unstuck: Warp to Sanctuary Pad"`.
   - **Exploration & Completionist QoL:** Up to 64 Custom World Atlas Map Pins + 100%-cleared room highlights, Illustrated Enemy & Wildlife Bestiary, 30 zero-grind Achievements/Trophies, Biome Jukebox / Sound Test, `F9` Photo Mode + PNG capture, and 12 Story-Mode unlockable cosmetics.
   - **Replayability & Challenge Modes:** Full Boss Rush / Pantheon Ladder (all 7 Sanctuary Guardians + Act IX 3-Phase Multi-Boss), New Game+ (`1.35x` scaled replay), Optional Permadeath / Ironman challenge slot, and Built-In Speedrun Timer with per-Act Auto-Splits.
   - **2-Player Co-Op, Free Cloud Sync & Leaderboards, `i18n`, Mini-Games & Safe Mod API:** Local Split-Screen / Shared-Screen 2P Co-Op + Online 2P Co-Op (on Render), Zero-Password 16-char Cross-Device Cloud Save Sync & Global Online Leaderboards (hosted free on Render with 100% offline local fallback), 4-language `i18n` (`English`, `हिन्दी`, `Deutsch`, `Español`), relaxing Fishing & Community Garden Planting mini-games, peaceful Restored Wildlife Companion Pet, and a strictly schema-validated declarative JSON Modding API (`zero eval()`).
6. **Bulletproof Hourly Automation & Cloudflare Cap Protection:**
   - **Cloudflare Worker ONLY** triggers the workflow **hourly** at `:27` UTC (`:57` IST) via `workflow_dispatch` (GitHub native `schedule` cron is completely removed), with an active-run + 40-minute anti-overlap guard so manual runs never double-stack.
   - Smart Cloudflare Pages deploy publishes `dist/` every 5 verified milestones (or immediately on `force_cloudflare_deploy`), staying well below Cloudflare's 500-builds/month free limit.

---

## Step 1 — Push to a Fresh Public GitHub Repository (Windows PowerShell)
Create a new **Public** repository on GitHub (for unlimited free GitHub Actions minutes), e.g., `lohitash12/drifting-warrior-lohitash12` (leave README / .gitignore / license unchecked).

Extract this ZIP into a clean folder (e.g., `C:\Projects\drifting-warrior-lohitash12`), open **PowerShell** inside that folder, and run:

```powershell
git init -b main
git config user.name "lohitash12"
git config user.email "lohitash12@users.noreply.github.com"
git add .
git commit -m "chore: initialize Drifting Warrior v12.6 (1,060-milestone ultimate package)"
git remote add origin https://github.com/lohitash12/drifting-warrior-lohitash12.git
git push -u origin main
```

---

## Step 2 — Create Cloudflare Pages Project (Direct Upload — Never Hits 500 Builds/Month)
```powershell
npx --yes wrangler login
npx --yes wrangler pages project create drifting-warrior-lohitash12 --production-branch=main
```
*(Because your GitHub repo name and Cloudflare Pages project name are both `drifting-warrior-lohitash12`, GitHub Actions auto-detects it with zero extra variables needed.)*
- Copy your **Cloudflare Account ID** from the right sidebar of your Cloudflare Dashboard.
- Create a Custom API Token (**My Profile → API Tokens → Create Token → Custom Token**) with **Account → Cloudflare Pages → Edit** permission.

---

## Step 3 — Configure GitHub Secrets & Permissions (1 Minute)
Open `https://github.com/lohitash12/drifting-warrior-lohitash12`:
1. **Settings → Actions → General → Workflow permissions:** Select **Read and write permissions** → **Save**.
2. **Settings → Secrets and variables → Actions → Secrets → New repository secret:**
   - **`GEMINI_API_KEY`**: Your Google AI Studio Gemini API key.
   - **`CLOUDFLARE_API_TOKEN`**: Your Cloudflare Pages Edit token.
   - **`CLOUDFLARE_ACCOUNT_ID`**: Your Cloudflare Account ID.
3. *(Optional)* Add Repository Variable **`CLOUDFLARE_PAGES_PROJECT`** if your Pages project name differs from your GitHub repo name.

---

## Step 4 — Deploy the Hourly Cloudflare Worker Cron Trigger (`27 * * * *`)
1. On GitHub, create a Fine-Grained PAT for `drifting-warrior-lohitash12` with **Repository permissions → Actions: Read and write**.
2. In PowerShell inside your repo folder:
```powershell
cd cloudflare-worker
npx --yes wrangler deploy
npx --yes wrangler secret put GH_PAT
cd ..
```
*(Paste your GitHub PAT when prompted. If your repo isn't named `drifting-warrior-lohitash12`, edit `GH_REPO` in `cloudflare-worker/wrangler.toml` before deploying.)*

---

## Step 5 — Kick Off Run #1 & Optional Render Server (PvP + Online Co-Op + Cloud Sync + Leaderboards)
- Open **GitHub → Actions → Drifting Warrior Cloud Auto-Builder (v12.6 — 1,060 Milestones Ultimate Edition) → Run workflow** to start `M001`–`M002` immediately.
- Your live game updates automatically at **`https://drifting-warrior-lohitash12.pages.dev/`**.
- **Optional Free Render Server (After `M911`):** Connect `lohitash12/drifting-warrior-lohitash12` on [Render](https://render.com/) using the included root `render.yaml` to activate live Online PvP, Online 2P Co-Op, Cross-Device Cloud Save Sync, and Global Online Leaderboards (everything works offline locally even without Render).
