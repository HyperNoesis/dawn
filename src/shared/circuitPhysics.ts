import { getDynamicBox, isPointInTrigger, type CourseManifest } from './courseManifest';
import type { MovementEvent, MovementState, NormalizedInput } from './movementCore';
import { SIMULATION_CONFIG } from './movementCore';

export const CIRCUIT_CONFIG = {
  maxForwardSpeed: 20.5,
  maxReverseSpeed: -7.5,
  boostExtraSpeed: 8.5,
  accelRate: 15.0,
  brakeRate: 24.0,
  coastDrag: 5.5,
  turnRate: 2.05,
  driftTurnBoost: 1.48,
  driftGripLoss: 0.32,
  driftChargePerSec: 45.0,
  miniTurboThreshold: 40,
  miniTurboTicks: 42,
  boostPadTicks: 48,
  carRadius: 1.05,
  carGravity: -28.0,
} as const;

export interface VehicleExtraState {
  steerAngle: number;
  heading: number;
  speed: number;
  drifting: boolean;
  driftDir: -1 | 0 | 1;
  driftCharge: number; // 0..100
  lap: number; // 1..lapsTotal
  boostTicks: number;
}

export function createInitialVehicleExtra(yaw = 0): VehicleExtraState {
  return {
    steerAngle: 0,
    heading: yaw,
    speed: 0,
    drifting: false,
    driftDir: 0,
    driftCharge: 0,
    lap: 1,
    boostTicks: 0,
  };
}

/**
 * Pure deterministic arcade vehicle simulation for The Circuit.
 * Reuses MovementState for seamless snapshot & reconciliation compatibility.
 */
