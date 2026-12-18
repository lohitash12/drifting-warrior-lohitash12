import type { PlayerMovementState } from '../../state';
import type { EngineEventMap, EventBus } from '../core/EventBus';
import type { InputBuffer } from '../core/InputBuffer';
import type { InputManager, ThrustAimVector } from '../core/InputManager';
import { resolveSafeThrustAim } from '../core/Vector2';
import type { HeroEntity } from '../entities/HeroEntity';
import type {
  ColliderRect,
  CollisionResult,
  CollisionSolver,
  CollisionWorldLimits,
} from './CollisionSolver';

export const PLAYER_PHYSICS_CONSTANTS = {
  PULSE_SPEED: 265,
  PULSE_CARRYOVER_X: 0.38,
  PULSE_UPWARD_AIM_THRESHOLD_Y: 0.15,
  PULSE_MIN_UPWARD_VY: -185,
  PULSE_DURATION_SEC: 0.14,
  PULSE_COOLDOWN_SEC: 0.14,
  PULSE_INPUT_BUFFER_SEC: 0.1,
  MAX_AIR_SPEED_X: 240,
  AIR_COAST_DRAG: 1.8,
  AIR_ACCEL_X: 320,
  GRAVITY: 440,
  MAX_FALL_SPEED: 280,
  AIR_BRAKE_DAMPING: 10.5,
  AIR_BRAKE_SNAP_ZERO_VX: 6,
  GROUND_WALK_SPEED: 105,
  GROUND_ACCEL: 900,
  GROUND_DECEL: 1150,
  LANDING_SETTLE_DURATION_SEC: 0.09,
  LANDING_SETTLE_DECEL: 550,
  LANDING_SETTLE_MIN_VX: 20,
  CORNER_NUDGE_PX: 3,
  DEFAULT_PULSE_STAMINA_COST: 22,
} as const;

export interface PlayerControllerOptions {
  hero: HeroEntity;
  inputManager: InputManager;
  inputBuffer: InputBuffer;
  collisionSolver: CollisionSolver;
  bus?: EventBus<EngineEventMap> | null;
  drainStaminaOnPulse?: boolean;
  pulseStaminaCost?: number;
}

export interface PlayerStepResult {
  collision: CollisionResult;
  pulsedThisStep: boolean;
  landedThisStep: boolean;
  aimVector: ThrustAimVector | null;
  state: PlayerMovementState;
}

export interface PlayerPhysicsTelemetry {
  isPulseActive: boolean;
  pulseRemainingSec: number;
  pulseCooldownRemainingSec: number;
  airPulseChainCount: number;
  landingSettleRemainingSec: number;
  isAirBraking: boolean;
  lastAimVector: ThrustAimVector;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function approachValue(current: number, target: number, maxDelta: number): number {
  if (maxDelta <= 0) {
    return current;
  }
  const diff = target - current;
  if (Math.abs(diff) <= maxDelta) {
    return target;
  }
  return current + Math.sign(diff) * maxDelta;
}

export class PlayerController {
  private readonly hero: HeroEntity;
  private readonly inputManager: InputManager;
  private readonly inputBuffer: InputBuffer;
  private readonly collisionSolver: CollisionSolver;
  private readonly bus: EventBus<EngineEventMap> | null;

  private drainStaminaOnPulse: boolean;
  private pulseStaminaCost: number;

  private pulseRemainingSec = 0;
  private pulseCooldownSec = 0;
  private airPulseChainCount = 0;
  private landingSettleSec = 0;
  private airBraking = false;
  private lastAimVector: ThrustAimVector;

