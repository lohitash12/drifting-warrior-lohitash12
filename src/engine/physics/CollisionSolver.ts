import { ENGINE_CONSTANTS } from '../constants';

export interface PhysicsBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  grounded: boolean;
}

export interface ColliderRect {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isSolid?: boolean;
  isOneWay?: boolean;
}

export interface AabbBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface CollisionWorldLimits {
  minX?: number;
  maxX?: number;
  minY?: number;
  maxY?: number;
  clampBottom?: boolean;
}

export interface CollisionSolveOptions {
  ignoreOneWay?: boolean;
  cornerNudgePx?: number;
  groundProbePx?: number;
  maxSubStepPx?: number;
  maxSubSteps?: number;
  worldBounds?: CollisionWorldLimits;
}

export interface CollisionContact {
  colliderId: string | null;
  axis: 'x' | 'y';
  side: 'left' | 'right' | 'top' | 'bottom';
  collider: ColliderRect;
}

export interface CollisionResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  hitFloor: boolean;
  hitCeiling: boolean;
  hitWallLeft: boolean;
  hitWallRight: boolean;
  floorCollider: ColliderRect | null;
  ceilingCollider: ColliderRect | null;
  wallCollider: ColliderRect | null;
  contacts: CollisionContact[];
  subStepsUsed: number;
}

export const COLLISION_CONSTANTS = {
  OVERLAP_SKIN_PX: 0.001,
  GROUND_PROBE_PX: 0.25,
  ONE_WAY_SNAP_TOLERANCE_PX: 0.5,
  DEFAULT_MAX_SUB_STEP_PX: 6,
  DEFAULT_MAX_SUB_STEPS: 32,
  DEFAULT_FALL_GRAVITY: 440,
  DEFAULT_MAX_FALL_SPEED: 280,
} as const;

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

function isActiveSolidCollider(collider: ColliderRect): boolean {
  if (collider.isSolid === false) {
    return false;
  }
  return (
    Number.isFinite(collider.x) &&
    Number.isFinite(collider.y) &&
    Number.isFinite(collider.width) &&
    Number.isFinite(collider.height) &&
    collider.width > 0 &&
    collider.height > 0
  );
}

export function getBodyBounds(
  body: Pick<PhysicsBody, 'x' | 'y' | 'width' | 'height'>
): AabbBounds {
  const halfW = body.width * 0.5;
  const halfH = body.height * 0.5;
  return {
    left: body.x - halfW,
    right: body.x + halfW,
    top: body.y - halfH,
    bottom: body.y + halfH,
  };
}

export function getColliderBounds(collider: ColliderRect): AabbBounds {
  return {
    left: collider.x,
    right: collider.x + collider.width,
    top: collider.y,
    bottom: collider.y + collider.height,
  };
}

export function aabbIntersects(a: AabbBounds, b: AabbBounds): boolean {
  return (
    a.left < b.right &&
    a.right > b.left &&
    a.top < b.bottom &&
    a.bottom > b.top
  );
}

function snapAboveFloor(colTop: number, halfH: number): number {
  let nextY = colTop - halfH;
  if (nextY + halfH > colTop) {
    nextY -= Number.EPSILON * Math.max(1, Math.abs(colTop));
  }
  return nextY;
}

function snapBelowCeiling(colBottom: number, halfH: number): number {
  let nextY = colBottom + halfH;
  if (nextY - halfH < colBottom) {
    nextY += Number.EPSILON * Math.max(1, Math.abs(colBottom));
  }
  return nextY;
}

function snapLeftOfWall(colLeft: number, halfW: number): number {
  let nextX = colLeft - halfW;
  if (nextX + halfW > colLeft) {
    nextX -= Number.EPSILON * Math.max(1, Math.abs(colLeft));
  }
  return nextX;
}

function snapRightOfWall(colRight: number, halfW: number): number {
  let nextX = colRight + halfW;
  if (nextX - halfW < colRight) {
    nextX += Number.EPSILON * Math.max(1, Math.abs(colRight));
  }
  return nextX;
}

