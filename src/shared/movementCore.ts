import {
  evaluateHazardState,
  getDynamicBox,
  isPointInTrigger,
  type CourseManifest,
} from './courseManifest';
import type { Vec3 } from './types';

export const SIMULATION_CONFIG = {
  tickRateHz: 30,
  fixedDt: 1 / 30,
  playerRadius: 0.42,
  playerHeight: 1.75,
  // Core movement targets (preserved backward compatibility with existing tests)
  maxGroundSpeed: 6.0,
  sprintBonusSpeed: 1.4,
  groundAccel: 48.0,
  groundFriction: 38.0,
  airSteeringFactor: 0.55,
  airAccel: 22.0,
  airDrag: 1.5,
  gravity: -24.0,
  jumpImpulse: 9.5,
  jumpBufferTicks: 4,
  coyoteTicks: 3,
  // Dash
  dashSpeed: 14.5,
  dashDurationTicks: 8,
  dashCooldownTicks: 150,
  // Slide (momentum preservation burst)
  slideSpeed: 9.2,
  slideDurationTicks: 18,
  slideCooldownTicks: 32,
  // Wall-run
  wallRunGravityScale: 0.18,
  wallRunMinSpeed: 3.2,
  wallRunMaxTicks: 45,
  wallJumpUpImpulse: 9.0,
  wallJumpKickSpeed: 6.8,
  // Boost pad surge
  boostDurationTicks: 22,
  // Vault / ledge mantle threshold
  vaultMaxDeltaY: 1.05,
  respawnDelayTicks: 15,
  maxFallSpeed: -32.0,
  stepUpHeight: 0.45,
} as const;

/** Marker in the unlocked-switch set: every co-op relic has been recovered. */
export const SANCTUARY_OPEN = 'sanctuary_open';

export interface NormalizedInput {
  seq: number;
  moveX: number;
  moveY: number;
  cameraYaw: number;
  jumpPressed: boolean;
  dashPressed: boolean;
  slidePressed?: boolean;
}

export interface MovementState {
  position: Vec3;
  velocity: Vec3;
  facing: number;
  grounded: boolean;
  coyoteTicks: number;
  jumpBufferTicks: number;
  jumpHeldPrev: boolean;
  dashHeldPrev: boolean;
  slideHeldPrev: boolean;
  dashActiveTicks: number;
  dashCooldownTicks: number;
  dashDirX: number;
  dashDirZ: number;
  slideActiveTicks: number;
  slideCooldownTicks: number;
  slideDirX: number;
  slideDirZ: number;
  wallRunSide: -1 | 0 | 1; // -1 left wall, 1 right wall
  wallRunTicks: number;
  wallNormalX?: number;
  wallNormalZ?: number;
  vaultTicks: number;
  speedBoostTicks: number;
  speedBoostValue: number;
  flowScore: number; // 0..100
  flowDecayTicks: number;
  lastCheckpointOrder: number;
  checkpointSplitsMs: number[];
  respawnTimerTicks: number;
  finished: boolean;
  finishTick: number | null;
  standingPlatformId: string | null;
}

export type MovementEvent =
  | { type: 'jump' }
  | { type: 'wall_jump'; side: -1 | 1 }
  | { type: 'wall_run_start'; side: -1 | 1 }
  | { type: 'slide' }
  | { type: 'vault' }
  | { type: 'boost'; power: number }
  | { type: 'flow_up'; flowScore: number; flowTier: number }
  | { type: 'land'; impactSpeed: number }
  | { type: 'dash' }
  | { type: 'respawn'; checkpointOrder: number }
  | { type: 'checkpoint'; order: number; label: string; splitMs: number }
  | { type: 'finish'; finishTick: number; finishMs: number }
  | { type: 'hazard_blocked'; hazardId: string };

export interface StepResult {
  nextState: MovementState;
  events: MovementEvent[];
}

export function getFlowTier(flowScore: number): number {
  if (flowScore >= 80) return 3;
  if (flowScore >= 50) return 2;
  if (flowScore >= 25) return 1;
  return 0;
}