  public constructor(options: PlayerControllerOptions) {
    this.hero = options.hero;
    this.inputManager = options.inputManager;
    this.inputBuffer = options.inputBuffer;
    this.collisionSolver = options.collisionSolver;
    this.bus = options.bus ?? null;
    this.drainStaminaOnPulse = options.drainStaminaOnPulse ?? false;
    this.pulseStaminaCost = Math.max(
      0,
      options.pulseStaminaCost ?? PLAYER_PHYSICS_CONSTANTS.DEFAULT_PULSE_STAMINA_COST
    );
    this.lastAimVector = resolveSafeThrustAim(
      {
        x: this.hero.facing * 0.45,
        y: -0.89,
        source: 'facing_fallback',
      },
      this.hero.facing
    );
  }

  public update(
    dt: number,
    colliders: readonly ColliderRect[],
    worldBounds?: CollisionWorldLimits
  ): PlayerStepResult {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const wasGrounded = this.hero.grounded;

    if (safeDt > 0) {
      this.pulseRemainingSec = Math.max(0, this.pulseRemainingSec - safeDt);
      this.pulseCooldownSec = Math.max(0, this.pulseCooldownSec - safeDt);
      this.landingSettleSec = Math.max(0, this.landingSettleSec - safeDt);
    }

    const moveAxis = clamp(this.inputManager.getHorizontalAxis(), -1, 1);
    const airBrakeHeld = this.inputManager.isActionDown('airBrake');
    let pulsedThisStep = false;
    let stepAim: ThrustAimVector | null = null;

    if (safeDt > 0 && this.canFirePulseThrust() && this.consumePulseTrigger()) {
      stepAim = this.executePulseThrust(wasGrounded);
      pulsedThisStep = true;
    }

    if (!pulsedThisStep && moveAxis !== 0) {
      this.hero.facing = moveAxis > 0 ? 1 : -1;
    }

    if (safeDt > 0 && !pulsedThisStep) {
      if (this.hero.grounded) {
        this.airBraking = false;
        this.applyGroundHorizontal(moveAxis, safeDt);
        this.hero.vy = Math.min(
          PLAYER_PHYSICS_CONSTANTS.MAX_FALL_SPEED,
          this.hero.vy + PLAYER_PHYSICS_CONSTANTS.GRAVITY * safeDt
        );
      } else {
        this.applyAirborneMotion(moveAxis, airBrakeHeld, safeDt);
      }
    } else {
      this.airBraking = !this.hero.grounded && airBrakeHeld && !pulsedThisStep;
    }

    const collision = this.collisionSolver.resolveMovement(
      this.hero,
      safeDt,
      colliders,
      {
        cornerNudgePx: PLAYER_PHYSICS_CONSTANTS.CORNER_NUDGE_PX,
        worldBounds,
      }
    );

    const landedThisStep = !wasGrounded && collision.grounded;
    if (landedThisStep) {
      this.airPulseChainCount = 0;
      this.pulseRemainingSec = 0;
      this.airBraking = false;
      this.landingSettleSec =
        Math.abs(this.hero.vx) > PLAYER_PHYSICS_CONSTANTS.LANDING_SETTLE_MIN_VX
          ? PLAYER_PHYSICS_CONSTANTS.LANDING_SETTLE_DURATION_SEC
          : 0;
    } else if (collision.hitCeiling && this.pulseRemainingSec > 0) {
      this.pulseRemainingSec = 0;
    }

    const nextState = this.resolveMovementState(moveAxis, airBrakeHeld);
    this.hero.setState(nextState);

    return {
      collision,
      pulsedThisStep,
      landedThisStep,
      aimVector: stepAim,
      state: nextState,
    };
  }

  public isPulseActive(): boolean {
    return this.pulseRemainingSec > 0;
  }

  public getPulseRemainingSec(): number {
    return this.pulseRemainingSec;
  }

  public getPulseCooldownRemainingSec(): number {
    return this.pulseCooldownSec;
  }

  public getAirPulseChainCount(): number {
    return this.airPulseChainCount;
  }

  public getLandingSettleRemainingSec(): number {
    return this.landingSettleSec;
  }

  public isAirBraking(): boolean {
    return this.airBraking;
  }

