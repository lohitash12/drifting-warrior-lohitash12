import type { RenderQualityId } from '../../state';
import type { ThrustAimVector } from '../core/InputManager';
import { resolveSafeThrustAim, type Vec2 } from '../core/Vector2';

export const AIM_INDICATOR_PALETTE = {
  ARC_TEAL: '#90E0EF',
  ARC_DIM: '#5CA4A9',
  ARC_GOLD: '#F2CC8F',
  CORE_BRIGHT: '#FFF3B0',
  LOW_STAMINA: '#E07A5F',
  LOCKED_MUTED: '#7C7267',
  OUTLINE: '#1A1E33',
} as const;

export interface AimArcSample {
  x: number;
  y: number;
  size: number;
}

export interface ThrustAimIndicatorOptions {
  heroX: number;
  heroY: number;
  aim: ThrustAimVector;
  isStaminaLocked?: boolean;
  lowStaminaWarning?: boolean;
  isPulseActive?: boolean;
  quality?: RenderQualityId;
  tickCount?: number;
}

export function computeThrustAimArcSamples(
  heroX: number,
  heroY: number,
  aim: Vec2,
  count = 5,
  reachPx = 34
): AimArcSample[] {
  const safeX = Number.isFinite(heroX) ? heroX : 0;
  const safeY = Number.isFinite(heroY) ? heroY : 0;
  const safeCount = Math.max(1, Math.min(8, Math.floor(count)));
  const startDist = 13;
  const span = Math.max(4, reachPx - startDist);
  const samples: AimArcSample[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const t = safeCount === 1 ? 1 : i / (safeCount - 1);
    const dist = startDist + span * t;
    const droop = t * t * 3.2 * (1 - Math.abs(aim.y) * 0.35);
    samples.push({
      x: Math.round(safeX + aim.x * dist),
      y: Math.round(safeY + aim.y * dist + droop),
      size: i === safeCount - 1 ? 2 : 1,
    });
  }
  return samples;
}

export class ThrustAimIndicator {
  public render(
    ctx: CanvasRenderingContext2D,
    options: ThrustAimIndicatorOptions
  ): void {
    const quality = options.quality ?? 'High';
    const isLow = quality === 'LowRender';
    const safeAim = resolveSafeThrustAim(options.aim);
    const sampleCount = isLow ? 3 : 5;
    const samples = computeThrustAimArcSamples(
      options.heroX,
      options.heroY,
      safeAim,
      sampleCount,
      34
    );

    const pulsePhase = Math.floor((options.tickCount ?? 0) / 10) % 2;
    const primaryColor = this.pickPrimaryColor(options, pulsePhase);
    const secondaryColor = options.isStaminaLocked
      ? AIM_INDICATOR_PALETTE.LOCKED_MUTED
      : options.lowStaminaWarning
        ? AIM_INDICATOR_PALETTE.ARC_GOLD
        : AIM_INDICATOR_PALETTE.ARC_DIM;

    for (let i = 0; i < samples.length; i += 1) {
      const pt = samples[i];
      const isTip = i === samples.length - 1;
      if (!isLow && isTip) {
        ctx.fillStyle = AIM_INDICATOR_PALETTE.OUTLINE;
        ctx.fillRect(pt.x - 1, pt.y - 1, pt.size + 2, pt.size + 2);
      }
      ctx.fillStyle = isTip ? primaryColor : secondaryColor;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }

    if (
      (safeAim.source === 'mouse_cursor' || safeAim.source === 'second_finger') &&
      safeAim.targetWorldX !== undefined &&
      safeAim.targetWorldY !== undefined &&
      Number.isFinite(safeAim.targetWorldX) &&
      Number.isFinite(safeAim.targetWorldY)
    ) {
      this.drawCursorReticle(
        ctx,
        Math.round(safeAim.targetWorldX),
        Math.round(safeAim.targetWorldY),
        primaryColor,
        isLow
      );
    }
  }

  private pickPrimaryColor(
    options: ThrustAimIndicatorOptions,
    pulsePhase: number
  ): string {
    if (options.isStaminaLocked) {
      return AIM_INDICATOR_PALETTE.LOCKED_MUTED;
    }
    if (options.lowStaminaWarning) {
      return pulsePhase === 0
        ? AIM_INDICATOR_PALETTE.LOW_STAMINA
        : AIM_INDICATOR_PALETTE.ARC_GOLD;
    }
    if (options.isPulseActive) {
      return AIM_INDICATOR_PALETTE.CORE_BRIGHT;
    }
    return AIM_INDICATOR_PALETTE.ARC_TEAL;
  }

  private drawCursorReticle(
    ctx: CanvasRenderingContext2D,
    rx: number,
    ry: number,
    color: string,
    isLow: boolean
  ): void {
    if (!isLow) {
      ctx.fillStyle = AIM_INDICATOR_PALETTE.OUTLINE;
      ctx.fillRect(rx - 4, ry - 4, 3, 1);
      ctx.fillRect(rx + 2, ry - 4, 3, 1);
      ctx.fillRect(rx - 4, ry + 4, 3, 1);
      ctx.fillRect(rx + 2, ry + 4, 3, 1);
    }
    ctx.fillStyle = color;
    ctx.fillRect(rx - 3, ry - 3, 2, 1);
    ctx.fillRect(rx - 3, ry - 2, 1, 1);
    ctx.fillRect(rx + 2, ry - 3, 2, 1);
    ctx.fillRect(rx + 3, ry - 2, 1, 1);
    ctx.fillRect(rx - 3, ry + 3, 2, 1);
    ctx.fillRect(rx - 3, ry + 2, 1, 1);
    ctx.fillRect(rx + 2, ry + 3, 2, 1);
    ctx.fillRect(rx + 3, ry + 2, 1, 1);
  }
}