export function stepCircuitVehicle(
  prev: MovementState,
  extra: VehicleExtraState,
  input: NormalizedInput,
  manifest: CourseManifest,
  serverTick: number,
  raceStartTick: number | null,
  frozen: boolean,
  dt: number = SIMULATION_CONFIG.fixedDt
): { nextState: MovementState; nextExtra: VehicleExtraState; events: MovementEvent[] } {
  const events: MovementEvent[] = [];
  const cfg = CIRCUIT_CONFIG;
  const state: MovementState = {
    ...prev,
    position: { ...prev.position },
    velocity: { ...prev.velocity },
    checkpointSplitsMs: [...prev.checkpointSplitsMs],
  };
  const v: VehicleExtraState = { ...extra };

  if (frozen) {
    state.velocity.x = 0;
    state.velocity.y = 0;
    state.velocity.z = 0;
    v.speed = 0;
    v.drifting = false;
    state.jumpHeldPrev = input.jumpPressed;
    state.dashHeldPrev = input.dashPressed;
    return { nextState: state, nextExtra: v, events };
  }

  // Handle respawn recovery
  if (state.respawnTimerTicks > 0) {
    state.respawnTimerTicks -= 1;
    if (state.respawnTimerTicks === 0) {
      const cp =
        state.lastCheckpointOrder > 0
          ? manifest.checkpoints.find((c) => c.order === state.lastCheckpointOrder)
          : null;
      const sp = cp?.respawnPoint ?? manifest.spawnPoints[0] ?? { x: 0, y: 1.5, z: 0 };
      const yaw = cp?.respawnYaw ?? manifest.spawnYaw;
      state.position = { ...sp };
      state.velocity = { x: 0, y: 0, z: 0 };
      state.facing = yaw;
      v.heading = yaw;
      v.speed = 0;
      v.driftCharge = 0;
      v.drifting = false;
      v.boostTicks = 0;
      events.push({ type: 'respawn', checkpointOrder: state.lastCheckpointOrder });
    }
    return { nextState: state, nextExtra: v, events };
  }

  const throttle = Math.max(-1, Math.min(1, Number.isFinite(input.moveY) ? input.moveY : 0));
  const steer = Math.max(-1, Math.min(1, Number.isFinite(input.moveX) ? input.moveX : 0));
  const driftHeld = input.jumpPressed || Boolean(input.slidePressed);
  const boostEdge = input.dashPressed && !state.dashHeldPrev;
  state.dashHeldPrev = input.dashPressed;

  if (state.dashCooldownTicks > 0) state.dashCooldownTicks -= 1;
  if (v.boostTicks > 0) v.boostTicks -= 1;

  // Manual boost burst (uses dash cooldown) or mini-turbo release from drift
  if (boostEdge && state.dashCooldownTicks === 0 && !state.finished) {
    v.boostTicks = Math.max(v.boostTicks, 36);
    state.dashCooldownTicks = 120; // 4s manual boost recharge
    state.dashActiveTicks = 12;
    events.push({ type: 'dash' });
  } else if (state.dashActiveTicks > 0) {
    state.dashActiveTicks -= 1;
  }

  // Drift engagement & mini-turbo charge
  const canDrift = driftHeld && v.speed > 7.5 && Math.abs(steer) > 0.15;
  if (canDrift && !v.drifting) {
    v.drifting = true;
    v.driftDir = steer > 0 ? 1 : -1;
  } else if (!driftHeld && v.drifting) {
    if (v.driftCharge >= cfg.miniTurboThreshold) {
      v.boostTicks = Math.max(v.boostTicks, cfg.miniTurboTicks);
      events.push({ type: 'boost', power: cfg.maxForwardSpeed + cfg.boostExtraSpeed });
    }
    v.drifting = false;
    v.driftDir = 0;
    v.driftCharge = 0;
  }
  if (v.drifting) {
    v.driftCharge = Math.min(100, v.driftCharge + cfg.driftChargePerSec * dt);
  }

  // Speed integration
  const topSpeed = cfg.maxForwardSpeed + (v.boostTicks > 0 ? cfg.boostExtraSpeed : 0);
  if (throttle > 0.05) {
    v.speed += cfg.accelRate * throttle * dt;
  } else if (throttle < -0.05) {
    v.speed += cfg.brakeRate * throttle * dt;
  } else {
    if (Math.abs(v.speed) <= cfg.coastDrag * dt) v.speed = 0;
    else v.speed -= Math.sign(v.speed) * cfg.coastDrag * dt;
  }
  if (v.boostTicks > 0 && v.speed < topSpeed - 2) {
    v.speed += cfg.accelRate * 1.4 * dt;
  }
  v.speed = Math.max(cfg.maxReverseSpeed, Math.min(topSpeed, v.speed));

  // Steering (arcade responsive yaw)
  v.steerAngle = steer;
  const speedRatio = Math.min(1, Math.abs(v.speed) / 6.0);
  const reverseSign = v.speed >= -0.2 ? 1 : -1;
  const turnMult = v.drifting ? cfg.driftTurnBoost : 1.0;
  v.heading += steer * cfg.turnRate * turnMult * speedRatio * reverseSign * dt;

  // Slip angle when drifting
  const travelHeading = v.drifting ? v.heading - v.driftDir * 0.24 : v.heading;
  const vx = Math.sin(travelHeading) * v.speed;
  const vz = Math.cos(travelHeading) * v.speed;

  state.velocity.x = vx;
  state.velocity.z = vz;
  state.velocity.y = Math.max(-28, state.velocity.y + cfg.carGravity * dt);
  state.facing = v.heading;

  state.position.x += state.velocity.x * dt;
  state.position.y += state.velocity.y * dt;
  state.position.z += state.velocity.z * dt;

  // Collision with road decks, ramps, boost pads & curbs
  let grounded = false;
  for (const prim of manifest.collision) {
    if (prim.kind === 'decor') continue;
    const dyn = getDynamicBox(prim, serverTick, SIMULATION_CONFIG.tickRateHz);
    const { min, max } = dyn.bounds;
    const overlapX = state.position.x + cfg.carRadius > min.x && state.position.x - cfg.carRadius < max.x;
    const overlapZ = state.position.z + cfg.carRadius > min.z && state.position.z - cfg.carRadius < max.z;
    if (!overlapX || !overlapZ) continue;

    if (prim.kind === 'ramp' && prim.rampAxis) {
      let t = 0;
      if (prim.rampAxis === '+z') t = (state.position.z - min.z) / Math.max(0.001, max.z - min.z);
      else if (prim.rampAxis === '-z') t = (max.z - state.position.z) / Math.max(0.001, max.z - min.z);
      else if (prim.rampAxis === '+x') t = (state.position.x - min.x) / Math.max(0.001, max.x - min.x);
      else t = (max.x - state.position.x) / Math.max(0.001, max.x - min.x);
      t = Math.max(0, Math.min(1, t));
      const ry = min.y + t * (max.y - min.y);
      if (state.position.y <= ry + 0.5 && state.position.y >= ry - 1.2) {
        state.position.y = ry;
        state.velocity.y = Math.max(0, Math.abs(v.speed) * 0.14);
        grounded = true;
      }
      continue;
    }

    if (state.position.y <= max.y + 0.35 && state.position.y >= max.y - 1.25 && state.velocity.y <= 1.5) {
      state.position.y = max.y;
      state.velocity.y = 0;
      grounded = true;
      if (prim.role === 'boost' && v.boostTicks < 20) {
        v.boostTicks = cfg.boostPadTicks;
        events.push({ type: 'boost', power: cfg.maxForwardSpeed + cfg.boostExtraSpeed });
      }
      continue;
    }

    // Side guardrails / curbs deflect gently without killing momentum completely
    if (prim.role === 'curb' || prim.role === 'wall') {
      if (state.position.y + 1.0 > min.y && state.position.y < max.y) {
        const penL = state.position.x + cfg.carRadius - min.x;
        const penR = max.x - (state.position.x - cfg.carRadius);
        const penB = state.position.z + cfg.carRadius - min.z;
        const penF = max.z - (state.position.z - cfg.carRadius);
        const m = Math.min(penL, penR, penB, penF);
        if (m === penL) state.position.x = min.x - cfg.carRadius;
        else if (m === penR) state.position.x = max.x + cfg.carRadius;
        else if (m === penB) state.position.z = min.z - cfg.carRadius;
        else state.position.z = max.z + cfg.carRadius;
        v.speed *= 0.86;
      }
    }
  }
  state.grounded = grounded;
  state.speedBoostTicks = v.boostTicks;

  // Out-of-bounds recovery
  if (state.position.y < manifest.killY) {
    state.respawnTimerTicks = SIMULATION_CONFIG.respawnDelayTicks;
    v.speed = 0;
    v.drifting = false;
  }

  // Ordered checkpoint gates
  const center = { x: state.position.x, y: state.position.y + 0.8, z: state.position.z };
  const nextOrder = state.lastCheckpointOrder + 1;
  const nextCp = manifest.checkpoints.find((c) => c.order === nextOrder);
  if (nextCp && isPointInTrigger(center, nextCp.trigger)) {
    state.lastCheckpointOrder = nextCp.order;
    const elapsedTicks = raceStartTick !== null ? Math.max(0, serverTick - raceStartTick) : 0;
    const splitMs = Math.round((elapsedTicks / SIMULATION_CONFIG.tickRateHz) * 1000);
    state.checkpointSplitsMs.push(splitMs);
    events.push({ type: 'checkpoint', order: nextCp.order, label: nextCp.label, splitMs });
  }

  // Finish / Lap completion trigger
  const totalLaps = manifest.lapsTotal ?? 1;
  if (
    !state.finished &&
    manifest.finishTrigger &&
    state.lastCheckpointOrder >= manifest.checkpoints.length &&
    isPointInTrigger(center, manifest.finishTrigger)
  ) {
    if (v.lap < totalLaps) {
      v.lap += 1;
      state.lastCheckpointOrder = 0;
      const elapsedTicks = raceStartTick !== null ? Math.max(0, serverTick - raceStartTick) : 0;
      const splitMs = Math.round((elapsedTicks / SIMULATION_CONFIG.tickRateHz) * 1000);
      events.push({ type: 'checkpoint', order: v.lap, label: `Lap ${v.lap}/${totalLaps}`, splitMs });
    } else {
      const elapsedTicks = raceStartTick !== null ? Math.max(1, serverTick - raceStartTick) : 1;
      const finishMs = Math.round((elapsedTicks / SIMULATION_CONFIG.tickRateHz) * 1000);
      state.finished = true;
      state.finishTick = serverTick;
      events.push({ type: 'finish', finishTick: serverTick, finishMs });
    }
  }

  state.flowScore = v.driftCharge;
  return { nextState: state, nextExtra: v, events };
}