  public getLastAimVector(): ThrustAimVector {
    return { ...this.lastAimVector };
  }

  public getTelemetry(): PlayerPhysicsTelemetry {
    return {
      isPulseActive: this.pulseRemainingSec > 0,
      pulseRemainingSec: this.pulseRemainingSec,
      pulseCooldownRemainingSec: this.pulseCooldownSec,
      airPulseChainCount: this.airPulseChainCount,
      landingSettleRemainingSec: this.landingSettleSec,
      isAirBraking: this.airBraking,
      lastAimVector: { ...this.lastAimVector },
    };
  }

  public setDrainStaminaOnPulse(enabled: boolean): void {
    this.drainStaminaOnPulse = enabled;
  }

  public setPulseStaminaCost(cost: number): void {
    if (Number.isFinite(cost) && cost >= 0) {
      this.pulseStaminaCost = cost;
    }
  }

  public resetMotionState(): void {
    this.pulseRemainingSec = 0;
    this.pulseCooldownSec = 0;
    this.airPulseChainCount = 0;
    this.landingSettleSec = 0;
    this.airBraking = false;
    this.inputBuffer.clear();
  }

  private canFirePulseThrust(): boolean {
    if (this.pulseCooldownSec > 0 || this.hero.isStaminaLocked) {
      return false;
    }
    if (this.drainStaminaOnPulse && this.hero.stamina <= 0) {
      return false;
    }
    return true;
  }

  private consumePulseTrigger(): boolean {
    if (
      this.inputBuffer.consumeBuffered(
        'pulseThrust',
        PLAYER_PHYSICS_CONSTANTS.PULSE_INPUT_BUFFER_SEC
      )
    ) {
      return true;
    }
    if (this.inputManager.wasActionJustPressed('pulseThrust')) {
      this.inputBuffer.clear('pulseThrust');
      return true;
    }
    return false;
  }

  private executePulseThrust(wasGrounded: boolean): ThrustAimVector {
    const rawAim = this.inputManager.getThrustAimVector(
      this.hero.x,
      this.hero.y,
      this.hero.facing
    );
    const aim = resolveSafeThrustAim(rawAim, this.hero.facing);
    this.lastAimVector = aim;

    const blendedVx = clamp(
      this.hero.vx * PLAYER_PHYSICS_CONSTANTS.PULSE_CARRYOVER_X +
        aim.x * PLAYER_PHYSICS_CONSTANTS.PULSE_SPEED,
      -PLAYER_PHYSICS_CONSTANTS.MAX_AIR_SPEED_X,
      PLAYER_PHYSICS_CONSTANTS.MAX_AIR_SPEED_X
    );
    let nextVy = aim.y * PLAYER_PHYSICS_CONSTANTS.PULSE_SPEED;
    if (aim.y <= PLAYER_PHYSICS_CONSTANTS.PULSE_UPWARD_AIM_THRESHOLD_Y) {
      nextVy = Math.min(nextVy, PLAYER_PHYSICS_CONSTANTS.PULSE_MIN_UPWARD_VY);
    }
    nextVy = clamp(
      nextVy,
      -PLAYER_PHYSICS_CONSTANTS.MAX_FALL_SPEED,
      PLAYER_PHYSICS_CONSTANTS.MAX_FALL_SPEED
    );

    this.hero.vx = blendedVx;
    this.hero.vy = nextVy;
    this.hero.grounded = false;
    if (Math.abs(aim.x) > 0.05) {
      this.hero.facing = aim.x >= 0 ? 1 : -1;
    }

    this.pulseRemainingSec = PLAYER_PHYSICS_CONSTANTS.PULSE_DURATION_SEC;
    this.pulseCooldownSec = PLAYER_PHYSICS_CONSTANTS.PULSE_COOLDOWN_SEC;
    this.airPulseChainCount = wasGrounded ? 1 : this.airPulseChainCount + 1;
    this.landingSettleSec = 0;
    this.airBraking = false;

    if (this.drainStaminaOnPulse && this.pulseStaminaCost > 0) {
      this.hero.stamina = Math.max(0, this.hero.stamina - this.pulseStaminaCost);
      if (this.hero.stamina <= 0) {
        this.hero.isStaminaLocked = true;
      }
      this.bus?.emit('player:staminaChanged', {
        stamina: this.hero.stamina,
        maxStamina: this.hero.maxStamina,
        locked: this.hero.isStaminaLocked,
      });
    }

    return aim;
  }

