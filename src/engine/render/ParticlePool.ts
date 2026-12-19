import type { RenderQualityId } from '../../state';
import { ENGINE_CONSTANTS } from '../constants';
import { safeNormalizeVec2, type Vec2 } from '../core/Vector2';

export type ParticleKind =
  | 'thrust_flame'
  | 'thrust_core'
  | 'air_brake'
  | 'landing_dust'
  | 'stamina_smoke';

export interface ParticleSpawnOptions {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  lifeSec?: number;
  sizePx?: number;
  color?: string;
  endColor?: string;
  gravity?: number;
  drag?: number;
  kind?: ParticleKind;
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageSec: number;
  lifeSec: number;
  sizePx: number;
  color: string;
  endColor: string;
  gravity: number;
  drag: number;
  kind: ParticleKind;
}

export const PARTICLE_PALETTE = {
  CORE_WHITE_GOLD: '#FFF3B0',
  CORE_TEAL: '#90E0EF',
  FLAME_GOLD: '#F2CC8F',
  FLAME_EMBER: '#E07A5F',
  TEAL_TRAIL: '#5CA4A9',
  DUST_LIGHT: '#D8C7A8',
  SMOKE_MID: '#7C7267',
  SMOKE_SHADOW: '#4A433D',
  OUTLINE: '#1A1E33',
} as const;

export function getMaxParticlesForQuality(quality: RenderQualityId): number {
  switch (quality) {
    case 'LowRender':
      return ENGINE_CONSTANTS.MAX_PARTICLES_LOW_RENDER;
    case 'Balanced':
      return ENGINE_CONSTANTS.MAX_PARTICLES_BALANCED;
    case 'High':
      return ENGINE_CONSTANTS.MAX_PARTICLES_HIGH;
  }
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function createInactiveSlot(): ParticleSlot {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ageSec: 0,
    lifeSec: 0.2,
    sizePx: 2,
    color: PARTICLE_PALETTE.FLAME_GOLD,
    endColor: PARTICLE_PALETTE.FLAME_EMBER,
    gravity: 0,
    drag: 2,
    kind: 'thrust_flame',
  };
}

export class ParticlePool {
  private readonly slots: ParticleSlot[];
  private quality: RenderQualityId;
  private activeCount = 0;
  private spawnCursor = 0;
  private rngState = 295150;