export function createInitialMovementState(spawnPoint: Vec3, yaw = 0): MovementState {
  return {
    position: { x: spawnPoint.x, y: spawnPoint.y, z: spawnPoint.z },
    velocity: { x: 0, y: 0, z: 0 },
    facing: yaw,
    grounded: false,
    coyoteTicks: 0,
    jumpBufferTicks: 0,
    jumpHeldPrev: false,
    dashHeldPrev: false,
    slideHeldPrev: false,
    dashActiveTicks: 0,
    dashCooldownTicks: 0,
    dashDirX: 0,
    dashDirZ: 1,
    slideActiveTicks: 0,
    slideCooldownTicks: 0,
    slideDirX: 0,
    slideDirZ: 1,
    wallRunSide: 0,
    wallRunTicks: 0,
    vaultTicks: 0,
    speedBoostTicks: 0,
    speedBoostValue: 0,
    flowScore: 0,
    flowDecayTicks: 0,
    lastCheckpointOrder: 0,
    checkpointSplitsMs: [],
    respawnTimerTicks: 0,
    finished: false,
    finishTick: null,
    standingPlatformId: null,
  };
}

function getRespawnPoint(state: MovementState, manifest: CourseManifest): { pos: Vec3; yaw: number } {
  if (state.lastCheckpointOrder > 0) {
    const cp = manifest.checkpoints.find((c) => c.order === state.lastCheckpointOrder);
    if (cp) return { pos: { ...cp.respawnPoint }, yaw: cp.respawnYaw };
  }
  const sp = manifest.spawnPoints[0] ?? { x: 0, y: 1.5, z: 0 };
  return { pos: { ...sp }, yaw: manifest.spawnYaw };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function addFlow(state: MovementState, amount: number, events: MovementEvent[]): void {
  const prevTier = getFlowTier(state.flowScore);
  state.flowScore = Math.min(100, state.flowScore + amount);
  state.flowDecayTicks = 120; // 4 seconds before Flow begins fading
  const nextTier = getFlowTier(state.flowScore);
  if (nextTier > prevTier) {
    events.push({ type: 'flow_up', flowScore: state.flowScore, flowTier: nextTier });
  }
}

/**
 * Pure deterministic fixed-step movement simulation shared by browser client & Node game server.
 * Supports: Run, Jump (buffer + coyote), Air Control, Dash, Slide, Wall-Run + Wall-Jump,
 * Ledge Vaulting, Boost Pads, Moving Platforms, Checkpoints, Timing Gates, and Flow Mastery.
 */
export function stepMovement(
  prev: MovementState,
  input: NormalizedInput,
  manifest: CourseManifest,
  serverTick: number,
  raceStartTick: number | null,
  frozen: boolean,
  dt: number = SIMULATION_CONFIG.fixedDt,
  unlockedSwitchIds?: Set<string>
): StepResult {
  const events: MovementEvent[] = [];
  const cfg = SIMULATION_CONFIG;

  const state: MovementState = {
    ...prev,
    position: { ...prev.position },
    velocity: { ...prev.velocity },
    checkpointSplitsMs: [...prev.checkpointSplitsMs],
  };

  if (frozen) {
    state.velocity.x = 0;
    state.velocity.y = 0;
    state.velocity.z = 0;
    state.jumpHeldPrev = input.jumpPressed;
    state.dashHeldPrev = input.dashPressed;
    state.slideHeldPrev = Boolean(input.slidePressed);
    return { nextState: state, events };
  }

  // Respawn timer
  if (state.respawnTimerTicks > 0) {
    state.respawnTimerTicks -= 1;
    if (state.respawnTimerTicks === 0) {
      const rp = getRespawnPoint(state, manifest);
      state.position = { ...rp.pos };
      state.velocity = { x: 0, y: 0, z: 0 };
      state.facing = rp.yaw;
      state.dashActiveTicks = 0;
      state.slideActiveTicks = 0;
      state.wallRunSide = 0;
      state.wallRunTicks = 0;
      state.speedBoostTicks = 0;
      state.flowScore = Math.max(0, state.flowScore - 30);
      state.grounded = false;
      state.coyoteTicks = cfg.coyoteTicks;
      state.standingPlatformId = null;
      events.push({ type: 'respawn', checkpointOrder: state.lastCheckpointOrder });
    }
    state.jumpHeldPrev = input.jumpPressed;
    state.dashHeldPrev = input.dashPressed;
    state.slideHeldPrev = Boolean(input.slidePressed);
    return { nextState: state, events };
  }

  let ix = clamp(Number.isFinite(input.moveX) ? input.moveX : 0, -1, 1);
  let iy = clamp(Number.isFinite(input.moveY) ? input.moveY : 0, -1, 1);
  const magSq = ix * ix + iy * iy;
  if (magSq > 1) {
    const inv = 1 / Math.sqrt(magSq);
    ix *= inv;
    iy *= inv;
  }

  const yaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : 0;
  const forwardX = Math.sin(yaw);
  const forwardZ = Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const wishX = rightX * ix + forwardX * iy;
  const wishZ = rightZ * ix + forwardZ * iy;
  const wishMag = Math.hypot(wishX, wishZ);

  // Decrement timers
  if (state.dashCooldownTicks > 0) state.dashCooldownTicks -= 1;
  if (state.slideCooldownTicks > 0) state.slideCooldownTicks -= 1;
  if (state.vaultTicks > 0) state.vaultTicks -= 1;
  if (state.speedBoostTicks > 0) state.speedBoostTicks -= 1;
  if (state.flowDecayTicks > 0) {
    state.flowDecayTicks -= 1;
  } else if (state.flowScore > 0) {
    state.flowScore = Math.max(0, state.flowScore - 0.35);
  }

  const slidePressed = Boolean(input.slidePressed);
  const jumpEdge = input.jumpPressed && !state.jumpHeldPrev;
  const dashEdge = input.dashPressed && !state.dashHeldPrev;
  const slideEdge = slidePressed && !state.slideHeldPrev;
  state.jumpHeldPrev = input.jumpPressed;
  state.dashHeldPrev = input.dashPressed;
  state.slideHeldPrev = slidePressed;

  if (jumpEdge) state.jumpBufferTicks = cfg.jumpBufferTicks;
  else if (state.jumpBufferTicks > 0) state.jumpBufferTicks -= 1;

  if (state.grounded) state.coyoteTicks = cfg.coyoteTicks;
  else if (state.coyoteTicks > 0) state.coyoteTicks -= 1;

  // Carry with moving platform
  if (state.grounded && state.standingPlatformId) {
    const plat = manifest.collision.find((c) => c.id === state.standingPlatformId);
    if (plat && plat.moving) {
      const prevBox = getDynamicBox(plat, serverTick - 1, cfg.tickRateHz);
      const currBox = getDynamicBox(plat, serverTick, cfg.tickRateHz);
      state.position.x += currBox.center.x - prevBox.center.x;
      state.position.y += currBox.center.y - prevBox.center.y;
      state.position.z += currBox.center.z - prevBox.center.z;
    }
  }

  // Trigger Dash
  if (dashEdge && state.dashCooldownTicks === 0 && state.dashActiveTicks === 0 && !state.finished) {
    let dirX = wishMag > 0.05 ? wishX / wishMag : Math.sin(state.facing);
    let dirZ = wishMag > 0.05 ? wishZ / wishMag : Math.cos(state.facing);
    const len = Math.hypot(dirX, dirZ) || 1;
    dirX /= len;
    dirZ /= len;
    state.dashDirX = dirX;
    state.dashDirZ = dirZ;
    state.dashActiveTicks = cfg.dashDurationTicks;
    state.dashCooldownTicks = cfg.dashCooldownTicks;
    state.slideActiveTicks = 0;
    state.wallRunSide = 0;
    state.facing = Math.atan2(dirX, dirZ);
    if (state.velocity.y < 1.0) state.velocity.y = 1.0;
    events.push({ type: 'dash' });
  }

  // Trigger Slide (low-profile momentum burst on ground)
  if (
    slideEdge &&
    state.grounded &&
    state.slideCooldownTicks === 0 &&
    state.slideActiveTicks === 0 &&
    state.dashActiveTicks === 0 &&
    !state.finished
  ) {
    let dirX = wishMag > 0.05 ? wishX / wishMag : Math.sin(state.facing);
    let dirZ = wishMag > 0.05 ? wishZ / wishMag : Math.cos(state.facing);
    const len = Math.hypot(dirX, dirZ) || 1;
    state.slideDirX = dirX / len;
    state.slideDirZ = dirZ / len;
    state.slideActiveTicks = cfg.slideDurationTicks;
    state.slideCooldownTicks = cfg.slideCooldownTicks;
    state.facing = Math.atan2(state.slideDirX, state.slideDirZ);
    addFlow(state, 10, events);
    events.push({ type: 'slide' });
  }

  // Flow tier gives a subtle controlled momentum retention bonus (max +0.75 u/s)
  const flowBonus = getFlowTier(state.flowScore) * 0.25;
  const maxAllowedSpeed =
    state.speedBoostTicks > 0
      ? Math.max(cfg.maxGroundSpeed + flowBonus, state.speedBoostValue)
      : cfg.maxGroundSpeed + flowBonus;

  // Horizontal velocity update
  if (state.dashActiveTicks > 0) {
    state.dashActiveTicks -= 1;
    state.velocity.x = state.dashDirX * cfg.dashSpeed;
    state.velocity.z = state.dashDirZ * cfg.dashSpeed;
  } else if (state.slideActiveTicks > 0) {
    state.slideActiveTicks -= 1;
    const progress = state.slideActiveTicks / cfg.slideDurationTicks;
    const sSpeed = cfg.maxGroundSpeed + (cfg.slideSpeed - cfg.maxGroundSpeed) * progress + flowBonus;
    state.velocity.x = state.slideDirX * sSpeed;
    state.velocity.z = state.slideDirZ * sSpeed;
  } else if (state.grounded) {
    if (wishMag > 0.05) {
      const targetVx = wishX * maxAllowedSpeed;
      const targetVz = wishZ * maxAllowedSpeed;
      const dvx = targetVx - state.velocity.x;
      const dvz = targetVz - state.velocity.z;
      const dLen = Math.hypot(dvx, dvz);
      const maxDelta = cfg.groundAccel * dt;
      if (dLen <= maxDelta) {
        state.velocity.x = targetVx;
        state.velocity.z = targetVz;
      } else {
        state.velocity.x += (dvx / dLen) * maxDelta;
        state.velocity.z += (dvz / dLen) * maxDelta;
      }
      state.facing = Math.atan2(wishX, wishZ);
    } else {
      const speed = Math.hypot(state.velocity.x, state.velocity.z);
      const drop = cfg.groundFriction * dt;
      if (speed <= drop) {
        state.velocity.x = 0;
        state.velocity.z = 0;
      } else {
        const scale = (speed - drop) / speed;
        state.velocity.x *= scale;
        state.velocity.z *= scale;
      }
    }
  } else {
    if (wishMag > 0.05) {
      const targetVx = wishX * maxAllowedSpeed;
      const targetVz = wishZ * maxAllowedSpeed;
      const maxDelta = cfg.airAccel * cfg.airSteeringFactor * dt;
      const dvx = targetVx - state.velocity.x;
      const dvz = targetVz - state.velocity.z;
      const dLen = Math.hypot(dvx, dvz);
      if (dLen <= maxDelta) {
        state.velocity.x = targetVx;
        state.velocity.z = targetVz;
      } else {
        state.velocity.x += (dvx / dLen) * maxDelta;
        state.velocity.z += (dvz / dLen) * maxDelta;
      }
      state.facing = Math.atan2(wishX, wishZ);
    } else {
      const damp = Math.max(0, 1 - cfg.airDrag * dt);
      state.velocity.x *= damp;
      state.velocity.z *= damp;
    }
  }

  // Clamp peak non-dash/non-boost/non-slide speed (anti-cheat envelope invariant)
  if (state.dashActiveTicks === 0 && state.slideActiveTicks === 0 && state.speedBoostTicks === 0) {
    const hSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    const hardCap = (cfg.maxGroundSpeed + flowBonus) * 1.08;
    if (hSpeed > hardCap && prev.dashActiveTicks === 0 && prev.slideActiveTicks === 0 && prev.speedBoostTicks === 0) {
      const s = hardCap / hSpeed;
      state.velocity.x *= s;
      state.velocity.z *= s;
    }
  }

  // Wall-jump or regular Jump (buffer + coyote)
  if (state.jumpBufferTicks > 0 && state.wallRunSide !== 0) {
    const kickSide = state.wallRunSide;
    state.velocity.y = cfg.wallJumpUpImpulse;
    // Push perpendicular away from wall (+ forward boost)
    // Push straight off the wall and keep only the momentum that runs along it
    const nx = state.wallNormalX ?? -Math.cos(state.facing) * kickSide;
    const nz = state.wallNormalZ ?? Math.sin(state.facing) * kickSide;
    const fx = Math.sin(state.facing);
    const fz = Math.cos(state.facing);
    const into = fx * nx + fz * nz;
    state.velocity.x = nx * cfg.wallJumpKickSpeed + (fx - into * nx) * 4.5;
    state.velocity.z = nz * cfg.wallJumpKickSpeed + (fz - into * nz) * 4.5;
    state.wallRunSide = 0;
    state.wallRunTicks = 0;
    state.jumpBufferTicks = 0;
    addFlow(state, 18, events);
    events.push({ type: 'wall_jump', side: kickSide });
  } else if (state.jumpBufferTicks > 0 && state.coyoteTicks > 0) {
    const wasSliding = state.slideActiveTicks > 0;
    state.velocity.y = wasSliding ? cfg.jumpImpulse * 1.06 : cfg.jumpImpulse;
    if (wasSliding) {
      // Slide-jump preserves extra momentum and grants Flow!
      state.velocity.x *= 1.15;
      state.velocity.z *= 1.15;
      addFlow(state, 12, events);
    }
    state.slideActiveTicks = 0;
    state.grounded = false;
    state.coyoteTicks = 0;
    state.jumpBufferTicks = 0;
    state.standingPlatformId = null;
    events.push({ type: 'jump' });
  }

  // Gravity (reduced while dashing or wall-running)
  const gravScale =
    state.dashActiveTicks > 0 ? 0.25 : state.wallRunSide !== 0 ? cfg.wallRunGravityScale : 1.0;
  state.velocity.y = Math.max(cfg.maxFallSpeed, state.velocity.y + cfg.gravity * gravScale * dt);

  const prevY = state.position.y;
  const prevVy = state.velocity.y;
  const wasGrounded = state.grounded;
  const prevWallSide = state.wallRunSide;

  state.position.x += state.velocity.x * dt;
  state.position.y += state.velocity.y * dt;
  state.position.z += state.velocity.z * dt;

  const r = cfg.playerRadius;
  const h = state.slideActiveTicks > 0 ? 1.05 : cfg.playerHeight;
  let newGrounded = false;
  let newStandingId: string | null = null;
  let newWallRunSide: -1 | 0 | 1 = 0;

  for (const prim of manifest.collision) {
    if (prim.kind === 'decor') continue;
    // Conditional co-op bridge check (The Unknown)
    if (prim.requiresSwitchId && (!unlockedSwitchIds || !unlockedSwitchIds.has(prim.requiresSwitchId))) {
      continue;
    }

    const dyn = getDynamicBox(prim, serverTick, cfg.tickRateHz);
    const { min, max } = dyn.bounds;

    const overlapX = state.position.x + r > min.x && state.position.x - r < max.x;
    const overlapZ = state.position.z + r > min.z && state.position.z - r < max.z;
    if (!overlapX || !overlapZ) continue;

    if (prim.kind === 'ramp' && prim.rampAxis) {
      let t = 0;
      if (prim.rampAxis === '+z') t = (state.position.z - min.z) / Math.max(0.001, max.z - min.z);
      else if (prim.rampAxis === '-z') t = (max.z - state.position.z) / Math.max(0.001, max.z - min.z);
      else if (prim.rampAxis === '+x') t = (state.position.x - min.x) / Math.max(0.001, max.x - min.x);
      else t = (max.x - state.position.x) / Math.max(0.001, max.x - min.x);
      t = clamp(t, 0, 1);
      const rampSurfaceY = min.y + t * (max.y - min.y);

      if (state.position.y <= rampSurfaceY + 0.35 && prevY >= rampSurfaceY - 0.85 && state.velocity.y <= 2.5) {
        state.position.y = rampSurfaceY;
        state.velocity.y = Math.max(0, state.velocity.y);
        newGrounded = true;
        newStandingId = prim.id;
      }
      continue;
    }

    const pMinY = state.position.y;
    const pMaxY = state.position.y + h;
    if (pMaxY <= min.y || pMinY >= max.y) continue;

    const penTop = max.y - pMinY;
    const penBottom = pMaxY - min.y;
    const penLeft = state.position.x + r - min.x;
    const penRight = max.x - (state.position.x - r);
    const penBack = state.position.z + r - min.z;
    const penFront = max.z - (state.position.z - r);

    const cameFromTop = prevY >= max.y - Math.max(cfg.stepUpHeight, Math.abs(dyn.velocity.y) * dt + 0.25);

    if (cameFromTop && state.velocity.y <= Math.max(0.2, dyn.velocity.y + 0.4)) {
      state.position.y = max.y;
      state.velocity.y = 0;
      newGrounded = true;
      newStandingId = prim.id;

      // Boost pad deterministic surge
      if (prim.role === 'boost' && state.speedBoostTicks < 8) {
        const power = prim.boostPower ?? 11.5;
        state.speedBoostTicks = cfg.boostDurationTicks;
        state.speedBoostValue = power;
        const dirX = Math.sin(state.facing);
        const dirZ = Math.cos(state.facing);
        state.velocity.x = dirX * power;
        state.velocity.z = dirZ * power;
        addFlow(state, 16, events);
        events.push({ type: 'boost', power });
      } else if (!wasGrounded && prim.role === 'shortcut') {
        addFlow(state, 14, events);
      }
      continue;
    }

    // Automatic ledge vault / mantle if player's feet are just below platform lip while moving upward/forward
    if (!state.grounded && penTop > 0.15 && penTop <= cfg.vaultMaxDeltaY && state.velocity.y > -5 && wishMag > 0.3 && prim.role !== 'wall') {
      state.position.y = max.y + 0.05;
      state.velocity.y = 3.2;
      state.vaultTicks = 10;
      newGrounded = false;
      addFlow(state, 10, events);
      events.push({ type: 'vault' });
      continue;
    }

    const minPen = Math.min(penTop, penBottom, penLeft, penRight, penBack, penFront);
    if (minPen === penTop && state.velocity.y <= 0.1) {
      state.position.y = max.y;
      state.velocity.y = 0;
      newGrounded = true;
      newStandingId = prim.id;
    } else if (minPen === penBottom && state.velocity.y > 0) {
      state.position.y = min.y - h;
      state.velocity.y = 0;
    } else {
      let nx = 0;
      let nz = 0;
      if (minPen === penLeft) {
        state.position.x = min.x - r;
        if (state.velocity.x > 0) state.velocity.x = 0;
        nx = -1;
      } else if (minPen === penRight) {
        state.position.x = max.x + r;
        if (state.velocity.x < 0) state.velocity.x = 0;
        nx = 1;
      } else if (minPen === penBack) {
        state.position.z = min.z - r;
        if (state.velocity.z > 0) state.velocity.z = 0;
        nz = -1;
      } else {
        state.position.z = max.z + r;
        if (state.velocity.z < 0) state.velocity.z = 0;
        nz = 1;
      }
      if (
        prim.role === 'wallrun' &&
        !state.grounded &&
        Math.hypot(state.velocity.x, state.velocity.z) >= cfg.wallRunMinSpeed &&
        state.wallRunTicks < cfg.wallRunMaxTicks
      ) {
        // +1 when the wall is on the runner's right, -1 on the left
        newWallRunSide = -nx * Math.cos(state.facing) + nz * Math.sin(state.facing) >= 0 ? 1 : -1;
        state.wallNormalX = nx;
        state.wallNormalZ = nz;
        state.velocity.y = Math.max(state.velocity.y, 0.25);
        state.wallRunTicks += 1;
        if (prevWallSide === 0) {
          addFlow(state, 15, events);
          events.push({ type: 'wall_run_start', side: newWallRunSide });
        }
      }
    }
  }

  state.wallRunSide = newGrounded ? 0 : newWallRunSide;
  if (newGrounded) state.wallRunTicks = 0;

  // Deterministic timing gates
  for (const hazard of manifest.hazards) {
    const hState = evaluateHazardState(hazard, serverTick);
    if (!hState.blocking) continue;
    const { min, max } = hState.bounds;
    const overlapX = state.position.x + r > min.x && state.position.x - r < max.x;
    const overlapY = state.position.y + h > min.y && state.position.y < max.y;
    const overlapZ = state.position.z + r > min.z && state.position.z - r < max.z;
    if (overlapX && overlapY && overlapZ) {
      const penBack = state.position.z + r - min.z;
      const penFront = max.z - (state.position.z - r);
      if (penBack < penFront) {
        state.position.z = min.z - r - 0.05;
        state.velocity.z = Math.min(state.velocity.z, -1.5);
      } else {
        state.position.z = max.z + r + 0.05;
        state.velocity.z = Math.max(state.velocity.z, 1.5);
      }
      state.dashActiveTicks = 0;
      events.push({ type: 'hazard_blocked', hazardId: hazard.id });
    }
  }

  state.position.x = clamp(state.position.x, manifest.bounds.min.x + r, manifest.bounds.max.x - r);
  state.position.z = clamp(state.position.z, manifest.bounds.min.z + r, manifest.bounds.max.z - r);

  if (!wasGrounded && newGrounded && prevVy < -4.0) {
    events.push({ type: 'land', impactSpeed: Math.abs(prevVy) });
  }
  state.grounded = newGrounded;
  state.standingPlatformId = newStandingId;

  // Out-of-bounds respawn
  if (state.position.y < manifest.killY) {
    state.respawnTimerTicks = cfg.respawnDelayTicks;
    state.dashActiveTicks = 0;
    state.slideActiveTicks = 0;
    state.wallRunSide = 0;
    state.velocity = { x: 0, y: 0, z: 0 };
  }

  // Ordered checkpoints
  const centerPos: Vec3 = {
    x: state.position.x,
    y: state.position.y + h * 0.5,
    z: state.position.z,
  };
  const nextOrder = state.lastCheckpointOrder + 1;
  const nextCp = manifest.checkpoints.find((c) => c.order === nextOrder);
  if (nextCp && isPointInTrigger(centerPos, nextCp.trigger)) {
    state.lastCheckpointOrder = nextCp.order;
    const elapsedTicks = raceStartTick !== null ? Math.max(0, serverTick - raceStartTick) : 0;
    const splitMs = Math.round((elapsedTicks / cfg.tickRateHz) * 1000);
    state.checkpointSplitsMs.push(splitMs);
    addFlow(state, 15, events);
    events.push({ type: 'checkpoint', order: nextCp.order, label: nextCp.label, splitMs });
  }

  // Finish trigger (only valid after all checkpoints)
  if (!state.finished && manifest.finishTrigger) {
    const relicsPending = Boolean(manifest.coopRelics?.length) && !unlockedSwitchIds?.has(SANCTUARY_OPEN);
    if (!relicsPending && state.lastCheckpointOrder >= manifest.checkpoints.length && isPointInTrigger(centerPos, manifest.finishTrigger)) {
      const finishTick = serverTick;
      const elapsedTicks = raceStartTick !== null ? Math.max(1, finishTick - raceStartTick) : 1;
      const finishMs = Math.round((elapsedTicks / cfg.tickRateHz) * 1000);
      state.finished = true;
      state.finishTick = finishTick;
      events.push({ type: 'finish', finishTick, finishMs });
    }
  }

  return { nextState: state, events };
}

export function computeSoftSeparation(
  selfPos: Vec3,
  otherPositions: Vec3[],
  minDist = 1.05
): { dx: number; dz: number } {
  let dx = 0;
  let dz = 0;
  for (const other of otherPositions) {
    const ox = selfPos.x - other.x;
    const oz = selfPos.z - other.z;
    const dist = Math.hypot(ox, oz);
    if (dist > 0.001 && dist < minDist) {
      const push = (minDist - dist) * 0.15;
      dx += (ox / dist) * push;
      dz += (oz / dist) * push;
    }
  }
  return { dx, dz };
}