  private applyGroundHorizontal(moveAxis: number, dt: number): void {
    if (moveAxis !== 0) {
      const targetVx = moveAxis * PLAYER_PHYSICS_CONSTANTS.GROUND_WALK_SPEED;
      this.hero.vx = approachValue(
        this.hero.vx,
        targetVx,
        PLAYER_PHYSICS_CONSTANTS.GROUND_ACCEL * dt
      );
      return;
    }
    const decelRate =
      this.landingSettleSec > 0
        ? PLAYER_PHYSICS_CONSTANTS.LANDING_SETTLE_DECEL
        : PLAYER_PHYSICS_CONSTANTS.GROUND_DECEL;
    this.hero.vx = approachValue(this.hero.vx, 0, decelRate * dt);
  }

  private applyAirborneMotion(
    moveAxis: number,
    airBrakeHeld: boolean,
    dt: number
  ): void {
    if (airBrakeHeld) {
      this.pulseRemainingSec = 0;
      this.airBraking = true;
      const brakeFactor = Math.max(
        0,
        1 - PLAYER_PHYSICS_CONSTANTS.AIR_BRAKE_DAMPING * dt
      );
      this.hero.vx *= brakeFactor;
      if (Math.abs(this.hero.vx) < PLAYER_PHYSICS_CONSTANTS.AIR_BRAKE_SNAP_ZERO_VX) {
        this.hero.vx = 0;
      }
      this.hero.vy = Math.min(
        PLAYER_PHYSICS_CONSTANTS.MAX_FALL_SPEED,
        this.hero.vy + PLAYER_PHYSICS_CONSTANTS.GRAVITY * dt
      );
      return;
    }

    this.airBraking = false;
    if (this.pulseRemainingSec > 0) {
      return;
    }

    const dragFactor = Math.max(
      0,
      1 - PLAYER_PHYSICS_CONSTANTS.AIR_COAST_DRAG * dt
    );
    this.hero.vx *= dragFactor;
    if (moveAxis !== 0) {
      this.hero.vx = clamp(
        this.hero.vx + moveAxis * PLAYER_PHYSICS_CONSTANTS.AIR_ACCEL_X * dt,
        -PLAYER_PHYSICS_CONSTANTS.MAX_AIR_SPEED_X,
        PLAYER_PHYSICS_CONSTANTS.MAX_AIR_SPEED_X
      );
    } else if (Math.abs(this.hero.vx) < 0.05) {
      this.hero.vx = 0;
    }

    this.hero.vy = Math.min(
      PLAYER_PHYSICS_CONSTANTS.MAX_FALL_SPEED,
      this.hero.vy + PLAYER_PHYSICS_CONSTANTS.GRAVITY * dt
    );
  }

  private resolveMovementState(
    moveAxis: number,
    airBrakeHeld: boolean
  ): PlayerMovementState {
    if (this.hero.grounded) {
      return Math.abs(this.hero.vx) > 2 || moveAxis !== 0
        ? 'GroundWalk'
        : 'GroundIdle';
    }
    if (this.hero.isStaminaLocked) {
      return 'StaminaFall';
    }
    if (this.pulseRemainingSec > 0) {
      return 'AirborneThrust';
    }
    if (airBrakeHeld) {
      return 'AirBrake';
    }
    return 'AirborneDrift';
  }
}
