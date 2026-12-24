import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FIRST_LIGHT_V1 } from '../src/shared/courses/firstLight';
import {
  SIMULATION_CONFIG,
  createInitialMovementState,
  stepMovement,
  type NormalizedInput,
} from '../src/shared/movementCore';

const IDLE_INPUT: NormalizedInput = {
  seq: 1,
  moveX: 0,
  moveY: 0,
  cameraYaw: 0,
  jumpPressed: false,
  dashPressed: false,
};

function stepN(
  start: ReturnType<typeof createInitialMovementState>,
  ticks: number,
  inputFn: (t: number) => Partial<NormalizedInput>,
  frozen = false
) {
  let state = start;
  const allEvents = [];
  for (let t = 1; t <= ticks; t++) {
    const res = stepMovement(
      state,
      { ...IDLE_INPUT, seq: t, ...inputFn(t) },
      FIRST_LIGHT_V1,
      t,
      0,
      frozen,
      SIMULATION_CONFIG.fixedDt
    );
    state = res.nextState;
    allEvents.push(...res.events);
  }
  return { state, events: allEvents };
}

describe('Shared Movement Core', () => {
  it('reaches target ground speed and stops cleanly on release', () => {
    const init = createInitialMovementState(FIRST_LIGHT_V1.spawnPoints[0], 0);
    // Let player settle onto start deck
    const settled = stepN(init, 10, () => ({})).state;
    assert.equal(settled.grounded, true);

    const running = stepN(settled, 20, () => ({ moveY: 1 })).state;
    assert.ok(running.velocity.z >= SIMULATION_CONFIG.maxGroundSpeed - 0.1);
    assert.ok(running.velocity.z <= SIMULATION_CONFIG.maxGroundSpeed + 0.1);

    const stopped = stepN(running, 25, () => ({})).state;
    assert.equal(Math.abs(stopped.velocity.z), 0);
  });

  it('normalizes diagonal movement so it never exceeds maxGroundSpeed', () => {
    const init = createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0);
    const settled = stepN(init, 10, () => ({})).state;
    const diag = stepN(settled, 20, () => ({ moveX: 1, moveY: 1 })).state;
    const speed = Math.hypot(diag.velocity.x, diag.velocity.z);
    assert.ok(speed <= SIMULATION_CONFIG.maxGroundSpeed + 0.15, `Diagonal speed too fast: ${speed}`);
  });

  it('honors coyote window and prevents mid-air double jumping', () => {
    const init = createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0);
    const settled = stepN(init, 10, () => ({})).state;
    assert.equal(settled.grounded, true);

    const jumpRes = stepN(settled, 1, () => ({ jumpPressed: true }));
    assert.ok(jumpRes.events.some((e) => e.type === 'jump'));
    assert.equal(jumpRes.state.grounded, false);

    // Attempt second jump in mid-air after coyote window expires
    const airRes = stepN(jumpRes.state, 8, (t) => ({ jumpPressed: t === 5 }));
    assert.equal(airRes.events.filter((e) => e.type === 'jump').length, 0);
  });

  it('enforces server-side dash cooldown and denies dash spam', () => {
    const init = createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0);
    const settled = stepN(init, 10, () => ({})).state;

    const first = stepN(settled, 2, (t) => ({ moveY: 1, dashPressed: t === 1 }));
    assert.equal(first.events.filter((e) => e.type === 'dash').length, 1);
    assert.ok(first.state.dashCooldownTicks >= SIMULATION_CONFIG.dashCooldownTicks - 3);

    // Spam dash during cooldown
    const spam = stepN(first.state, 40, (t) => ({ moveY: 1, dashPressed: t % 2 === 0 }));
    assert.equal(spam.events.filter((e) => e.type === 'dash').length, 0);
  });

  it('keeps players frozen during countdown phase', () => {
    const init = createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0);
    const frozenRes = stepN(init, 15, () => ({ moveY: 1, jumpPressed: true, dashPressed: true }), true);
    assert.equal(frozenRes.state.position.x, init.position.x);
    assert.equal(frozenRes.state.position.z, init.position.z);
    assert.equal(frozenRes.events.length, 0);
  });

  it('respawns player cleanly at start after falling below kill plane', () => {
    const init = createInitialMovementState({ x: 0, y: -10, z: 20 }, 0);
    const res = stepN(init, SIMULATION_CONFIG.respawnDelayTicks + 5, () => ({}));
    assert.ok(res.events.some((e) => e.type === 'respawn'));
    assert.ok(res.state.position.y > FIRST_LIGHT_V1.killY);
    assert.equal(res.state.position.z, FIRST_LIGHT_V1.spawnPoints[0].z);
  });

  it('produces bit-identical positions for deterministic same-input replays', () => {
    const inputs = (t: number): Partial<NormalizedInput> => ({
      moveX: t % 20 < 10 ? 0.5 : -0.3,
      moveY: 1,
      jumpPressed: t === 15 || t === 65,
      dashPressed: t === 22,
    });
    const runA = stepN(createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0), 120, inputs);
    const runB = stepN(createInitialMovementState({ x: 0, y: 1.0, z: 0 }, 0), 120, inputs);
    assert.deepEqual(runA.state.position, runB.state.position);
    assert.deepEqual(runA.state.velocity, runB.state.velocity);
    assert.equal(runA.state.dashCooldownTicks, runB.state.dashCooldownTicks);
  });

  it('rejects skipping directly to finish trigger without mandatory checkpoints', () => {
    assert.ok(FIRST_LIGHT_V1.finishTrigger);
    const f = FIRST_LIGHT_V1.finishTrigger;
    const spoofedStart = createInitialMovementState({ x: f.position.x, y: f.position.y - 0.5, z: f.position.z }, 0);
    const res = stepN(spoofedStart, 5, () => ({}));
    assert.equal(res.state.finished, false);
    assert.equal(res.events.filter((e) => e.type === 'finish').length, 0);
  });
});