  public constructor(initialQuality: RenderQualityId = 'High') {
    this.quality = initialQuality;
    this.slots = new Array<ParticleSlot>(ENGINE_CONSTANTS.MAX_PARTICLES_HIGH);
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i] = createInactiveSlot();
    }
  }

  public setRenderQuality(quality: RenderQualityId): void {
    this.quality = quality;
    const cap = this.getCapacity();
    if (this.spawnCursor >= cap) {
      this.spawnCursor = 0;
    }
    let count = 0;
    for (let i = 0; i < this.slots.length; i += 1) {
      if (i >= cap) {
        this.slots[i].active = false;
      } else if (this.slots[i].active) {
        count += 1;
      }
    }
    this.activeCount = count;
  }

  public getRenderQuality(): RenderQualityId {
    return this.quality;
  }

  public getCapacity(): number {
    return getMaxParticlesForQuality(this.quality);
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public clear(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      this.slots[i].active = false;
    }
    this.activeCount = 0;
    this.spawnCursor = 0;
  }

  public spawn(options: ParticleSpawnOptions): boolean {
    if (!Number.isFinite(options.x) || !Number.isFinite(options.y)) {
      return false;
    }
    const cap = this.getCapacity();
    if (cap <= 0) {
      return false;
    }
    let targetIndex = -1;
    for (let offset = 0; offset < cap; offset += 1) {
      const idx = (this.spawnCursor + offset) % cap;
      if (!this.slots[idx].active) {
        targetIndex = idx;
        break;
      }
    }
    if (targetIndex < 0) {
      targetIndex = this.spawnCursor % cap;
    }
    const slot = this.slots[targetIndex];
    const wasActive = slot.active;
    slot.active = true;
    slot.x = options.x;
    slot.y = options.y;
    slot.vx = finiteOr(options.vx, 0);
    slot.vy = finiteOr(options.vy, 0);
    slot.ageSec = 0;
    slot.lifeSec = Math.max(0.03, finiteOr(options.lifeSec, 0.24));
    slot.sizePx = Math.max(1, Math.min(4, Math.round(finiteOr(options.sizePx, 2))));
    slot.color = options.color ?? PARTICLE_PALETTE.FLAME_GOLD;
    slot.endColor = options.endColor ?? PARTICLE_PALETTE.FLAME_EMBER;
    slot.gravity = finiteOr(options.gravity, 0);
    slot.drag = Math.max(0, finiteOr(options.drag, 2.5));
    slot.kind = options.kind ?? 'thrust_flame';
    if (!wasActive) {
      this.activeCount += 1;
    }
    this.spawnCursor = (targetIndex + 1) % cap;
    return true;
  }

  public spawnDualNozzleBurst(
    heroX: number,
    heroY: number,
    aim: Vec2,
    facing: 1 | -1,
    isCorePulse: boolean
  ): void {
    const dir = safeNormalizeVec2(aim.x, aim.y, facing * 0.45, -0.89);
    const exX = -dir.x;
    const exY = -dir.y;
    const perpX = -dir.y;
    const perpY = dir.x;
    const nozzleY = heroY + 4;
    const isLow = this.quality === 'LowRender';

    if (isCorePulse) {
      const coreCount = isLow ? 2 : 4;
      for (let i = 0; i < coreCount; i += 1) {
        const angleJitter = (this.nextSigned() * 0.65);
        this.spawn({
          x: heroX + perpX * (i % 2 === 0 ? -4 : 4),
          y: nozzleY + perpY * 2,
          vx: exX * 45 + angleJitter * 38,
          vy: exY * 45 + this.nextSigned() * 28,
          lifeSec: 0.16 + this.nextUnit() * 0.08,
          sizePx: i % 2 === 0 ? 3 : 2,
          color: i % 2 === 0 ? PARTICLE_PALETTE.CORE_TEAL : PARTICLE_PALETTE.CORE_WHITE_GOLD,
          endColor: PARTICLE_PALETTE.FLAME_GOLD,
          gravity: 25,
          drag: 5.5,
          kind: 'thrust_core',
        });
      }
    }

    const flamesPerNozzle = isCorePulse ? (isLow ? 2 : 4) : 1;
    for (let side = -1; side <= 1; side += 2) {
      const nx = heroX + side * 9 + perpX * side * 1.5;
      const ny = nozzleY + perpY * side * 1.5;
      for (let i = 0; i < flamesPerNozzle; i += 1) {
        const speed = (isCorePulse ? 95 : 65) + this.nextUnit() * 45;
        const spread = this.nextSigned() * (isCorePulse ? 0.34 : 0.2);
        const vx = (exX + perpX * spread) * speed;
        const vy = (exY + perpY * spread) * speed;
        this.spawn({
          x: nx + this.nextSigned() * 1.5,
          y: ny + this.nextSigned() * 1.5,
          vx,
          vy,
          lifeSec: (isCorePulse ? 0.2 : 0.13) + this.nextUnit() * 0.08,
          sizePx: isCorePulse && i === 0 ? 3 : 2,
          color: isCorePulse ? PARTICLE_PALETTE.FLAME_GOLD : PARTICLE_PALETTE.CORE_TEAL,
          endColor: isCorePulse ? PARTICLE_PALETTE.FLAME_EMBER : PARTICLE_PALETTE.TEAL_TRAIL,
          gravity: 40,
          drag: 4.2,
          kind: 'thrust_flame',
        });
      }
    }
  }

  public spawnAirBrakePuff(heroX: number, heroY: number, vx: number): void {
    const oppose = vx === 0 ? 0 : -Math.sign(vx);
    const count = this.quality === 'LowRender' ? 1 : 2;
    for (let i = 0; i < count; i += 1) {
      this.spawn({
        x: heroX + this.nextSigned() * 6,
        y: heroY + 2 + this.nextSigned() * 4,
        vx: oppose * (35 + this.nextUnit() * 25) + this.nextSigned() * 16,
        vy: -12 + this.nextSigned() * 18,
        lifeSec: 0.16 + this.nextUnit() * 0.06,
        sizePx: 2,
        color: PARTICLE_PALETTE.CORE_TEAL,
        endColor: PARTICLE_PALETTE.DUST_LIGHT,
        gravity: -10,
        drag: 5,
        kind: 'air_brake',
      });
    }
  }

  public spawnLandingDust(heroX: number, floorY: number, impactVx: number): void {
    const count = this.quality === 'LowRender' ? 2 : 4;
    for (let i = 0; i < count; i += 1) {
      const dir = i % 2 === 0 ? -1 : 1;
      this.spawn({
        x: heroX + dir * (4 + this.nextUnit() * 3),
        y: floorY - 1,
        vx: dir * (22 + this.nextUnit() * 24) + impactVx * 0.15,
        vy: -14 - this.nextUnit() * 16,
        lifeSec: 0.2 + this.nextUnit() * 0.08,
        sizePx: 2,
        color: PARTICLE_PALETTE.DUST_LIGHT,
        endColor: PARTICLE_PALETTE.SMOKE_MID,
        gravity: 90,
        drag: 4.5,
        kind: 'landing_dust',
      });
    }
  }

  public spawnStaminaSmoke(heroX: number, heroY: number): void {
    this.spawn({
      x: heroX + this.nextSigned() * 6,
      y: heroY + 5,
      vx: this.nextSigned() * 18,
      vy: -24 - this.nextUnit() * 18,
      lifeSec: 0.28 + this.nextUnit() * 0.1,
      sizePx: 2,
      color: PARTICLE_PALETTE.SMOKE_MID,
      endColor: PARTICLE_PALETTE.SMOKE_SHADOW,
      gravity: -25,
      drag: 2,
      kind: 'stamina_smoke',
    });
  }

  public update(dt: number): void {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    if (safeDt <= 0) {
      return;
    }
    const cap = this.getCapacity();
    let remainingActive = 0;
    for (let i = 0; i < cap; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      slot.ageSec += safeDt;
      if (slot.ageSec >= slot.lifeSec) {
        slot.active = false;
        continue;
      }
      const dragScale = Math.max(0, 1 - slot.drag * safeDt);
      slot.vx *= dragScale;
      slot.vy = slot.vy * dragScale + slot.gravity * safeDt;
      slot.x += slot.vx * safeDt;
      slot.y += slot.vy * safeDt;
      remainingActive += 1;
    }
    this.activeCount = remainingActive;
  }

  public render(ctx: CanvasRenderingContext2D, quality: RenderQualityId = this.quality): void {
    const cap = Math.min(this.getCapacity(), getMaxParticlesForQuality(quality));
    const isLow = quality === 'LowRender';
    for (let i = 0; i < cap; i += 1) {
      const slot = this.slots[i];
      if (!slot.active) {
        continue;
      }
      const progress = slot.ageSec / slot.lifeSec;
      const px = Math.round(slot.x);
      const py = Math.round(slot.y);
      const size = progress > 0.65 && slot.sizePx > 1 ? slot.sizePx - 1 : slot.sizePx;
      const half = Math.floor(size * 0.5);
      ctx.fillStyle = progress > 0.48 ? slot.endColor : slot.color;
      ctx.fillRect(px - half, py - half, size, size);
      if (!isLow && slot.kind === 'thrust_core' && progress < 0.55 && size >= 2) {
        ctx.fillStyle = PARTICLE_PALETTE.CORE_WHITE_GOLD;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  public getActiveParticles(): ParticleSlot[] {
    const result: ParticleSlot[] = [];
    const cap = this.getCapacity();
    for (let i = 0; i < cap; i += 1) {
      if (this.slots[i].active) {
        result.push({ ...this.slots[i] });
      }
    }
    return result;
  }

  private nextUnit(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private nextSigned(): number {
    return this.nextUnit() * 2 - 1;
  }
}
