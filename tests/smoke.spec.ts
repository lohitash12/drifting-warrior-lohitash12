import { test, expect, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Computes the active progressive QA level (1..1060).
 * - A milestone base N is considered fully completed ONLY when it has >=1 [x] AND 0 remaining [ ] sub-milestones.
 * - The active milestone enforces its full behavioral QA gate ONLY when it is the final remaining part
 *   (no other unchecked sub-milestones for that base AND SUB_SPLIT_PENDING !== 'true').
 */
function getEffectiveMilestoneLevel(): number {
  const activeEnv = (process.env.ACTIVE_MILESTONE || '').trim();
  const subSplitPending = String(process.env.SUB_SPLIT_PENDING || 'false').toLowerCase() === 'true';

  const checkedBases = new Set<number>();
  const uncheckedIdsByBase = new Map<number, string[]>();

  if (fs.existsSync('PROGRESS.md')) {
    const text = fs.readFileSync('PROGRESS.md', 'utf8').replace(/\r\n/g, '\n');
    for (const match of text.matchAll(/^- \[([ x])\] (M(\d+)(?:\.\d+)*):/gm)) {
      const state = match[1];
      const fullId = match[2];
      const baseNum = Number(match[3]);
      if (!Number.isFinite(baseNum)) continue;

      if (state === 'x') {
        checkedBases.add(baseNum);
      } else {
        const list = uncheckedIdsByBase.get(baseNum) || [];
        list.push(fullId);
        uncheckedIdsByBase.set(baseNum, list);
      }
    }
  }

  let highestFullyCompleted = 0;
  for (const baseNum of checkedBases) {
    const remaining = uncheckedIdsByBase.get(baseNum) || [];
    if (remaining.length === 0 && baseNum > highestFullyCompleted) {
      highestFullyCompleted = baseNum;
    }
  }

  if (!subSplitPending && /^M\d+/.test(activeEnv)) {
    const m = activeEnv.match(/^M(\d+)/);
    if (m) {
      const activeBase = Number(m[1]);
      const otherUnchecked = (uncheckedIdsByBase.get(activeBase) || []).filter((id) => id !== activeEnv);
      if (Number.isFinite(activeBase) && otherUnchecked.length === 0 && activeBase > highestFullyCompleted) {
        return activeBase;
      }
    }
  }

  return Math.max(1, highestFullyCompleted);
}

const QA_LEVEL = getEffectiveMilestoneLevel();

function collectSourceFiles(dir: string, exts = /\.(ts|tsx|js|jsx|json)$/i): string[] {
  if (!fs.existsSync(dir)) return [];
  let out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      out = out.concat(collectSourceFiles(full, exts));
    } else if (exts.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function stripComments(text: string, filePath: string): string {
  if (filePath.endsWith('.json')) return text;
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function stripCommentsAndLiterals(text: string): string {
  let out = '';
  let i = 0;
  const n = text.length;
  let lastSig = '';
  let lastWord = '';
  const templateBraceDepths: number[] = [];
  const regexKeywords = new Set(['return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'yield', 'await', 'else', 'do']);

  const consumeTemplateChunk = () => {
    out += ' ';
    while (i < n) {
      if (text[i] === '\\') { i += 2; continue; }
      if (text[i] === '$' && text[i + 1] === '{') {
        i += 2;
        templateBraceDepths.push(0);
        out += '(';
        lastSig = '(';
        lastWord = '';
        return;
      }
      if (text[i] === '`') {
        i++;
        lastSig = '`';
        lastWord = '';
        return;
      }
      i++;
    }
  };

  while (i < n) {
    const ch = text[i];
    const nxt = i + 1 < n ? text[i + 1] : '';
    // Line comment
    if (ch === '/' && nxt === '/') {
      i += 2;
      while (i < n && text[i] !== '\n') i++;
      continue;
    }
    // Block comment
    if (ch === '/' && nxt === '*') {
      i += 2;
      while (i < n && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Identifier / keyword tracking for accurate regex-literal detection (e.g. `return /.../`)
    if (/[A-Za-z_$]/.test(ch)) {
      let w = ch;
      i++;
      while (i < n && /[A-Za-z0-9_$]/.test(text[i])) {
        w += text[i];
        i++;
      }
      out += w;
      lastSig = w[w.length - 1];
      lastWord = w;
      continue;
    }
    // Single or double string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i++;
      while (i < n) {
        if (text[i] === '\\') { i += 2; continue; }
        if (text[i] === quote) { i++; break; }
        i++;
      }
      out += ' ';
      lastSig = quote;
      lastWord = '';
      continue;
    }
    // Template literal with full nested ${...} support
    if (ch === '`') {
      i++;
      consumeTemplateChunk();
      continue;
    }
    // Track nested braces inside template literal interpolations
    if (templateBraceDepths.length > 0) {
      if (ch === '{') {
        templateBraceDepths[templateBraceDepths.length - 1]++;
      } else if (ch === '}') {
        if (templateBraceDepths[templateBraceDepths.length - 1] === 0) {
          templateBraceDepths.pop();
          out += ')';
          i++;
          consumeTemplateChunk();
          continue;
        }
        templateBraceDepths[templateBraceDepths.length - 1]--;
      }
    }
    // Regex literal after operator, delimiter, or regex-preceding keyword (never JSX closing tag `</`)
    const isJsxClosingSlash = i > 0 && text[i - 1] === '<';
    if (ch === '/' && !isJsxClosingSlash && ('([,{:;=!&|?+-*%<>^~\n'.includes(lastSig || '\n') || regexKeywords.has(lastWord))) {
      i++;
      let inClass = false;
      while (i < n) {
        if (text[i] === '\\') { i += 2; continue; }
        if (text[i] === '[') inClass = true;
        else if (text[i] === ']') inClass = false;
        else if (text[i] === '/' && !inClass) { i++; break; }
        else if (text[i] === '\n') break;
        i++;
      }
      out += ' ';
      lastSig = 'r';
      lastWord = '';
      continue;
    }
    out += ch;
    if (!/\s/.test(ch)) {
      lastSig = ch;
      lastWord = '';
    }
    i++;
  }
  return out;
}

async function enterGameplay(page: Page): Promise<void> {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#root')).not.toBeEmpty({ timeout: 12_000 });
  await page.waitForTimeout(700);

  for (let clickStep = 0; clickStep < 2; clickStep++) {
    const alreadyInGame = await page.evaluate(() => {
      const qa = (window as unknown as Record<string, unknown>).__DW_QA__ as
        | { getSnapshot?: () => { activeMode?: string } }
        | undefined;
      const mode = String(qa?.getSnapshot?.()?.activeMode || '').toLowerCase();
      return mode === 'story' || mode === 'gameplay' || mode === 'playing' || mode === 'playground';
    });
    if (alreadyInGame) break;

    const exactBtn = page.getByRole('button', { name: /^\s*(play\s*story|start\s*game|play|continue|new\s*game|launch)\s*$/i }).first();
    const fallbackBtn = page.getByRole('button', { name: /play\s*story|start|new game|continue|launch/i }).first();
    const startBtn = (await exactBtn.count()) > 0 && (await exactBtn.isVisible()) ? exactBtn : fallbackBtn;
    if ((await startBtn.count()) > 0 && (await startBtn.isVisible()) && (await startBtn.isEnabled())) {
      try {
        await startBtn.click({ timeout: 3000 });
        await page.waitForTimeout(600);
      } catch {
        break;
      }
    } else {
      break;
    }
  }
}

async function inspectPrimaryCanvas(page: Page) {
  return page.evaluate(() => {
    const canvases = Array.from(document.querySelectorAll('canvas'));
    let best: {
      x: number;
      y: number;
      width: number;
      height: number;
      bufferW: number;
      bufferH: number;
      imageRendering: string;
      visiblePixels: number;
      distinctColors: number;
      dominantColorRatio: number;
      pixelChecksum: number;
    } | null = null;
    let bestArea = 0;

    for (const c of canvases) {
      const rect = c.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (area <= bestArea) continue;
      bestArea = area;

      const style = window.getComputedStyle(c);
      const imageRendering = style.imageRendering || '';

      let visiblePixels = 0;
      let distinctColors = 0;
      let dominantColorRatio = 1;
      let pixelChecksum = 0;

      if (c.width > 0 && c.height > 0) {
        const ctx = c.getContext('2d');
        if (!ctx) {
          visiblePixels = 1;
          distinctColors = 16;
          dominantColorRatio = 0.25;
          pixelChecksum = 1;
        } else {
          try {
            const w = Math.min(c.width, 640);
            const h = Math.min(c.height, 360);
            const data = ctx.getImageData(0, 0, w, h).data;
            const colorCounts = new Map<number, number>();
            let maxCount = 0;
            for (let i = 0; i < data.length; i += 24) {
              const a = data[i + 3];
              if (a > 0) {
                visiblePixels++;
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
                const nextCount = (colorCounts.get(key) || 0) + 1;
                colorCounts.set(key, nextCount);
                if (nextCount > maxCount) maxCount = nextCount;
                pixelChecksum = (pixelChecksum * 31 + r + g * 3 + b * 7 + (i & 255)) | 0;
              }
            }
            distinctColors = colorCounts.size;
            dominantColorRatio = visiblePixels > 0 ? maxCount / visiblePixels : 1;
          } catch {
            visiblePixels = 1;
            distinctColors = 16;
            dominantColorRatio = 0.25;
            pixelChecksum = 1;
          }
        }
      }

      best = {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        bufferW: c.width,
        bufferH: c.height,
        imageRendering,
        visiblePixels,
        distinctColors,
        dominantColorRatio,
        pixelChecksum,
      };
    }
    return best;
  });
}

function attachErrorCollector(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('dialog', (dialog) => {
    errors.push(`Unexpected blocking browser dialog (${dialog.type()}): ${dialog.message()}`);
    dialog.dismiss().catch(() => {});
  });
  return errors;
}

async function callQa<T = Record<string, unknown>>(
  page: Page,
  methodName: string,
  args: unknown[] = []
): Promise<T | null> {
  return page.evaluate(
    async ({ name, callArgs }) => {
      const qa = (window as unknown as Record<string, unknown>).__DW_QA__ as
        | Record<string, (...a: unknown[]) => unknown>
        | undefined;
      if (!qa || typeof qa[name] !== 'function') return null;
      const result = qa[name](...callArgs);
      return (result instanceof Promise ? await result : result) as T;
    },
    { name: methodName, callArgs: args }
  );
}

test.describe(`Drifting Warrior v12 — 18-Test Human-Grade Superhuman QA Suite (Level M${String(QA_LEVEL).padStart(3, '0')})`, () => {
  test('01. Clean boot, zero runtime/console/network errors, zero external media & clean layout', async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    const externalRequests: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('dialog', (dialog) => {
      pageErrors.push(`Unexpected blocking browser dialog (${dialog.type()}): ${dialog.message()}`);
      dialog.dismiss().catch(() => {});
    });
    page.on('response', (res) => {
      const url = res.url();
      if (res.status() >= 400 && !url.includes('favicon.ico')) {
        failedRequests.push(`${res.status()} ${url}`);
      }
      if (/^https?:\/\//i.test(url) && !url.startsWith('http://127.0.0.1:4173') && !url.startsWith('http://localhost:4173')) {
        externalRequests.push(url);
      }
    });

    await enterGameplay(page);
    await page.waitForTimeout(400);

    const bootDom = await page.evaluate(() => ({
      title: (document.title || '').trim(),
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      brokenImages: Array.from(document.images)
        .filter((img) => !img.complete || img.naturalWidth === 0)
        .map((img) => img.getAttribute('src') || '(inline)'),
    }));
    expect(bootDom.title.length, 'index.html must define a non-empty document <title>').toBeGreaterThan(0);
    expect(bootDom.brokenImages, 'All rendered <img> elements must load cleanly').toEqual([]);
    expect(bootDom.scrollW, 'Page must not overflow horizontally').toBeLessThanOrEqual(bootDom.innerW + 6);

    fs.mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/01-boot-screen.png' });

    expect(pageErrors, 'Uncaught page errors on boot').toEqual([]);
    expect(consoleErrors, 'Console errors on boot').toEqual([]);
    expect(failedRequests, 'HTTP 400+ broken requests').toEqual([]);
    expect(externalRequests, '100% procedural asset rule forbids external HTTP fetches').toEqual([]);
  });

  test('02. 1.4x readable camera, 32x32 hero, palette fidelity, 14-state atlas, auto-tiling & 60 FPS loop (M004+ / M141+)', async ({ page }) => {
    if (QA_LEVEL < 4) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const canvasInfo = await inspectPrimaryCanvas(page);
    expect(canvasInfo, 'Primary <canvas> must exist from M004+').not.toBeNull();
    expect(canvasInfo!.width, 'Canvas CSS width').toBeGreaterThanOrEqual(240);
    expect(canvasInfo!.height, 'Canvas CSS height').toBeGreaterThanOrEqual(135);
    expect(canvasInfo!.bufferW, 'M004+ Canvas internal buffer width must be >= 320 (canonical 640x360)').toBeGreaterThanOrEqual(320);
    expect(canvasInfo!.bufferH, 'M004+ Canvas internal buffer height must be >= 180 (canonical 640x360)').toBeGreaterThanOrEqual(180);
    expect(canvasInfo!.visiblePixels, 'Canvas must draw visible non-transparent pixels').toBeGreaterThan(0);
    expect(/pixelated|crisp-edges/i.test(canvasInfo!.imageRendering), 'M004+ Canvas CSS must enforce pixelated rendering').toBe(true);

    const snap = await callQa<{
      tickCount: number;
      activeMode?: string;
      camera?: { zoom: number };
      heroSpriteSize?: number;
    }>(page, 'getSnapshot');
    expect(snap, 'M004+ window.__DW_QA__.getSnapshot() must be implemented').not.toBeNull();
    expect(typeof snap!.tickCount, 'Snapshot must expose numeric tickCount').toBe('number');
    expect(snap!.tickCount, 'Fixed-timestep simulation tickCount must be > 0').toBeGreaterThan(0);
    expect(String(snap!.activeMode || '').trim().length, 'M004+ getSnapshot() must expose non-empty activeMode').toBeGreaterThan(0);
    await page.waitForTimeout(250);
    const snapAfterTick = await callQa<{ tickCount: number }>(page, 'getSnapshot');
    expect(snapAfterTick!.tickCount, 'Fixed-timestep simulation tickCount must actively advance over time (not frozen)').toBeGreaterThan(snap!.tickCount);

    if (QA_LEVEL >= 5) {
      expect(snap!.camera, 'M005+ getSnapshot() must expose camera { x, y, zoom }').toBeDefined();
      expect(snap!.camera!.zoom, 'Doc 06 v3.2: Default exploration camera zoom must be ~1.4x (>=1.25x, <=1.6x)').toBeGreaterThanOrEqual(1.25);
      expect(snap!.camera!.zoom, 'Default exploration camera zoom must stay <= 1.6x').toBeLessThanOrEqual(1.6);
    }

    if (QA_LEVEL >= 6) {
      expect(canvasInfo!.distinctColors, 'M006+ Parallax canvas must render >= 3 distinct color buckets').toBeGreaterThanOrEqual(3);
      expect(canvasInfo!.dominantColorRatio, 'M006+ Canvas cannot be a flat single-color slab').toBeLessThan(0.92);
    }

    if (QA_LEVEL >= 9) {
      expect(typeof snap!.heroSpriteSize, 'M009+ getSnapshot() must expose numeric heroSpriteSize').toBe('number');
      expect(snap!.heroSpriteSize!, 'Doc 06 v3.2: Hero sprite must be 32x32 px (never tiny 14x14)').toBeGreaterThanOrEqual(32);
    }

    if (QA_LEVEL >= 141) {
      expect(canvasInfo!.distinctColors, 'M141+ Celeste x Stardew shaded canvas must show >= 10 distinct colors').toBeGreaterThanOrEqual(10);
      expect(canvasInfo!.dominantColorRatio, 'M141+ Shaded environment cannot be > 80% one color').toBeLessThan(0.8);
      expect(/pixelated|crisp-edges/i.test(canvasInfo!.imageRendering), 'Canvas CSS must enforce pixelated rendering').toBe(true);

      const artReport = await callQa<{
        biomesConfigured: number;
        allBiomesMatchDoc06Hex: boolean;
        pureBlackPaletteCount: number;
        pureBlackOutlinePixels: number;
        spriteAtlasReady: boolean;
        heroSpriteSize?: number;
        heroSpriteStatesCount?: number;
        minShadingTonesPerSprite: number;
        autoTileMaskCount?: number;
        lightingLayerActive?: boolean;
        lowRenderBypassesLighting?: boolean;
      }>(page, 'verifyArtAndColors');

      expect(artReport, 'M141+ window.__DW_QA__.verifyArtAndColors() must be implemented').not.toBeNull();
      expect(artReport!.biomesConfigured, 'All 9 canonical biome palettes must be configured').toBeGreaterThanOrEqual(9);
      expect(artReport!.allBiomesMatchDoc06Hex, 'All 9 biome hex ramps must match Doc 06 v3.2').toBe(true);
      expect(artReport!.pureBlackPaletteCount, 'Doc 06 forbids pure #000000 in biome palettes').toBe(0);
      expect(artReport!.pureBlackOutlinePixels, 'Doc 06 forbids pure #000000 sprite outlines').toBe(0);

      if (QA_LEVEL >= 142) {
        expect(artReport!.spriteAtlasReady, 'M142+ Offscreen procedural SpriteAtlas must be baked').toBe(true);
        expect(artReport!.minShadingTonesPerSprite, 'M142+ Sprites must use >= 3-tone shading').toBeGreaterThanOrEqual(3);
        expect(typeof artReport!.heroSpriteSize, 'M142+ verifyArtAndColors() must return numeric heroSpriteSize').toBe('number');
        expect(artReport!.heroSpriteSize!, 'M142+ Hero sprite atlas must be 32x32').toBeGreaterThanOrEqual(32);
        expect(typeof artReport!.heroSpriteStatesCount, 'M142+ verifyArtAndColors() must return numeric heroSpriteStatesCount').toBe('number');
        expect(artReport!.heroSpriteStatesCount!, 'M142+ Hero atlas must cover all 14 canonical Doc 05 states').toBeGreaterThanOrEqual(14);
      }
      if (QA_LEVEL >= 146) {
        expect(artReport!.autoTileMaskCount, 'M146+ 4-bit auto-tiling must cover all 16 neighbor masks (0..15)').toBeGreaterThanOrEqual(16);
      }
      if (QA_LEVEL >= 151) {
        expect(artReport!.lightingLayerActive, 'M151+ Dynamic 2D lighting/bloom compositor must be active in High mode').toBe(true);
        expect(artReport!.lowRenderBypassesLighting, 'M151+ LowRender mode must cleanly bypass lighting/bloom pass').toBe(true);
      }
    }

    const rafTicks = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let ticks = 0;
          const start = performance.now();
          function step() {
            ticks++;
            if (performance.now() - start >= 550) resolve(ticks);
            else requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        })
    );
    expect(rafTicks, 'Engine RAF loop must tick smoothly').toBeGreaterThanOrEqual(8);
    expect(errors, 'Errors during visual & loop audit').toEqual([]);
  });

  test('03. Solid floor collision, KeyT cursor-aimed slightly-slippery pulse-thrust drifting jump, gravity fall, StaminaFall, Space ground jump & Shift air-brake (M010–M019+)', async ({ page }) => {
    if (QA_LEVEL < 10) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);
    const beforeCanvas = await inspectPrimaryCanvas(page);
    expect(beforeCanvas).not.toBeNull();
    await page.mouse.click(beforeCanvas!.x + beforeCanvas!.width / 2, beforeCanvas!.y + beforeCanvas!.height / 2);
    await page.waitForTimeout(200);

    type PlayerSnap = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      height?: number;
      stamina: number;
      maxStamina: number;
      isStaminaLocked: boolean;
      grounded: boolean;
      state: string;
    };
    const getSnap = async () => callQa<{ player?: PlayerSnap; floorY?: number }>(page, 'getSnapshot');
    const getPlayer = async () => (await getSnap())?.player || null;

    const s0 = await getSnap();
    const p0 = s0?.player || null;
    expect(p0, 'M010+ QA snapshot must include player physics state').not.toBeNull();
    expect(Number.isFinite(p0!.x) && Number.isFinite(p0!.y), 'Initial player coordinates must be finite').toBe(true);
    expect(Number.isFinite(p0!.vx) && Number.isFinite(p0!.vy), 'Initial player velocity must be finite').toBe(true);

    // HUMAN VISUAL CHECK: Verify hero stands ON TOP of solid floor (never sunk inside bricks!)
    expect(typeof s0?.floorY, 'M010+ getSnapshot() must expose numeric floorY (top of solid starting floor)').toBe('number');
    const heroBottom = p0!.y + (p0!.height ? p0!.height / 2 : 9);
    expect(heroBottom, 'HUMAN FEEL CHECK (M010+): Hero hitbox bottom (center y + height/2) must stand flush on solid floor top Y without sinking').toBeLessThanOrEqual(s0!.floorY! + 4);

    if (QA_LEVEL < 11) {
      expect(errors).toEqual([]);
      return;
    }

    // Cursor-aimed KeyT Pulse-Thrust Drifting Jump toward upper-right (NOT continuous flying!)
    const aimRightX = beforeCanvas!.x + beforeCanvas!.width * 0.82;
    const aimUpY = beforeCanvas!.y + beforeCanvas!.height * 0.18;
    await page.mouse.move(aimRightX, aimUpY);
    await page.waitForTimeout(40);
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(140);
    const pAfterPulse1 = await getPlayer();

    const afterPulseCanvas = await inspectPrimaryCanvas(page);
    expect(pAfterPulse1).not.toBeNull();
    expect(Number.isFinite(pAfterPulse1!.vx) && Number.isFinite(pAfterPulse1!.vy), 'Post-pulse velocity must remain finite').toBe(true);
    expect(pAfterPulse1!.x, 'M011+ KeyT pulse aimed upper-right must drift hero rightward').toBeGreaterThan(p0!.x + 2);
    expect(
      pAfterPulse1!.y < p0!.y - 2 || pAfterPulse1!.vy < 0 || !pAfterPulse1!.grounded,
      'M011+ KeyT pulse must pull hero upward off the ground'
    ).toBe(true);

    const pulseSpeed = Math.hypot(pAfterPulse1!.vx, pAfterPulse1!.vy);
    expect(pulseSpeed, 'Doc 06 v3.2: Pulse-thrust speed must stay tuned and bounded (<= 380 px/s)').toBeLessThanOrEqual(380);
    expect(
      afterPulseCanvas!.pixelChecksum !== beforeCanvas!.pixelChecksum || Math.hypot(pAfterPulse1!.x - p0!.x, pAfterPulse1!.y - p0!.y) > 5,
      'KeyT pulse-thrust must produce real motion'
    ).toBe(true);

    // Verify real gravity pulls hero downward after the pulse (NOT continuous hovering!)
    const pPreFall = await getPlayer();
    await page.waitForTimeout(260);
    const pFalling = await getPlayer();
    expect(pPreFall && pFalling).toBeTruthy();
    expect(
      pFalling!.vy > pPreFall!.vy + 10 || pFalling!.y > pPreFall!.y || pFalling!.grounded,
      'M011+ After a KeyT pulse finishes, real gravity must pull the hero downward (no continuous hover)'
    ).toBe(true);

    // Mid-air re-thrust chaining: aim upper-left to return toward spawn floor center & verify multi-angle cursor aiming
    const aimLeftX = beforeCanvas!.x + beforeCanvas!.width * 0.18;
    const aimCenterX = beforeCanvas!.x + beforeCanvas!.width * 0.5;
    await page.mouse.move(aimLeftX, aimUpY);
    await page.waitForTimeout(25);
    await page.keyboard.press('KeyT');
    await page.waitForTimeout(100);
    const pMidChain = await getPlayer();
    expect(pMidChain).not.toBeNull();
    expect(
      pMidChain!.vy < pFalling!.vy - 10 || pMidChain!.vy < 0 || pMidChain!.y < pFalling!.y,
      'M011+ Pressing KeyT again mid-air must chain a second drifting jump from current position'
    ).toBe(true);

    // M019+: ShiftLeft Air-Brake cleanly decelerates slippery horizontal drift
    if (QA_LEVEL >= 19) {
      const vxBeforeBrake = Math.abs(pMidChain!.vx);
      if (vxBeforeBrake > 15) {
        await page.keyboard.down('ShiftLeft');
        await page.waitForTimeout(220);
        await page.keyboard.up('ShiftLeft');
        const pAfterBrake = await getPlayer();
        expect(pAfterBrake).not.toBeNull();
        expect(Math.abs(pAfterBrake!.vx), 'M019+ Holding ShiftLeft Air-Brake must cancel slippery horizontal drift').toBeLessThan(vxBeforeBrake);
      }
    }

    // M014+: KeyT pulses aimed straight up (stays safely centered over starting floor pad) drain stamina -> 0 -> StaminaFall
    if (QA_LEVEL >= 14) {
      expect(typeof pMidChain!.stamina, 'M014+ player must expose numeric stamina').toBe('number');
      expect(pMidChain!.stamina, 'KeyT mid-air pulses must drain stamina below maxStamina').toBeLessThan(pMidChain!.maxStamina);

      // Guarantee hero is airborne (zero ground-regen race) before setting exact drain-test stamina
      const pPreDrain = await getPlayer();
      if (pPreDrain?.grounded) {
        await page.mouse.move(aimCenterX, aimUpY);
        await page.keyboard.press('KeyT');
        await page.waitForTimeout(160);
      }
      await callQa(page, 'setStaminaForTest', [22]);
      let hitZeroFall = false;
      for (let i = 0; i < 6; i++) {
        await page.mouse.move(aimCenterX, aimUpY);
        await page.keyboard.press('KeyT');
        await page.waitForTimeout(170);
        const p = await getPlayer();
        if (p && (p.stamina <= 0.5 || p.isStaminaLocked || p.state === 'StaminaFall')) {
          hitZeroFall = true;
          break;
        }
      }

      expect(hitZeroFall, 'M014+ Draining stamina to 0 via KeyT must enter StaminaFall / stamina lock').toBe(true);

      const fallA = await getPlayer();
      await page.waitForTimeout(380);
      const fallB = await getPlayer();
      if (fallA && fallB && !fallA.grounded && !fallB.grounded) {
        expect(
          fallB.y >= fallA.y || fallB.vy > 0 || fallB.vy > fallA.vy + 10,
          'M014+ StaminaFall must pull hero downward under gravity'
        ).toBe(true);
      }
    }

    // M016+: Clean landing, rapid ground stamina recharge, unlock, crisp ground walk & separate Space jump (0 stamina)
    if (QA_LEVEL >= 16) {
      let landed = false;
      for (let i = 0; i < 24; i++) {
        const p = await getPlayer();
        if (p?.grounded) {
          landed = true;
          break;
        }
        await page.waitForTimeout(150);
      }
      expect(landed, 'M016+ Falling hero must land cleanly on solid ground').toBe(true);

      const gA = (await getPlayer())!;
      await page.waitForTimeout(650);
      const gB = (await getPlayer())!;
      expect(
        gB.stamina > gA.stamina || gB.stamina >= gB.maxStamina - 1,
        'M016+ Standing on ground must recharge thruster stamina rapidly'
      ).toBe(true);
      if (gB.stamina >= Math.max(22, gB.maxStamina * 0.22)) {
        expect(gB.isStaminaLocked, 'M016+ Thrusters must unlock once ground stamina reaches >= 22 / 20%').toBe(false);
      }

      const walkStartX = gB.x;
      await page.keyboard.down('KeyA');
      await page.waitForTimeout(300);
      await page.keyboard.up('KeyA');
      const walkEnd = (await getPlayer())!;
      expect(Math.abs(walkEnd.x - walkStartX), 'M016+ Ground walking with KeyA must move hero crisply').toBeGreaterThan(2);

      const staminaBeforeJump = walkEnd.stamina;
      const jumpStartY = walkEnd.y;
      await page.keyboard.down('Space');
      await page.waitForTimeout(140);
      const jumpMid = (await getPlayer())!;
      await page.keyboard.up('Space');
      expect(
        jumpMid.y < jumpStartY - 1 || jumpMid.vy < 0 || !jumpMid.grounded,
        'M016+ Pressing Space on ground must jump upward'
      ).toBe(true);
      expect(
        jumpMid.stamina,
        'M016+ Separate Space Ground Jump must consume ZERO thruster stamina'
      ).toBeGreaterThanOrEqual(staminaBeforeJump - 0.5);
    }

    fs.mkdirSync('test-results', { recursive: true });
    await page.screenshot({ path: 'test-results/02-gameplay-active.png' });
    expect(errors, 'Errors during movement & physics verification').toEqual([]);
  });

  test('04. Four Difficulty Modes, Low-Spec Fast-Render Mode (F8) & Full Core/Gauntlet Hazards (M022+ / M023+ / M036+)', async ({ page }) => {
    if (QA_LEVEL < 22) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const diffReport = await callQa<{
      modesAvailable: string[];
      activeDifficulty: string;
      switchUpdatesMultipliers: boolean;
      renderPresetsAvailable?: string[];
      activeRenderQuality?: string;
      lowRenderTogglesCleanly?: boolean;
      lowRenderParticleCap?: number;
      lowRenderBypassesLighting?: boolean;
      autoFpsGuardWired?: boolean;
    }>(page, 'verifyDifficultyAndLowRender');

    expect(diffReport, 'M022+ window.__DW_QA__.verifyDifficultyAndLowRender() must be implemented').not.toBeNull();
    expect(diffReport!.modesAvailable.length, 'All 4 Difficulty Modes (Explorer, Balanced, Veteran, Timeless) must exist').toBeGreaterThanOrEqual(4);
    expect(String(diffReport!.activeDifficulty || ''), 'Active difficulty must be one of Explorer/Balanced/Veteran/Timeless').toMatch(/^(explorer|balanced|veteran|timeless)$/i);
    expect(diffReport!.switchUpdatesMultipliers, 'Switching difficulty live must update gameplay multipliers').toBe(true);

    if (QA_LEVEL >= 23) {
      expect((diffReport!.renderPresetsAvailable || []).length, 'M023+ All 3 Render Quality presets (High, Balanced, LowRender) must exist').toBeGreaterThanOrEqual(3);
      expect(String(diffReport!.activeRenderQuality || ''), 'M023+ Active render quality must be High, Balanced, or LowRender').toMatch(/^(high|balanced|low[-_]?render)$/i);
      expect(diffReport!.lowRenderTogglesCleanly, 'M023+ LowRender Fast-Render Mode must toggle cleanly').toBe(true);
      expect(diffReport!.lowRenderParticleCap, 'M023+ LowRender must cap active particles <= 60').toBeLessThanOrEqual(60);
      expect(diffReport!.lowRenderBypassesLighting, 'M023+ LowRender must bypass heavy 2D lighting/bloom pass').toBe(true);
      expect(diffReport!.autoFpsGuardWired, 'M023+ Auto-Adaptive FPS Drop Guard must be wired').toBe(true);

      // Verify F8 hotkey toggles LowRender cleanly without runtime errors
      await page.keyboard.press('F8');
      await page.waitForTimeout(150);
      await page.keyboard.press('F8');
      await page.waitForTimeout(150);
    }

    if (QA_LEVEL >= 36) {
      const hazReport = await callQa<{
        hazardTypesCount: number;
        hasWindWithCalmPockets: boolean;
        hasMusicTimedPolesAndGates: boolean;
        hasFloatingMinefields: boolean;
        hasTimedLaserTraps: boolean;
        hasGravityReversal: boolean;
      }>(page, 'verifyCoreAndGauntletHazards');

      expect(hazReport, 'M036+ window.__DW_QA__.verifyCoreAndGauntletHazards() must be implemented').not.toBeNull();
      expect(hazReport!.hazardTypesCount, 'M036+ Must implement >= 8 canonical Doc 03 hazard types').toBeGreaterThanOrEqual(8);
      expect(hazReport!.hasWindWithCalmPockets, 'Doc 03: Wind tunnels with calm pockets required').toBe(true);
      expect(hazReport!.hasMusicTimedPolesAndGates, 'Doc 03: Music-timed poles & gates required').toBe(true);
      expect(hazReport!.hasFloatingMinefields, 'Doc 03: Floating debris & minefields required').toBe(true);
      expect(hazReport!.hasTimedLaserTraps, 'Doc 03: Timed laser / energy traps required').toBe(true);
      expect(hazReport!.hasGravityReversal, 'Doc 03: Gravity-reversal zones required').toBe(true);
    }

    expect(errors, 'Zero errors during Difficulty, LowRender & Hazard audit').toEqual([]);
  });

  test('05. Hat boomerang, 6 possessable enemy kits, combat scaling & AI Stage 0 canon (M041+ / M050+ / M068+)', async ({ page }) => {
    if (QA_LEVEL < 41) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);
    const canvasInfo = await inspectPrimaryCanvas(page);
    expect(canvasInfo).not.toBeNull();

    const targetX = canvasInfo!.x + canvasInfo!.width * 0.75;
    const targetY = canvasInfo!.y + canvasInfo!.height * 0.4;
    const preHatSnap = await callQa<{ hat?: { state: string; x: number; y: number } }>(page, 'getSnapshot');
    expect(preHatSnap?.hat, 'M041+ QA snapshot must include hat state').toBeDefined();

    await page.mouse.move(targetX, targetY);
    await page.mouse.click(targetX, targetY, { button: 'right' });

    let hatLaunched = false;
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(45);
      const s = await callQa<{ hat?: { state: string; x: number; y: number } }>(page, 'getSnapshot');
      if (s?.hat) {
        expect(Number.isFinite(s.hat.x) && Number.isFinite(s.hat.y), 'Hat position must remain finite in flight').toBe(true);
        if (s.hat.state !== 'Ready' || Math.hypot(s.hat.x - preHatSnap!.hat!.x, s.hat.y - preHatSnap!.hat!.y) > 4) {
          hatLaunched = true;
          break;
        }
      }
    }
    expect(hatLaunched, 'M041+ Right-clicking canvas must genuinely launch hat boomerang').toBe(true);

    let returnedReady = false;
    for (let i = 0; i < 18; i++) {
      const s = await callQa<{ hat?: { state: string } }>(page, 'getSnapshot');
      if (s?.hat?.state === 'Ready') {
        returnedReady = true;
        break;
      }
      await page.waitForTimeout(150);
    }
    expect(returnedReady, 'M041+ Hat boomerang must always return cleanly to Ready state').toBe(true);

    if (QA_LEVEL >= 50) {
      const combatReport = await callQa<{
        possessableArchetypes: string[];
        distinctAbilitiesCount: number;
        possessionReleaseSafe: boolean;
        hatPossessionUnlocksDoors: boolean;
        initialAiAwarenessStage?: number;
        playerScalingOutpacesAi?: boolean;
      }>(page, 'verifyCombatAndPossession');

      expect(combatReport, 'M050+ window.__DW_QA__.verifyCombatAndPossession() must be implemented').not.toBeNull();
      expect(combatReport!.possessableArchetypes.length, 'All 6 possessable round enemy archetypes must exist').toBeGreaterThanOrEqual(6);
      expect(combatReport!.distinctAbilitiesCount, 'All 6 possessed enemies must have distinct playable abilities').toBeGreaterThanOrEqual(6);
      expect(combatReport!.possessionReleaseSafe, 'Releasing possession must never soft-lock player or camera').toBe(true);
      expect(combatReport!.hatPossessionUnlocksDoors, 'M050+ Hat enemy possession must unlock emblem-coded / regime security doors').toBe(true);

      if (QA_LEVEL >= 68) {
        expect(combatReport!.initialAiAwarenessStage, 'CANON GUARDRAIL: Civic AI MUST start at Stage 0 (Unaware)').toBe(0);
        expect(combatReport!.playerScalingOutpacesAi, 'Player Ancient Arts DPS scaling must outpace AI HP scaling').toBe(true);
      }
    }

    expect(errors, 'Errors during hat/combat/possession test').toEqual([]);
  });

  test('06. Seed #295150 determinism, 9 regions / 48 sub-zones, Prefab Safe-Zones, Sandbox, Water & 52 recipes (M081–M106+)', async ({ page }) => {
    if (QA_LEVEL < 81) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    type WorldVerify = {
      checksum: string;
      connectedRegions?: number;
      connectedSubZones?: number;
      allRegionsReachable?: boolean;
      allSubZonesReachable?: boolean;
      safeZonesChecked?: number;
      buriedOrClippedCount?: number;
      aiGuardedStaminaVaultsCount?: number;
      staminaVaultCoreGrantsMaxStamina?: boolean;
      protectedTileMineBlocked?: boolean;
      normalTileMineAndPlaceOk?: boolean;
      waterFlowChangedLevels?: boolean;
      recipeCount?: number;
    };

    const a = await callQa<WorldVerify>(page, 'verifyWorldSeed', [295150]);
    const b = await callQa<WorldVerify>(page, 'verifyWorldSeed', [295150]);
    const alt = await callQa<WorldVerify>(page, 'verifyWorldSeed', [999999]);

    expect(a, 'M081+ window.__DW_QA__.verifyWorldSeed(295150) must return a report').not.toBeNull();
    expect(b).not.toBeNull();
    expect(alt).not.toBeNull();
    expect(a!.checksum, 'Seed #295150 must return checksum').toBeTruthy();
    expect(a!.checksum, 'Seed #295150 must be 100% deterministic').toBe(b!.checksum);
    expect(alt!.checksum, 'Different seeds must produce distinct worlds').not.toBe(a!.checksum);

    if (QA_LEVEL >= 86) {
      expect(a!.connectedRegions, 'All 9 canonical regions must exist').toBeGreaterThanOrEqual(9);
      expect(a!.connectedSubZones, 'All 48 canonical sub-zones must exist across the 9 regions').toBeGreaterThanOrEqual(48);
      expect(a!.allRegionsReachable, 'All 9 regions must be reachable on seed #295150').toBe(true);
      expect(a!.allSubZonesReachable, 'All 48 sub-zones must be reachable on seed #295150').toBe(true);
      expect(alt!.allSubZonesReachable, 'All 48 sub-zones must be reachable on random seeds').toBe(true);
    }
    if (QA_LEVEL >= 93) {
      expect(a!.safeZonesChecked, 'Prefab Safe-Zones must be checked across sub-zones').toBeGreaterThanOrEqual(9);
      expect(a!.buriedOrClippedCount, 'Zero buried NPCs or clipped sanctuary doors on seed #295150').toBe(0);
      expect(alt!.buriedOrClippedCount, 'Zero buried NPCs or clipped sanctuary doors on random seeds').toBe(0);
      expect(a!.aiGuardedStaminaVaultsCount, 'M093+ World must include >= 5 Rare AI-Guarded Stamina Core Vault structures').toBeGreaterThanOrEqual(5);
      expect(a!.staminaVaultCoreGrantsMaxStamina, 'M093+ Clearing an AI-Guarded Stamina Vault must permanently expand maxStamina').toBe(true);
    }
    if (QA_LEVEL >= 96) {
      expect(a!.protectedTileMineBlocked, 'Mining isAncientProtected: true tiles must be strictly blocked').toBe(true);
    }
    if (QA_LEVEL >= 97) {
      expect(a!.normalTileMineAndPlaceOk, 'Mining normal terrain and snap-placing blocks must succeed').toBe(true);
    }
    if (QA_LEVEL >= 99) {
      expect(a!.waterFlowChangedLevels, 'M099+ 2D water simulation must visibly flow/equalize').toBe(true);
    }
    if (QA_LEVEL >= 106) {
      expect(a!.recipeCount, 'M106+ Crafting system must expose all 52 canonical recipes').toBeGreaterThanOrEqual(52);
    }
    expect(errors, 'Zero runtime/console errors during Seed/World/Sandbox verification').toEqual([]);
  });

  test('07. Dialogues, portraits, multi-page lost books & spoiler-free Memory Shards (M124–M128+ / M169+)', async ({ page }) => {
    if (QA_LEVEL < 124) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const loreReport = await callQa<{
      dialogueEngineOpensAndCloses: boolean;
      dialogueHasPortraitAndChoices: boolean;
      emptyOrPlaceholderDialogueCount: number;
      npcCount: number;
      minLinesPerDialogueTree: number;
      minStatesPerMajorNpc?: number;
      booksCount?: number;
      minPagesPerLostBook?: number;
      allBooksMarkedFictional?: boolean;
      memoryShardsCount?: number;
      allShardsSpoilerGuarded?: boolean;
      anyShardSpoilsOrigin?: boolean;
    }>(page, 'verifyDialoguesAndLore');

    expect(loreReport, 'M124+ window.__DW_QA__.verifyDialoguesAndLore() must be implemented').not.toBeNull();
    expect(loreReport!.dialogueEngineOpensAndCloses, 'Dialogue UI must open, advance, and close cleanly').toBe(true);
    expect(loreReport!.dialogueHasPortraitAndChoices, 'Dialogue engine must support 48x48 portraits & choices').toBe(true);
    expect(loreReport!.emptyOrPlaceholderDialogueCount, 'Zero empty or placeholder dialogue entries allowed').toBe(0);
    expect(loreReport!.npcCount, 'At least one NPC dialogue definition must be active').toBeGreaterThanOrEqual(1);
    expect(loreReport!.minLinesPerDialogueTree, 'NPC conversations must be substantive (>= 3 lines)').toBeGreaterThanOrEqual(3);

    if (QA_LEVEL >= 127) {
      expect(loreReport!.booksCount, 'M127+ Lost-Book Reader must contain readable books').toBeGreaterThanOrEqual(1);
      expect(loreReport!.minPagesPerLostBook, 'Lost Books must have >= 3 pages (expanding to 6-8 in Acts I-VII)').toBeGreaterThanOrEqual(3);
      expect(loreReport!.allBooksMarkedFictional, 'CANON RULE: In-world books must be clearly fictional').toBe(true);
    }

    if (QA_LEVEL >= 128) {
      expect(loreReport!.memoryShardsCount, 'M128+ Memory Shard viewer must load shards').toBeGreaterThanOrEqual(1);
      expect(loreReport!.allShardsSpoilerGuarded, 'All Memory Shards must enforce spoilerGuardPassed: true').toBe(true);
      expect(loreReport!.anyShardSpoilsOrigin, 'CANON RULE: Zero Memory Shards may spoil magician creation before Act IX').toBe(false);
    }

    if (QA_LEVEL >= 169) {
      expect(loreReport!.minStatesPerMajorNpc, 'Doc 06 v3.2 (M169+): Every dialogue-registered Major NPC must have >= 4 state-reactive trees (expanding all 8 major NPCs to >= 8 by M805)').toBeGreaterThanOrEqual(4);
    }
    expect(errors, 'Zero runtime/console errors during Dialogue & Lore verification').toEqual([]);
  });

  test('08. Quest DAG feasibility, zero-grind rule, restorations & Act V decoy exclusion (M125+ / M133+ / M525+)', async ({ page }) => {
    if (QA_LEVEL < 125) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const questReport = await callQa<{
      totalQuests: number;
      brokenReferenceCount: number;
      circularDependencyCount: number;
      grindQuestViolations: number;
      allQuestsCompletable: boolean;
      restorationPersists?: boolean;
      falseFragmentExcludedFromSeven?: boolean;
    }>(page, 'verifyQuestsFeasibility');

    expect(questReport, 'M125+ window.__DW_QA__.verifyQuestsFeasibility() must be implemented').not.toBeNull();
    expect(questReport!.totalQuests, 'Quest registry must contain quests').toBeGreaterThanOrEqual(1);
    expect(questReport!.brokenReferenceCount, 'Zero broken NPC, region, or prerequisite references allowed').toBe(0);
    expect(questReport!.circularDependencyCount, 'Zero circular quest prerequisites allowed (DAG proof)').toBe(0);
    expect(questReport!.grindQuestViolations, 'CANON ZERO-GRIND RULE: No quest objective may require >= 15 reps').toBe(0);
    expect(questReport!.allQuestsCompletable, 'Every quest must cleanly transition Available -> Active -> Completed').toBe(true);

    if (QA_LEVEL >= 133) {
      expect(questReport!.restorationPersists, 'M133+ Completed restorations must swap tiles and persist').toBe(true);
    }
    if (QA_LEVEL >= 525) {
      expect(questReport!.falseFragmentExcludedFromSeven, 'CANON GUARDRAIL (M525+): Act V decoy fragment MUST NOT count toward the 7').toBe(true);
    }
    expect(errors, 'Zero runtime/console errors during Quest DAG verification').toEqual([]);
  });

  test('09. Architectural puzzle completability, anti-bypass & permanent exit shortcuts (M132+ / M651+)', async ({ page }) => {
    if (QA_LEVEL < 132) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const puzzleReport = await callQa<{
      totalTested: number;
      allValidSolutionsPass: boolean;
      allInvalidAttemptsRejected: boolean;
      allExitShortcutsOpen: boolean;
    }>(page, 'verifyPuzzles');

    expect(puzzleReport, 'M132+ window.__DW_QA__.verifyPuzzles() must be implemented').not.toBeNull();
    expect(puzzleReport!.totalTested, 'At least 1 architectural puzzle must be verified').toBeGreaterThanOrEqual(1);
    expect(puzzleReport!.allValidSolutionsPass, 'Every architectural puzzle must be completable via real logic').toBe(true);
    expect(puzzleReport!.allInvalidAttemptsRejected, 'Invalid/hack attempts must be rejected').toBe(true);
    expect(puzzleReport!.allExitShortcutsOpen, 'Solving a puzzle must open a permanent exit shortcut').toBe(true);

    if (QA_LEVEL >= 651) {
      expect(puzzleReport!.totalTested, 'By M651+, all 7 canonical architectural puzzle grammars must pass verification').toBeGreaterThanOrEqual(7);
    }
    expect(errors, 'Zero runtime/console errors during Puzzle verification').toEqual([]);
  });

  test('10. All 8 canonical Doc 04 schemas & real dual-slot Save/Load backup recovery (M135+ / M137+)', async ({ page }) => {
    if (QA_LEVEL < 135) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const schemaReport = await callQa<{
      allEightDoc04SchemasPresent: boolean;
      schemaNames: string[];
      rivanEnumCanonical: boolean;
    }>(page, 'verifySchemas');

    expect(schemaReport, 'M135+ window.__DW_QA__.verifySchemas() must be implemented').not.toBeNull();
    expect(schemaReport!.allEightDoc04SchemasPresent, 'All 8 canonical Doc 04 schemas must be implemented').toBe(true);
    expect(schemaReport!.schemaNames.length, 'At least 8 canonical schemas required').toBeGreaterThanOrEqual(8);
    expect(schemaReport!.rivanEnumCanonical, 'Rivan resolution enum must use exact Doc 04 cooperation_without_forgiveness wording').toBe(true);

    if (QA_LEVEL >= 137) {
      const hasIdb = await page.evaluate(() => typeof window.indexedDB !== 'undefined');
      expect(hasIdb, 'Browser IndexedDB must be available').toBe(true);

      const saveReport = await callQa<{
        roundTripLossless: boolean;
        schemaVersionValid: boolean;
        collectedFragmentDoesNotRespawn: boolean;
        corruptPrimaryRecoveredFromBackup: boolean;
        difficultyAndRenderPersisted?: boolean;
      }>(page, 'verifySaveLoadRoundTrip');

      expect(saveReport, 'M137+ window.__DW_QA__.verifySaveLoadRoundTrip() must be implemented').not.toBeNull();
      expect(saveReport!.schemaVersionValid, 'SaveManager must store valid schemaVersion').toBe(true);
      expect(saveReport!.roundTripLossless, 'Save/Load must preserve worldSeed, subZoneId, chunks, quests & flags losslessly').toBe(true);
      expect(saveReport!.collectedFragmentDoesNotRespawn, 'Reloading a save must never respawn collected fragments').toBe(true);
      expect(saveReport!.corruptPrimaryRecoveredFromBackup, 'Corrupted primary save must recover automatically from backup slot').toBe(true);
      if (typeof saveReport!.difficultyAndRenderPersisted === 'boolean') {
        expect(saveReport!.difficultyAndRenderPersisted, 'Difficulty and RenderQuality settings must persist across save/load').toBe(true);
      }
    }
    expect(errors, 'Zero runtime/console errors during Schema & Save/Load verification').toEqual([]);
  });

  test('11. Web Audio compressor/lowpass mixing, 9 biome scales & muted-playable RhythmClock (M154–M158+)', async ({ page }) => {
    if (QA_LEVEL < 154) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const audioReport = await callQa<{
      hasMasterCompressor: boolean;
      hasLowPassFilter: boolean;
      biomeScalesCount: number;
      rhythmClockAdvancesWhileMuted?: boolean;
      visualRhythmAssistAvailable?: boolean;
      sfxCatalogCount?: number;
    }>(page, 'verifyAudioAndRhythm');

    expect(audioReport, 'M154+ window.__DW_QA__.verifyAudioAndRhythm() must be implemented').not.toBeNull();
    expect(audioReport!.hasMasterCompressor, 'Doc 06: WebAudioSynth must route through DynamicsCompressorNode').toBe(true);
    expect(audioReport!.hasLowPassFilter, 'Doc 06: WebAudioSynth must route through LowPass BiquadFilterNode').toBe(true);
    expect(audioReport!.biomeScalesCount, 'All 9 canonical biome musical scales & BPMs must be configured').toBeGreaterThanOrEqual(9);

    if (QA_LEVEL >= 156) {
      expect(audioReport!.rhythmClockAdvancesWhileMuted, 'M156+ RhythmClock must advance smoothly while muted').toBe(true);
      expect(audioReport!.visualRhythmAssistAvailable, 'M156+ Visual Rhythm-Assist rings must make audio puzzles playable muted').toBe(true);
    }
    if (QA_LEVEL >= 158) {
      expect(audioReport!.sfxCatalogCount, 'M158+ Procedural SFX catalog must implement >= 8 core sounds').toBeGreaterThanOrEqual(8);
    }
    expect(errors, 'Zero runtime/console errors during Audio & Rhythm verification').toEqual([]);
  });

  test('12. Act IX single cutscene lock, 5-Ending Calculator & 50–100 Hour Campaign Depth Audit (M781+ / M794+ / M805+)', async ({ page }) => {
    if (QA_LEVEL < 781) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const cutsceneReport = await callQa<{
      totalVisualCutscenes: number;
      triggersOnlyOnActIXExhaustion: boolean;
      pastVisitChangesHistory: boolean;
    }>(page, 'verifyCutsceneAndTimelineCanon');

    expect(cutsceneReport, 'M781+ window.__DW_QA__.verifyCutsceneAndTimelineCanon() must be implemented').not.toBeNull();
    expect(cutsceneReport!.totalVisualCutscenes, 'CANON RULE: Game must have EXACTLY ONE full visual cutscene').toBe(1);
    expect(cutsceneReport!.triggersOnlyOnActIXExhaustion, 'Cutscene must trigger ONLY on Act IX multi-boss exhaustion').toBe(true);
    expect(cutsceneReport!.pastVisitChangesHistory, 'CANON RULE: Act VIII past visit must NEVER change history').toBe(false);

    if (QA_LEVEL >= 794) {
      const endingReport = await callQa<{
        trueEndingOk: boolean;
        neutralEndingOk: boolean;
        badEndingOk: boolean;
        betrayalEndingOk: boolean;
        secretEndingOk: boolean;
        allEndingsSurrenderPowers: boolean;
      }>(page, 'verifyEndings');

      expect(endingReport, 'M794+ window.__DW_QA__.verifyEndings() must be implemented').not.toBeNull();
      expect(endingReport!.trueEndingOk, 'True Ending (The Eternal Balance) threshold check').toBe(true);
      expect(endingReport!.neutralEndingOk, 'Neutral Ending (The Guardian Choice) threshold check').toBe(true);
      expect(endingReport!.badEndingOk, 'Bad Ending (Cycle Repeats) threshold check').toBe(true);
      expect(endingReport!.betrayalEndingOk, 'Betrayal Ending (Fractured Accord) threshold check').toBe(true);
      expect(endingReport!.secretEndingOk, 'Secret Ending (The Quiet Horizon) threshold check').toBe(true);
      expect(endingReport!.allEndingsSurrenderPowers, 'CANON RULE: All 5 endings must surrender all magical powers').toBe(true);
    }

    if (QA_LEVEL >= 805) {
      const depthReport = await callQa<{
        totalSubZones: number;
        lostBooksCount: number;
        minPagesPerBook: number;
        memoryShardsCount: number;
        sideQuestChainsCount: number;
        majorNpcMinStates: number;
        maxReachableStamina: number;
      }>(page, 'verifyCampaignDepthAndRuntime');

      expect(depthReport, 'M805+ window.__DW_QA__.verifyCampaignDepthAndRuntime() must be implemented').not.toBeNull();
      expect(depthReport!.totalSubZones, '50–100 Hr Anti-Compression: All 48 sub-zones must be populated').toBeGreaterThanOrEqual(48);
      expect(depthReport!.lostBooksCount, 'All 7 canonical Lost Books must be populated').toBeGreaterThanOrEqual(7);
      expect(depthReport!.minPagesPerBook, 'Each Lost Book must have >= 6 substantive pages').toBeGreaterThanOrEqual(6);
      expect(depthReport!.memoryShardsCount, 'All 36 spoiler-guarded Memory Shards (6 sets x 6) must be populated').toBeGreaterThanOrEqual(36);
      expect(depthReport!.sideQuestChainsCount, 'All 10 major Doc 04 side-quest chains must be populated').toBeGreaterThanOrEqual(10);
      expect(depthReport!.majorNpcMinStates, 'Major Knowledge Holders must maintain >= 8 state-reactive trees').toBeGreaterThanOrEqual(8);
      expect(depthReport!.maxReachableStamina, 'M805+ Stamina progression (Art #1 + 5 AI-Guarded Stamina Vaults) must reach >= 220 maxStamina').toBeGreaterThanOrEqual(220);
    }
    expect(errors, 'Zero runtime/console errors during Cutscene, Endings & Depth verification').toEqual([]);
  });

  test('13. 20 Official Stumble Gauntlet courses & Custom Map Studio share-code round-trip (M864+ / M892+)', async ({ page }) => {
    if (QA_LEVEL < 864) return;
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const mapReport = await callQa<{
      officialCoursesCount: number;
      allOfficialCoursesValid: boolean;
      shareCodeRoundTripIdentical?: boolean;
      malformedShareCodeRejected?: boolean;
    }>(page, 'verifyGauntletAndMapStudio');

    expect(mapReport, 'M864+ window.__DW_QA__.verifyGauntletAndMapStudio() must be implemented').not.toBeNull();
    expect(mapReport!.officialCoursesCount, 'M864+ Must include all 20 official obstacle courses').toBeGreaterThanOrEqual(20);
    expect(mapReport!.allOfficialCoursesValid, 'Every official course must have valid spawn, checkpoints, and finish').toBe(true);

    if (QA_LEVEL >= 892) {
      expect(mapReport!.shareCodeRoundTripIdentical, 'M892+ Map Studio Base64 JSON share-code must round-trip identically').toBe(true);
      expect(mapReport!.malformedShareCodeRejected, 'M892+ Malformed share codes must fail cleanly with zero exceptions').toBe(true);
    }
    expect(errors, 'Zero runtime/console errors during Gauntlet & Map Studio verification').toEqual([]);
  });

  test('14. Online PvP offline-boot safety, zero-grief hat policy & 4 bot-playable modes (M920+)', async ({ page }) => {
    if (QA_LEVEL < 920) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const pvpReport = await callQa<{
      autoConnectOnBootDisabled: boolean;
      configurableServerUrlSupported: boolean;
      zeroGriefHatPolicyEnforced: boolean;
      offlineBotModesCount: number;
    }>(page, 'verifyPvpOfflineSafety');

    expect(pvpReport, 'M920+ window.__DW_QA__.verifyPvpOfflineSafety() must be implemented').not.toBeNull();
    expect(pvpReport!.autoConnectOnBootDisabled, 'MultiplayerClient must NEVER auto-connect WebSocket on page load').toBe(true);
    expect(pvpReport!.configurableServerUrlSupported, 'MultiplayerClient/PvP Lobby must support VITE_PVP_SERVER_URL & runtime endpoint config').toBe(true);
    if (QA_LEVEL >= 924) {
      expect(pvpReport!.zeroGriefHatPolicyEnforced, 'M924+ PvP hat hits must disarm/knockback without hijacking human controls').toBe(true);
    }
    if (QA_LEVEL >= 935) {
      expect(pvpReport!.offlineBotModesCount, 'M935+ All 4 PvP modes must support offline AI bot fallback').toBeGreaterThanOrEqual(4);
    }
    expect(errors, 'Zero WebSocket or network errors on offline boot').toEqual([]);
  });

  test('15. Silly glitch torture (opposing keys, pause/F8 mash, resizes, NaN/OOB, broken UI) & Strict Static Canon Audit', async ({ page }) => {
    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    if (QA_LEVEL >= 11) {
      const box = await inspectPrimaryCanvas(page);
      if (box) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }

      // Simultaneous conflicting opposing keys (classic normalize(0,0) -> NaN bug!)
      await page.keyboard.down('KeyA');
      await page.keyboard.down('KeyD');
      await page.keyboard.down('KeyW');
      await page.keyboard.down('KeyS');
      await page.keyboard.down('ShiftLeft');
      await page.keyboard.press('KeyT');
      await page.waitForTimeout(300);
      await page.keyboard.up('ShiftLeft');
      await page.keyboard.up('KeyS');
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyA');

      // Rapid double-Escape pause/resume toggle
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(120);
    }

    // Multi-viewport responsive resize torture (mobile -> ultrawide -> desktop)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(220);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.waitForTimeout(220);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(220);

    await expect(page.locator('#root')).not.toBeEmpty();

    const postResizeOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    expect(postResizeOverflow.scrollW, 'Page must not overflow horizontally after responsive resizes').toBeLessThanOrEqual(postResizeOverflow.innerW + 6);

    const bodyText = await page.evaluate(() => document.body.innerText || '');
    expect(bodyText, 'Visible UI must never render "[object Object]"').not.toMatch(/\[object Object\]/);
    expect(bodyText, 'Visible UI must never render raw "undefined"').not.toMatch(/\bundefined\b/);
    expect(bodyText, 'Visible UI must never render raw "NaN"').not.toMatch(/\bNaN\b/);

    if (QA_LEVEL >= 11) {
      const snap = await callQa<{
        player?: { x: number; y: number; vx: number; vy: number; stamina: number; maxStamina: number };
        worldBounds?: { minX: number; maxX: number; minY: number; maxY: number };
      }>(page, 'getSnapshot');

      if (snap?.player) {
        const p = snap.player;
        expect(Number.isFinite(p.x), 'Player x became NaN/Infinity').toBe(true);
        expect(Number.isFinite(p.y), 'Player y became NaN/Infinity').toBe(true);
        expect(Number.isFinite(p.vx), 'Player vx became NaN/Infinity').toBe(true);
        expect(Number.isFinite(p.vy), 'Player vy became NaN/Infinity').toBe(true);
        if (QA_LEVEL >= 14) {
          expect(Number.isFinite(p.stamina), 'Stamina became NaN/Infinity').toBe(true);
          expect(p.stamina, 'Stamina dropped below 0').toBeGreaterThanOrEqual(-0.01);
          expect(p.stamina, 'Stamina overflowed maxStamina').toBeLessThanOrEqual(p.maxStamina + 0.01);
        }
        if (snap.worldBounds) {
          expect(p.x, 'Player clipped left of worldBounds').toBeGreaterThanOrEqual(snap.worldBounds.minX - 64);
          expect(p.x, 'Player clipped right of worldBounds').toBeLessThanOrEqual(snap.worldBounds.maxX + 64);
          expect(p.y, 'Player clipped above ceiling').toBeGreaterThanOrEqual(snap.worldBounds.minY - 64);
          expect(p.y, 'Player fell through floor into void').toBeLessThanOrEqual(snap.worldBounds.maxY + 64);
        }
      }
    }

    expect(errors, 'Runtime errors during glitch torture test').toEqual([]);

    // Always-On Static Anti-Shortcut & Canon Audit across src/ and server/ (node_modules & dist excluded)
    const srcFiles = [
      ...collectSourceFiles('src', /\.(ts|tsx)$/i),
      ...collectSourceFiles('server', /\.(ts|tsx)$/i),
    ];
    const stubViolations: string[] = [];
    const externalAssetViolations: string[] = [];

    for (const file of srcFiles) {
      const text = fs.readFileSync(file, 'utf8');
      if (/\/\/\s*(TODO|FIXME|XXX)\b/i.test(text)) {
        stubViolations.push(`${file}: contains unfinished TODO/FIXME comment`);
      }
      if (/throw\s+new\s+Error\(\s*['"`]not\s+implemented/i.test(text)) {
        stubViolations.push(`${file}: contains "Not implemented" stub`);
      }
      if (/<img[^>]+src\s*=\s*['"`]https?:\/\//i.test(text) || /new\s+Audio\(\s*['"`]https?:\/\//i.test(text)) {
        externalAssetViolations.push(`${file}: uses external HTTP media URL (100% procedural assets required)`);
      }
      const cleanCode = stripCommentsAndLiterals(text);
      if (/\bdebugger\s*;/.test(cleanCode)) {
        stubViolations.push(`${file}: contains stray debugger; statement`);
      }
      if (/\b(?:window|globalThis|self)\.(?:alert|confirm|prompt)\s*\(/.test(cleanCode)) {
        stubViolations.push(`${file}: calls blocking browser alert/confirm/prompt dialog`);
      }
    }

    expect(stubViolations, 'Zero placeholder TODO/stub policy violated').toEqual([]);
    expect(externalAssetViolations, '100% procedural asset policy violated').toEqual([]);

    const dataFiles = collectSourceFiles('src/data', /\.(json|ts|tsx)$/i);
    const canonViolations: string[] = [];

    for (const file of dataFiles) {
      const raw = fs.readFileSync(file, 'utf8');
      const text = stripComments(raw, file);

      if (/seven\s+ai\s+machine\s+lords|7\s+ai\s+machine\s+lords/i.test(text)) {
        canonViolations.push(`${file}: contains superseded "seven AI Machine Lords" canon violation`);
      }
      if (/shard/i.test(path.basename(file))) {
        if (/magicians\s+created\s+(the\s+)?(player|you|drifting\s+warrior)/i.test(text)) {
          canonViolations.push(`${file}: Memory Shard violates spoiler guard by revealing player creation before Act IX cutscene`);
        }
      }
      if (/rig\s*veda\s+\d+\.\d+|atharva\s*veda\s+\d+\.\d+|authentic\s+sanskrit\s+verse/i.test(text)) {
        canonViolations.push(`${file}: potential fabricated real Vedic scripture reference`);
      }
    }

    expect(canonViolations, 'Canon guardrail violations found in src/data/').toEqual([]);
  });

  test('16. Platform hardening: Auto-Pause, Fullscreen, OPFS+IndexedDB, Mobile Lock & Offline PWA (M985–M999)', async ({ page }) => {
    if (QA_LEVEL < 985) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const platformReport = await callQa<{
      autoPauseOnTabSwitchWired?: boolean;
      fullscreenControllerReady?: boolean;
      opfsPrimaryWithIndexedDbFallback?: boolean;
      jsonSaveExportImportReady?: boolean;
      desktopFolderSyncSupportedCheck?: boolean;
      mobileTouchLockApplied?: boolean;
      landscapeGuardReady?: boolean;
      mobileSecondFingerAndArrowAimReady?: boolean;
      iosAudioUnlockWired?: boolean;
      pwaManifestReady?: boolean;
      serviceWorkerReady?: boolean;
    }>(page, 'verifyPlatformFeatures');

    expect(platformReport, 'M985+ window.__DW_QA__.verifyPlatformFeatures() must be implemented').not.toBeNull();
    expect(platformReport!.autoPauseOnTabSwitchWired, 'M985+ Auto-pause on visibilitychange/blur must be wired').toBe(true);

    if (QA_LEVEL >= 987) {
      expect(platformReport!.fullscreenControllerReady, 'M987+ Fullscreen controller with rejection-safe guards must be ready').toBe(true);
    }

    if (QA_LEVEL >= 989) {
      expect(platformReport!.opfsPrimaryWithIndexedDbFallback, 'M989+ OPFS primary storage with IndexedDB fallback must be configured').toBe(true);
    }

    if (QA_LEVEL >= 990) {
      expect(platformReport!.jsonSaveExportImportReady, 'M990+ Validated JSON save export/import must be ready').toBe(true);
      expect(platformReport!.desktopFolderSyncSupportedCheck, 'M990+ Desktop Folder Sync capability guard must be implemented').toBe(true);
    }

    if (QA_LEVEL >= 991) {
      expect(platformReport!.mobileTouchLockApplied, 'M991+ Mobile touch-action: none lock must be applied').toBe(true);
      expect(platformReport!.landscapeGuardReady, 'M991+ Portrait-mobile Rotate-to-Landscape guard must be ready').toBe(true);
      expect(platformReport!.mobileSecondFingerAndArrowAimReady, 'M991+ Mobile multi-touch second-finger aim + directional-arrow fallback must be wired').toBe(true);

      const touchActionOk = await page.evaluate(() => {
        const candidates = [document.querySelector('canvas'), document.getElementById('root'), document.body].filter(Boolean) as Element[];
        return candidates.some((el) => window.getComputedStyle(el).touchAction === 'none');
      });
      expect(touchActionOk, 'M991+ Canvas or root shell CSS must enforce touch-action: none').toBe(true);
    }

    if (QA_LEVEL >= 992) {
      expect(platformReport!.iosAudioUnlockWired, 'M992+ iOS Safari touchend/pointerup Web Audio unlock must be wired').toBe(true);
    }

    if (QA_LEVEL >= 993) {
      expect(platformReport!.pwaManifestReady, 'M993+ PWA manifest must be configured').toBe(true);
      expect(fs.existsSync('public/manifest.webmanifest'), 'M993+ public/manifest.webmanifest must exist').toBe(true);
      const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8')) as {
        display?: string;
        orientation?: string;
        icons?: Array<{ src: string }>;
      };
      expect(manifest.display, 'PWA manifest display must be standalone or fullscreen').toMatch(/standalone|fullscreen/i);
      expect(manifest.orientation || '', 'PWA manifest orientation must prefer landscape').toMatch(/landscape/i);
      expect(Array.isArray(manifest.icons) && manifest.icons.length >= 2, 'PWA manifest must declare 192x192 & 512x512 icons').toBe(true);
      for (const icon of manifest.icons || []) {
        expect(/^https?:\/\//i.test(icon.src), `PWA icon ${icon.src} must be local`).toBe(false);
        const relIcon = path.join('public', icon.src.split(/[?#]/)[0].replace(/^\/+/, ''));
        expect(fs.existsSync(relIcon), `Declared PWA icon must exist locally at ${relIcon}`).toBe(true);
      }

      const indexHtml = fs.readFileSync('index.html', 'utf8');
      expect(indexHtml, 'index.html must link manifest.webmanifest').toMatch(/manifest\.webmanifest/i);
      expect(indexHtml, 'index.html must include Open Graph meta tags').toMatch(/og:title/i);
      expect(indexHtml, 'index.html must not embed external HTTP URLs').not.toMatch(/(src|href)\s*=\s*['"`]https?:\/\//i);
      expect(indexHtml, 'index.html og:image must reference local /og-card.png').not.toMatch(/property\s*=\s*['"`]og:image['"`][^>]*content\s*=\s*['"`]https?:\/\//i);
    }

    if (QA_LEVEL >= 995) {
      expect(platformReport!.serviceWorkerReady, 'M995+ Offline Service Worker registration must be configured').toBe(true);
      expect(fs.existsSync('public/sw.js'), 'M995+ public/sw.js must exist').toBe(true);
      const swText = fs.readFileSync('public/sw.js', 'utf8');
      expect(swText, 'Service Worker must handle fetch events for offline play').toMatch(/addEventListener\s*\(\s*['"`]fetch['"`]/);
      expect(swText, 'Service Worker must guard/bypass WebSocket or non-GET requests').toMatch(/ws:|wss:|method\s*!==\s*['"`]GET['"`]/i);
    }

    expect(errors, 'Zero runtime or console errors during platform hardening & PWA audit').toEqual([]);
  });

  test('17. Ultimate Expansion Pt 1: Accessibility, Haptics, Unstuck, No Custom Assist, QoL Codex, Boss Rush, NG+, Ironman & Speedrun (M1005–M1025)', async ({ page }) => {
    if (QA_LEVEL < 1005) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const exp1 = await callQa<{
      textScaleModesCount: number;
      dyslexiaFontSupported: boolean;
      hapticsRejectionSafe: boolean;
      unstuckWarpReady: boolean;
      customAssistCheatsAbsent: boolean;
      customMapPinsMax?: number;
      clearedRoomHighlightReady?: boolean;
      bestiaryEntriesCount?: number;
      achievementsCount?: number;
      jukeboxTracksCount?: number;
      photoModeReady?: boolean;
      storyCosmeticsCount?: number;
      bossRushBossCount?: number;
      newGamePlusReady?: boolean;
      ironmanModeReady?: boolean;
      speedrunTimerReady?: boolean;
    }>(page, 'verifyUltimateExpansionPart1');

    expect(exp1, 'M1005+ window.__DW_QA__.verifyUltimateExpansionPart1() must be implemented').not.toBeNull();
    expect(exp1!.textScaleModesCount, 'M1005+ Text size scaling must support >= 4 presets').toBeGreaterThanOrEqual(4);
    expect(exp1!.dyslexiaFontSupported, 'M1005+ Dyslexia-friendly sans-serif font swap must be supported').toBe(true);
    expect(exp1!.hapticsRejectionSafe, 'M1005+ Gamepad haptics must safely guard missing vibrationActuator').toBe(true);
    expect(exp1!.unstuckWarpReady, 'M1005+ Pause-menu Unstuck Warp to Sanctuary Pad must be ready').toBe(true);
    expect(exp1!.customAssistCheatsAbsent, 'STRICT USER RULE: Zero Custom Assist Mode cheat sliders allowed').toBe(true);

    if (QA_LEVEL >= 1017) {
      expect(exp1!.customMapPinsMax, 'M1017+ World Atlas must support up to 64 custom pins').toBeGreaterThanOrEqual(64);
      expect(exp1!.clearedRoomHighlightReady, 'M1017+ 100%-cleared sub-zone highlighting must be wired').toBe(true);
      expect(exp1!.bestiaryEntriesCount, 'M1017+ Illustrated Bestiary must catalog >= 16 enemies/bosses/wildlife').toBeGreaterThanOrEqual(16);
      expect(exp1!.achievementsCount, 'M1017+ Achievement tracker must define >= 30 zero-grind badges').toBeGreaterThanOrEqual(30);
      expect(exp1!.jukeboxTracksCount, 'M1017+ Biome Jukebox must play >= 10 procedural tracks').toBeGreaterThanOrEqual(10);
      expect(exp1!.photoModeReady, 'M1017+ Photo Mode (F9 hide HUD + PNG export) must be ready').toBe(true);
      expect(exp1!.storyCosmeticsCount, 'M1017+ Story-Mode Wardrobe must include >= 12 earnable cosmetics').toBeGreaterThanOrEqual(12);

      await page.keyboard.press('F9');
      await page.waitForTimeout(120);
      await page.keyboard.press('F9');
      await page.waitForTimeout(120);
    }

    if (QA_LEVEL >= 1025) {
      expect(exp1!.bossRushBossCount, 'M1025+ Full Boss Rush must chain all 7 Sanctuary Guardians + Act IX Multi-Boss (>= 8 encounters)').toBeGreaterThanOrEqual(8);
      expect(exp1!.newGamePlusReady, 'M1025+ New Game+ scaled replay must be ready').toBe(true);
      expect(exp1!.ironmanModeReady, 'M1025+ Optional Permadeath / Ironman challenge slot must be ready').toBe(true);
      expect(exp1!.speedrunTimerReady, 'M1025+ Built-in Speedrun Timer & Auto-Splits must be ready').toBe(true);
    }

    expect(errors, 'Zero runtime or console errors during Expansion Part 1 audit').toEqual([]);
  });

  test('18. Ultimate Expansion Pt 2: 2P Co-Op, Offline-Safe Cloud Sync & Leaderboards, 4-Language i18n, Fishing/Garden/Pet & Sandboxed Mod API (M1033–M1060)', async ({ page }) => {
    if (QA_LEVEL < 1033) return;

    const errors = attachErrorCollector(page);

    await enterGameplay(page);

    const exp2 = await callQa<{
      localCoopSplitScreenReady: boolean;
      coopOnlineAutoConnectDisabled: boolean;
      cloudSyncAutoConnectDisabled?: boolean;
      leaderboardOfflineFallbackReady?: boolean;
      supportedLocales?: string[];
      i18nMissingKeyCount?: number;
      fishingSpeciesCount?: number;
      gardenSeedTypesCount?: number;
      companionPetTypesCount?: number;
      modApiSandboxedNoEval?: boolean;
      modApiRejectsMalformedAndPureBlack?: boolean;
    }>(page, 'verifyUltimateExpansionPart2');

    expect(exp2, 'M1033+ window.__DW_QA__.verifyUltimateExpansionPart2() must be implemented').not.toBeNull();
    expect(exp2!.localCoopSplitScreenReady, 'M1033+ Local 2P Co-Op split-screen/shared-screen engine must be ready').toBe(true);
    expect(exp2!.coopOnlineAutoConnectDisabled, 'M1033+ Online Co-Op client must NEVER auto-connect on boot').toBe(true);

    if (QA_LEVEL >= 1040) {
      expect(exp2!.cloudSyncAutoConnectDisabled, 'M1040+ Cloud Sync client must NEVER auto-connect on boot').toBe(true);
      expect(exp2!.leaderboardOfflineFallbackReady, 'M1040+ Leaderboards must cleanly fall back to local IndexedDB offline').toBe(true);
    }

    if (QA_LEVEL >= 1046) {
      const locs = exp2!.supportedLocales || [];
      expect(locs.length, 'M1046+ i18n must support all 4 languages (en, hi, de, es)').toBeGreaterThanOrEqual(4);
      for (const code of ['en', 'hi', 'de', 'es']) {
        expect(locs.includes(code), `M1046+ Locale '${code}' must be registered`).toBe(true);
      }
      expect(exp2!.i18nMissingKeyCount, 'M1046+ Zero missing or raw untranslated i18n keys allowed').toBe(0);
    }

    if (QA_LEVEL >= 1057) {
      expect(exp2!.fishingSpeciesCount, 'M1057+ Fishing mini-game must include >= 12 aquatic species').toBeGreaterThanOrEqual(12);
      expect(exp2!.gardenSeedTypesCount, 'M1057+ Community Garden must support >= 8 regional seed types').toBeGreaterThanOrEqual(8);
      expect(exp2!.companionPetTypesCount, 'M1057+ Peaceful Wildlife Companion Pet must offer >= 3 rescued species').toBeGreaterThanOrEqual(3);
      expect(exp2!.modApiSandboxedNoEval, 'M1057+ Mod API must be strictly declarative JSON (zero eval/new Function)').toBe(true);
      expect(exp2!.modApiRejectsMalformedAndPureBlack, 'M1057+ Mod API must reject malformed payloads and pure #000000 hacks').toBe(true);

      const modFiles = collectSourceFiles('src', /\.(ts|tsx)$/i).filter((f) => /mod/i.test(path.basename(f)));
      for (const mf of modFiles) {
        const mtxt = stripCommentsAndLiterals(fs.readFileSync(mf, 'utf8'));
        expect(mtxt, `${mf} must NEVER invoke eval() or new Function()`).not.toMatch(/\beval\s*\(|new\s+Function\s*\(/);
      }
    }

    expect(errors, 'Zero runtime or console errors during Expansion Part 2 audit').toEqual([]);
  });
});