export function probeGroundSupport(
  body: Pick<PhysicsBody, 'x' | 'y' | 'width' | 'height'>,
  colliders: readonly ColliderRect[],
  options: { ignoreOneWay?: boolean; probeDistancePx?: number } = {}
): ColliderRect | null {
  if (
    !Number.isFinite(body.x) ||
    !Number.isFinite(body.y) ||
    !Number.isFinite(body.width) ||
    !Number.isFinite(body.height) ||
    body.width <= 0 ||
    body.height <= 0
  ) {
    return null;
  }
  const skin = COLLISION_CONSTANTS.OVERLAP_SKIN_PX;
  const probePx = Math.max(
    0.05,
    finiteOr(options.probeDistancePx, COLLISION_CONSTANTS.GROUND_PROBE_PX)
  );
  const ignoreOneWay = options.ignoreOneWay ?? false;
  const halfW = body.width * 0.5;
  const halfH = body.height * 0.5;
  const bodyLeft = body.x - halfW;
  const bodyRight = body.x + halfW;
  const bodyBottom = body.y + halfH;

  let bestFloor: ColliderRect | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < colliders.length; i += 1) {
    const col = colliders[i];
    if (!isActiveSolidCollider(col)) {
      continue;
    }
    if (col.isOneWay && ignoreOneWay) {
      continue;
    }
    const colLeft = col.x;
    const colRight = col.x + col.width;
    if (bodyLeft >= colRight - skin || bodyRight <= colLeft + skin) {
      continue;
    }
    const colTop = col.y;
    const delta = colTop - bodyBottom;
    if (delta >= -0.05 && delta <= probePx) {
      const absDist = Math.abs(delta);
      if (absDist < bestDistance) {
        bestDistance = absDist;
        bestFloor = col;
      }
    }
  }

  return bestFloor;
}

export class CollisionSolver {
  public resolveMovement(
    body: PhysicsBody,
    dt: number,
    colliders: readonly ColliderRect[],
    options: CollisionSolveOptions = {}
  ): CollisionResult {
    body.x = finiteOr(body.x, 0);
    body.y = finiteOr(body.y, 0);
    body.vx = finiteOr(body.vx, 0);
    body.vy = finiteOr(body.vy, 0);
    const safeWidth =
      Number.isFinite(body.width) && body.width > 0
        ? body.width
        : ENGINE_CONSTANTS.HERO_HITBOX_WIDTH;
    const safeHeight =
      Number.isFinite(body.height) && body.height > 0
        ? body.height
        : ENGINE_CONSTANTS.HERO_HITBOX_HEIGHT;
    body.width = safeWidth;
    body.height = safeHeight;

    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const skin = COLLISION_CONSTANTS.OVERLAP_SKIN_PX;
    const ignoreOneWay = options.ignoreOneWay ?? false;
    const cornerNudgePx = Math.max(0, finiteOr(options.cornerNudgePx, 0));
    const probeDistancePx = Math.max(
      0.05,
      finiteOr(options.groundProbePx, COLLISION_CONSTANTS.GROUND_PROBE_PX)
    );

    const activeColliders: ColliderRect[] = [];
    const solidNonOneWay: ColliderRect[] = [];
    for (let i = 0; i < colliders.length; i += 1) {
      const col = colliders[i];
      if (!isActiveSolidCollider(col)) {
        continue;
      }
      activeColliders.push(col);
      if (!col.isOneWay) {
        solidNonOneWay.push(col);
      }
    }

    const result: CollisionResult = {
      x: body.x,
      y: body.y,
      vx: body.vx,
      vy: body.vy,
      grounded: false,
      hitFloor: false,
      hitCeiling: false,
      hitWallLeft: false,
      hitWallRight: false,
      floorCollider: null,
      ceilingCollider: null,
      wallCollider: null,
      contacts: [],
      subStepsUsed: 1,
    };

    this.resolveStaticOverlaps(body, solidNonOneWay, result, skin);

    const totalDx = body.vx * safeDt;
    const totalDy = body.vy * safeDt;
    const bodyMaxStep = Math.max(
      1,
      Math.min(
        COLLISION_CONSTANTS.DEFAULT_MAX_SUB_STEP_PX,
        Math.min(safeWidth, safeHeight) * 0.45
      )
    );
    const configuredStep = finiteOr(options.maxSubStepPx, bodyMaxStep);
    const maxStepPx = Math.max(1, Math.min(bodyMaxStep, configuredStep));
    const maxSubSteps = Math.max(
      1,
      Math.floor(
        finiteOr(options.maxSubSteps, COLLISION_CONSTANTS.DEFAULT_MAX_SUB_STEPS)
      )
    );

    const maxDisplacement = Math.max(Math.abs(totalDx), Math.abs(totalDy));
    const steps = Math.min(
      maxSubSteps,
      Math.max(1, Math.ceil(maxDisplacement / maxStepPx))
    );
    result.subStepsUsed = steps;

    let stepDx = totalDx / steps;
    let stepDy = totalDy / steps;

    for (let step = 0; step < steps; step += 1) {
      if (stepDx !== 0) {
        this.resolveAxisX(body, stepDx, solidNonOneWay, result, skin);
        if (result.hitWallLeft || result.hitWallRight) {
          stepDx = 0;
        }
      }
      if (stepDy !== 0) {
        this.resolveAxisY(
          body,
          stepDy,
          activeColliders,
          solidNonOneWay,
          result,
          ignoreOneWay,
          cornerNudgePx,
          skin
        );
        if (result.hitFloor || result.hitCeiling) {
          stepDy = 0;
        }
      }
    }

    if (options.worldBounds) {
      this.applyWorldBounds(body, options.worldBounds, result);
    }

    if (result.hitFloor) {
      body.grounded = true;
    } else if (body.vy >= 0) {
      const support = probeGroundSupport(body, activeColliders, {
        ignoreOneWay,
        probeDistancePx,
      });
      if (support) {
        body.y = snapAboveFloor(support.y, body.height * 0.5);
        body.vy = 0;
        body.grounded = true;
        if (!result.floorCollider) {
          result.floorCollider = support;
        }
      } else {
        body.grounded = false;
      }
    } else {
      body.grounded = false;
    }

    result.x = body.x;
    result.y = body.y;
    result.vx = body.vx;
    result.vy = body.vy;
    result.grounded = body.grounded;
    return result;
  }

