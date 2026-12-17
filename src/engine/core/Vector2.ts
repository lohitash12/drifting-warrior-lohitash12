import type { ThrustAimVector } from './InputManager';

export interface Vec2 {
  x: number;
  y: number;
}

export interface DirectionalInputFlags {
  left?: boolean;
  right?: boolean;
  up?: boolean;
  down?: boolean;
}

export const DEFAULT_VECTOR_EPSILON = 1e-6;
export const DEFAULT_THRUST_FALLBACK_X = 0.45;
export const DEFAULT_THRUST_FALLBACK_Y = -0.89;

function cleanZero(value: number): number {
  return value === 0 ? 0 : value;
}

export function isFiniteVec2(
  vec: Partial<Vec2> | null | undefined
): vec is Vec2 {
  return (
    vec !== null &&
    vec !== undefined &&
    typeof vec.x === 'number' &&
    typeof vec.y === 'number' &&
    Number.isFinite(vec.x) &&
    Number.isFinite(vec.y)
  );
}

export function vec2Length(x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return 0;
  }
  const len = Math.hypot(x, y);
  return Number.isFinite(len) ? len : 0;
}

export function vec2Dot(ax: number, ay: number, bx: number, by: number): number {
  if (
    !Number.isFinite(ax) ||
    !Number.isFinite(ay) ||
    !Number.isFinite(bx) ||
    !Number.isFinite(by)
  ) {
    return 0;
  }
  const dot = ax * bx + ay * by;
  return Number.isFinite(dot) ? dot : 0;
}

export function computeOpposingAxis(
  negativePressed: boolean,
  positivePressed: boolean
): -1 | 0 | 1 {
  if (negativePressed === positivePressed) {
    return 0;
  }
  return positivePressed ? 1 : -1;
}

export function safeNormalizeVec2(
  dx: number,
  dy: number,
  fallbackX = 0,
  fallbackY = -1,
  epsilon: number = DEFAULT_VECTOR_EPSILON
): Vec2 {
  const safeEpsilon =
    Number.isFinite(epsilon) && epsilon > 0 ? epsilon : DEFAULT_VECTOR_EPSILON;

  if (Number.isFinite(dx) && Number.isFinite(dy)) {
    const len = Math.hypot(dx, dy);
    if (Number.isFinite(len) && len > safeEpsilon) {
      const nx = dx / len;
      const ny = dy / len;
      if (Number.isFinite(nx) && Number.isFinite(ny)) {
        return {
          x: cleanZero(nx),
          y: cleanZero(ny),
        };
      }
    }
  }

  if (Number.isFinite(fallbackX) && Number.isFinite(fallbackY)) {
    const fallbackLen = Math.hypot(fallbackX, fallbackY);
    if (Number.isFinite(fallbackLen) && fallbackLen > safeEpsilon) {
      const fx = fallbackX / fallbackLen;
      const fy = fallbackY / fallbackLen;
      if (Number.isFinite(fx) && Number.isFinite(fy)) {
        return {
          x: cleanZero(fx),
          y: cleanZero(fy),
        };
      }
    }
  }

  return { x: 0, y: -1 };
}

export function clampVec2Magnitude(
  x: number,
  y: number,
  maxLength: number
): Vec2 {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(maxLength) ||
    maxLength <= 0
  ) {
    return { x: 0, y: 0 };
  }
  const len = Math.hypot(x, y);
  if (!Number.isFinite(len) || len <= DEFAULT_VECTOR_EPSILON) {
    return { x: 0, y: 0 };
  }
  if (len <= maxLength) {
    return { x: cleanZero(x), y: cleanZero(y) };
  }
  const scale = maxLength / len;
  return {
    x: cleanZero(x * scale),
    y: cleanZero(y * scale),
  };
}

export function normalizeDirectionalInputs(
  flags: DirectionalInputFlags,
  facing: 1 | -1 = 1,
  fallbackXMag: number = DEFAULT_THRUST_FALLBACK_X,
  fallbackY: number = DEFAULT_THRUST_FALLBACK_Y
): Vec2 {
  const axisX = computeOpposingAxis(Boolean(flags.left), Boolean(flags.right));
  const axisY = computeOpposingAxis(Boolean(flags.up), Boolean(flags.down));
  const safeFacing: 1 | -1 = facing === -1 ? -1 : 1;
  return safeNormalizeVec2(
    axisX,
    axisY,
    safeFacing * fallbackXMag,
    fallbackY
  );
}

export function resolveSafeThrustAim(
  aim: ThrustAimVector,
  facing: 1 | -1 = 1
): ThrustAimVector {
  const safeFacing: 1 | -1 = facing === -1 ? -1 : 1;
  const normalized = safeNormalizeVec2(
    aim.x,
    aim.y,
    safeFacing * DEFAULT_THRUST_FALLBACK_X,
    DEFAULT_THRUST_FALLBACK_Y
  );
  const result: ThrustAimVector = {
    x: normalized.x,
    y: normalized.y,
    source: aim.source,
  };
  if (aim.targetWorldX !== undefined && Number.isFinite(aim.targetWorldX)) {
    result.targetWorldX = aim.targetWorldX;
  }
  if (aim.targetWorldY !== undefined && Number.isFinite(aim.targetWorldY)) {
    result.targetWorldY = aim.targetWorldY;
  }
  return result;
}