  public probeGround(
    body: Pick<PhysicsBody, 'x' | 'y' | 'width' | 'height'>,
    colliders: readonly ColliderRect[],
    options: { ignoreOneWay?: boolean; probeDistancePx?: number } = {}
  ): ColliderRect | null {
    return probeGroundSupport(body, colliders, options);
  }

  private resolveStaticOverlaps(
    body: PhysicsBody,
    solidNonOneWay: readonly ColliderRect[],
    result: CollisionResult,
    skin: number
  ): void {
    const halfW = body.width * 0.5;
    const halfH = body.height * 0.5;

    for (let i = 0; i < solidNonOneWay.length; i += 1) {
      const col = solidNonOneWay[i];
      const colLeft = col.x;
      const colRight = col.x + col.width;
      const colTop = col.y;
      const colBottom = col.y + col.height;

      const bodyLeft = body.x - halfW;
      const bodyRight = body.x + halfW;
      const bodyTop = body.y - halfH;
      const bodyBottom = body.y + halfH;

      const overlapLeft = bodyRight - colLeft;
      const overlapRight = colRight - bodyLeft;
      const overlapTop = bodyBottom - colTop;
      const overlapBottom = colBottom - bodyTop;

      if (
        overlapLeft <= skin ||
        overlapRight <= skin ||
        overlapTop <= skin ||
        overlapBottom <= skin
      ) {
        continue;
      }

      const minHoriz = Math.min(overlapLeft, overlapRight);
      const minVert = Math.min(overlapTop, overlapBottom);

      if (minVert <= minHoriz) {
        if (overlapTop <= overlapBottom) {
          body.y = snapAboveFloor(colTop, halfH);
          if (body.vy > 0) {
            body.vy = 0;
          }
          result.hitFloor = true;
          result.floorCollider = col;
          result.contacts.push({
            colliderId: col.id ?? null,
            axis: 'y',
            side: 'bottom',
            collider: col,
          });
        } else {
          body.y = snapBelowCeiling(colBottom, halfH);
          if (body.vy < 0) {
            body.vy = 0;
          }
          result.hitCeiling = true;
          result.ceilingCollider = col;
          result.contacts.push({
            colliderId: col.id ?? null,
            axis: 'y',
            side: 'top',
            collider: col,
          });
        }
      } else if (overlapLeft <= overlapRight) {
        body.x = snapLeftOfWall(colLeft, halfW);
        if (body.vx > 0) {
          body.vx = 0;
        }
        result.hitWallRight = true;
        result.wallCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'x',
          side: 'right',
          collider: col,
        });
      } else {
        body.x = snapRightOfWall(colRight, halfW);
        if (body.vx < 0) {
          body.vx = 0;
        }
        result.hitWallLeft = true;
        result.wallCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'x',
          side: 'left',
          collider: col,
        });
      }
    }
  }

  private resolveAxisX(
    body: PhysicsBody,
    stepDx: number,
    solidNonOneWay: readonly ColliderRect[],
    result: CollisionResult,
    skin: number
  ): void {
    const halfW = body.width * 0.5;
    const halfH = body.height * 0.5;
    const prevX = body.x;
    body.x += stepDx;

    const bodyTop = body.y - halfH;
    const bodyBottom = body.y + halfH;

    for (let i = 0; i < solidNonOneWay.length; i += 1) {
      const col = solidNonOneWay[i];
      const colTop = col.y;
      const colBottom = col.y + col.height;
      if (bodyBottom <= colTop + skin || bodyTop >= colBottom - skin) {
        continue;
      }

      const colLeft = col.x;
      const colRight = col.x + col.width;
      const bodyLeft = body.x - halfW;
      const bodyRight = body.x + halfW;

      if (bodyRight <= colLeft || bodyLeft >= colRight) {
        continue;
      }

      const colCenterX = colLeft + col.width * 0.5;
      const movingRight = stepDx > 0 || (stepDx === 0 && prevX <= colCenterX);
      if (movingRight) {
        body.x = snapLeftOfWall(colLeft, halfW);
        if (body.vx > 0) {
          body.vx = 0;
        }
        result.hitWallRight = true;
        result.wallCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'x',
          side: 'right',
          collider: col,
        });
      } else {
        body.x = snapRightOfWall(colRight, halfW);
        if (body.vx < 0) {
          body.vx = 0;
        }
        result.hitWallLeft = true;
        result.wallCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'x',
          side: 'left',
          collider: col,
        });
      }
    }
  }

  private resolveAxisY(
    body: PhysicsBody,
    stepDy: number,
    activeColliders: readonly ColliderRect[],
    solidNonOneWay: readonly ColliderRect[],
    result: CollisionResult,
    ignoreOneWay: boolean,
    cornerNudgePx: number,
    skin: number
  ): void {
    const halfW = body.width * 0.5;
    const halfH = body.height * 0.5;
    const prevTop = body.y - halfH;
    const prevBottom = body.y + halfH;
    body.y += stepDy;

    const oneWayTolerance = COLLISION_CONSTANTS.ONE_WAY_SNAP_TOLERANCE_PX;

    for (let i = 0; i < activeColliders.length; i += 1) {
      const col = activeColliders[i];
      const colLeft = col.x;
      const colRight = col.x + col.width;
      const bodyLeft = body.x - halfW;
      const bodyRight = body.x + halfW;

      if (bodyLeft >= colRight - skin || bodyRight <= colLeft + skin) {
        continue;
      }

      const colTop = col.y;
      const colBottom = col.y + col.height;
      const bodyTop = body.y - halfH;
      const bodyBottom = body.y + halfH;

      if (bodyBottom <= colTop || bodyTop >= colBottom) {
        continue;
      }

      if (col.isOneWay) {
        if (ignoreOneWay) {
          continue;
        }
        if (stepDy >= 0 && prevBottom <= colTop + oneWayTolerance) {
          body.y = snapAboveFloor(colTop, halfH);
          if (body.vy > 0) {
            body.vy = 0;
          }
          result.hitFloor = true;
          result.floorCollider = col;
          result.contacts.push({
            colliderId: col.id ?? null,
            axis: 'y',
            side: 'bottom',
            collider: col,
          });
        }
        continue;
      }

      const colCenterY = colTop + col.height * 0.5;
      const movingDown =
        stepDy > 0 ||
        (stepDy === 0 && prevBottom <= colTop + oneWayTolerance) ||
        (stepDy === 0 && body.y <= colCenterY);

      if (movingDown) {
        body.y = snapAboveFloor(colTop, halfH);
        if (body.vy > 0) {
          body.vy = 0;
        }
        result.hitFloor = true;
        result.floorCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'y',
          side: 'bottom',
          collider: col,
        });
      } else {
        if (
          cornerNudgePx > 0 &&
          stepDy < 0 &&
          prevTop >= colBottom - oneWayTolerance &&
          this.tryCornerNudgeUp(body, col, solidNonOneWay, cornerNudgePx, skin)
        ) {
          continue;
        }
        body.y = snapBelowCeiling(colBottom, halfH);
        if (body.vy < 0) {
          body.vy = 0;
        }
        result.hitCeiling = true;
        result.ceilingCollider = col;
        result.contacts.push({
          colliderId: col.id ?? null,
          axis: 'y',
          side: 'top',
          collider: col,
        });
      }
    }
  }

  private tryCornerNudgeUp(
    body: PhysicsBody,
    ceilingCol: ColliderRect,
    solidNonOneWay: readonly ColliderRect[],
    cornerNudgePx: number,
    skin: number
  ): boolean {
    const halfW = body.width * 0.5;
    const halfH = body.height * 0.5;
    const bodyLeft = body.x - halfW;
    const bodyRight = body.x + halfW;
    const colLeft = ceilingCol.x;
    const colRight = ceilingCol.x + ceilingCol.width;

    const leftOverlap = bodyRight - colLeft;
    const rightOverlap = colRight - bodyLeft;
    const canNudgeLeft = leftOverlap > 0 && leftOverlap <= cornerNudgePx;
    const canNudgeRight = rightOverlap > 0 && rightOverlap <= cornerNudgePx;

    if (canNudgeLeft === canNudgeRight) {
      return false;
    }

    const candidateX = canNudgeLeft
      ? colLeft - halfW - 0.01
      : colRight + halfW + 0.01;
    const candBounds: AabbBounds = {
      left: candidateX - halfW + skin,
      right: candidateX + halfW - skin,
      top: body.y - halfH + skin,
      bottom: body.y + halfH - skin,
    };

    for (let i = 0; i < solidNonOneWay.length; i += 1) {
      if (aabbIntersects(candBounds, getColliderBounds(solidNonOneWay[i]))) {
        return false;
      }
    }

    body.x = candidateX;
    return true;
  }

  private applyWorldBounds(
    body: PhysicsBody,
    bounds: CollisionWorldLimits,
    result: CollisionResult
  ): void {
    const halfW = body.width * 0.5;
    const halfH = body.height * 0.5;

    if (bounds.minX !== undefined && Number.isFinite(bounds.minX)) {
      if (body.x - halfW < bounds.minX) {
        body.x = bounds.minX + halfW;
        if (body.vx < 0) {
          body.vx = 0;
        }
        result.hitWallLeft = true;
      }
    }
    if (bounds.maxX !== undefined && Number.isFinite(bounds.maxX)) {
      if (body.x + halfW > bounds.maxX) {
        body.x = bounds.maxX - halfW;
        if (body.vx > 0) {
          body.vx = 0;
        }
        result.hitWallRight = true;
      }
    }
    if (bounds.minY !== undefined && Number.isFinite(bounds.minY)) {
      if (body.y - halfH < bounds.minY) {
        body.y = bounds.minY + halfH;
        if (body.vy < 0) {
          body.vy = 0;
        }
        result.hitCeiling = true;
      }
    }
    if (
      bounds.clampBottom === true &&
      bounds.maxY !== undefined &&
      Number.isFinite(bounds.maxY)
    ) {
      if (body.y + halfH > bounds.maxY) {
        body.y = snapAboveFloor(bounds.maxY, halfH);
        if (body.vy > 0) {
          body.vy = 0;
        }
        result.hitFloor = true;
      }
    }
  }
}
