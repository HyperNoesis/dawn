import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createInitialVehicleExtra,
  stepCircuitVehicle,
} from '../src/shared/circuitPhysics';
import { validateCourseManifest, withChecksum, type CourseManifest } from '../src/shared/courseManifest';
import { HARBOR_SWITCHBACK_V1, SOLARIS_LOOP_V1 } from '../src/shared/courses/circuitTracks';
import { FIRST_LIGHT_V1, RULES_VERSION } from '../src/shared/courses/firstLight';
import { AZURE_SPIRE_V1, TERRACOTTA_CANOPY_V1 } from '../src/shared/courses/officialCourses';
import { JADE_SANCTUARY_V1 } from '../src/shared/courses/theUnknown';
import {
  createInitialMovementState,
  getFlowTier,
  stepMovement,
  type NormalizedInput,
} from '../src/shared/movementCore';
import { DistrictStore, OFFICIAL_COURSES } from '../src/server/persistence/districtStore';

function makeInput(overrides: Partial<NormalizedInput> & { seq: number }): NormalizedInput {
  return {
    moveX: 0,
    moveY: 0,
    cameraYaw: 0,
    jumpPressed: false,
    dashPressed: false,
    slidePressed: false,
    ...overrides,
  };
}

function makeSandboxCourse(collision: CourseManifest['collision']): CourseManifest {
  return withChecksum({
    mapId: 'sandbox_test',
    version: 1,
    title: 'Sandbox Test',
    subtitle: 'Minimal physics test fixture',
    theme: 'heights_first_light',
    rulesVersion: RULES_VERSION,
    timeLimitMs: 60_000,
    bounds: { min: { x: -40, y: -20, z: -20 }, max: { x: 40, y: 30, z: 80 } },
    killY: -8,
    spawnPoints: [{ x: 0, y: 1.0, z: 0 }],
    spawnYaw: 0,
    collision,
    checkpoints: [],
    routeGraph: [],
    hazards: [],
    finishTrigger: { id: 'fin', position: { x: 0, y: 2, z: 50 }, size: { x: 6, y: 4, z: 4 } },
  });
}

describe('Upgraded Movement Core & Flow System', () => {
  it('validates all 6 official courses cleanly', () => {
    const courses = [
      FIRST_LIGHT_V1,
      TERRACOTTA_CANOPY_V1,
      AZURE_SPIRE_V1,
      SOLARIS_LOOP_V1,
      HARBOR_SWITCHBACK_V1,
      JADE_SANCTUARY_V1,
    ];
    for (const course of courses) {
      const result = validateCourseManifest(course, { requireFinish: true });
      assert.equal(
        result.valid,
        true,
        `${course.mapId} failed validation: ${result.errors.join('; ')}`
      );
    }
  });

  it('triggers Slide burst, Slide-Jump momentum carry, and builds Flow tiers', () => {
    const course = makeSandboxCourse([
      { id: 'floor', kind: 'box', position: { x: 0, y: -0.5, z: 20 }, size: { x: 20, y: 1, z: 60 }, role: 'deck' },
    ]);
    let state = createInitialMovementState({ x: 0, y: 0.05, z: 0 }, 0);

    // Settle onto floor while moving forward
    for (let t = 1; t <= 6; t++) {
      state = stepMovement(state, makeInput({ seq: t, moveY: 1 }), course, t, 1, false).nextState;
    }
    assert.equal(state.grounded, true);

    // Engage Slide
    const slideStep = stepMovement(
      state,
      makeInput({ seq: 7, moveY: 1, slidePressed: true }),
      course,
      7,
      1,
      false
    );
    assert.ok(slideStep.events.some((e) => e.type === 'slide'));
    assert.ok(slideStep.nextState.slideActiveTicks > 0);
    assert.ok(slideStep.nextState.velocity.z > 8.0, `expected slide burst speed, got ${slideStep.nextState.velocity.z}`);
    assert.ok(slideStep.nextState.flowScore >= 10);

    // Slide-Jump immediately carries extra momentum and Flow
    const jumpStep = stepMovement(
      slideStep.nextState,
      makeInput({ seq: 8, moveY: 1, jumpPressed: true, slidePressed: true }),
      course,
      8,
      1,
      false
    );
    assert.ok(jumpStep.events.some((e) => e.type === 'jump'));
    // jumpImpulse * 1.06 (10.07) - one tick of gravity (0.8) = ~9.27 (regular jump is ~8.70)
    assert.ok(
      jumpStep.nextState.velocity.y > 9.0,
      `slide-jump should exceed regular post-gravity impulse, got ${jumpStep.nextState.velocity.y}`
    );
    assert.ok(jumpStep.nextState.flowScore >= 22);

    assert.equal(getFlowTier(0), 0);
    assert.equal(getFlowTier(25), 1);
    assert.equal(getFlowTier(50), 2);
    assert.equal(getFlowTier(80), 3);
  });

  it('engages Wall-Run on wallrun surfaces and executes Wall-Jump kick', () => {
    const course = makeSandboxCourse([
      { id: 'floor', kind: 'box', position: { x: 0, y: -0.5, z: 2 }, size: { x: 10, y: 1, z: 10 }, role: 'deck' },
      { id: 'wr', kind: 'box', position: { x: 1.4, y: 3.0, z: 14 }, size: { x: 0.8, y: 6, z: 24 }, role: 'wallrun' },
    ]);
    let state = createInitialMovementState({ x: 0.65, y: 2.2, z: 6 }, 0);
    state.velocity = { x: 3.2, y: 0.5, z: 5.5 };
    state.grounded = false;

    let wallRunStarted = false;
    let tick = 1;
    for (; tick <= 12; tick++) {
      const res = stepMovement(state, makeInput({ seq: tick, moveX: 0.5, moveY: 1 }), course, tick, 1, false);
      state = res.nextState;
      if (res.events.some((e) => e.type === 'wall_run_start')) {
        wallRunStarted = true;
        break;
      }
    }
    assert.equal(wallRunStarted, true, 'expected wall_run_start event');
    assert.notEqual(state.wallRunSide, 0);

    const wj = stepMovement(state, makeInput({ seq: tick + 1, moveY: 1, jumpPressed: true }), course, tick + 1, 1, false);
    assert.ok(wj.events.some((e) => e.type === 'wall_jump'));
    assert.equal(wj.nextState.wallRunSide, 0);
    // wallJumpUpImpulse (9.0) - one tick of gravity (0.8) = 8.2
    assert.ok(wj.nextState.velocity.y >= 8.0, `expected wall-jump velocity.y >= 8.0, got ${wj.nextState.velocity.y}`);
    assert.ok(wj.nextState.velocity.x < 0, 'wall jump should kick away from right wall');
  });

  it('triggers Boost Pad surge and automatic Ledge Vault', () => {
    const course = makeSandboxCourse([
      { id: 'start', kind: 'box', position: { x: 0, y: -0.5, z: 0 }, size: { x: 10, y: 1, z: 10 }, role: 'deck' },
      { id: 'boost', kind: 'box', position: { x: 0, y: -0.5, z: 8 }, size: { x: 6, y: 1, z: 6 }, role: 'boost', boostPower: 13.5 },
      { id: 'ledge', kind: 'box', position: { x: 0, y: 0.85, z: 22 }, size: { x: 6, y: 1.7, z: 4 }, role: 'safe' },
    ]);

    let state = createInitialMovementState({ x: 0, y: 0.05, z: 7.5 }, 0);
    let boosted = false;
    for (let t = 1; t <= 8; t++) {
      const res = stepMovement(state, makeInput({ seq: t, moveY: 1 }), course, t, 1, false);
      state = res.nextState;
      if (res.events.some((e) => e.type === 'boost')) boosted = true;
    }
    assert.equal(boosted, true, 'expected boost event on boost pad');
    assert.ok(state.speedBoostTicks > 0);
    assert.ok(state.velocity.z > 9.0);

    // Ledge vault: airborne near the top lip of a platform moving forward
    let vaultState = createInitialMovementState({ x: 0, y: 1.05, z: 19.65 }, 0);
    vaultState.grounded = false;
    vaultState.velocity = { x: 0, y: 0.5, z: 5.5 };
    const vaultRes = stepMovement(vaultState, makeInput({ seq: 20, moveY: 1 }), course, 20, 1, false);
    assert.ok(vaultRes.events.some((e) => e.type === 'vault'), 'expected vault event at platform lip');
    assert.ok(vaultRes.nextState.position.y >= 1.7);
  });

  it('keeps co-op bridges uncollidable until their required switch ID is unlocked', () => {
    const course = makeSandboxCourse([
      {
        id: 'bridge',
        kind: 'box',
        position: { x: 0, y: -0.5, z: 0 },
        size: { x: 8, y: 1, z: 8 },
        role: 'bridge_coop',
        requiresSwitchId: 'sw_alpha',
      },
    ]);

    // Locked bridge -> player falls below y = 0
    let locked = createInitialMovementState({ x: 0, y: 0.05, z: 0 }, 0);
    for (let t = 1; t <= 12; t++) {
      locked = stepMovement(locked, makeInput({ seq: t }), course, t, 1, false, undefined, new Set()).nextState;
    }
    assert.ok(locked.position.y < -0.5, 'player should fall through locked co-op bridge');

    // Unlocked bridge -> solid surface at y = 0
    let unlocked = createInitialMovementState({ x: 0, y: 0.05, z: 0 }, 0);
    for (let t = 1; t <= 12; t++) {
      unlocked = stepMovement(
        unlocked,
        makeInput({ seq: t }),
        course,
        t,
        1,
        false,
        undefined,
        new Set(['sw_alpha'])
      ).nextState;
    }
    assert.equal(unlocked.grounded, true);
    assert.equal(Math.abs(unlocked.position.y), 0);
  });
});

describe('The Circuit Vehicle Physics', () => {
  it('accelerates, steers, charges drift mini-turbo, boosts, deflects on curbs, and finishes 3 laps', () => {
    const track = withChecksum({
      mapId: 'mini_circuit',
      version: 1,
      title: 'Mini Circuit',
      subtitle: 'Test oval',
      category: 'circuit',
      theme: 'circuit_solaris',
      rulesVersion: RULES_VERSION,
      timeLimitMs: 120_000,
      lapsTotal: 3,
      bounds: { min: { x: -30, y: -10, z: -20 }, max: { x: 30, y: 20, z: 80 } },
      killY: -5,
      spawnPoints: [{ x: 0, y: 0.2, z: 0 }],
      spawnYaw: 0,
      collision: [
        { id: 'rd', kind: 'box', position: { x: 0, y: -0.5, z: 25 }, size: { x: 24, y: 1, z: 80 }, role: 'road' },
        { id: 'bp', kind: 'box', position: { x: 0, y: -0.45, z: 12 }, size: { x: 6, y: 1, z: 8 }, role: 'boost' },
        { id: 'cb', kind: 'box', position: { x: 6.5, y: 0.6, z: 25 }, size: { x: 1, y: 1.4, z: 60 }, role: 'curb' },
      ],
      checkpoints: [
        {
          id: 'cp1',
          order: 1,
          label: 'Mid Gate',
          trigger: { id: 'cp1t', position: { x: 0, y: 1, z: 20 }, size: { x: 16, y: 4, z: 6 } },
          respawnPoint: { x: 0, y: 0.5, z: 20 },
          respawnYaw: 0,
        },
      ],
      routeGraph: [],
      hazards: [],
      finishTrigger: { id: 'ft', position: { x: 0, y: 1, z: 40 }, size: { x: 16, y: 4, z: 6 } },
    });

    let state = createInitialMovementState({ x: 0, y: 0.05, z: 0 }, 0);
    let extra = createInitialVehicleExtra(0);
    let sawBoost = false;

    // Accelerate straight over boost pad
    for (let t = 1; t <= 40; t++) {
      const res = stepCircuitVehicle(state, extra, makeInput({ seq: t, moveY: 1 }), track, t, 1, false);
      state = res.nextState;
      extra = res.nextExtra;
      if (res.events.some((e) => e.type === 'boost')) sawBoost = true;
    }
    assert.ok(extra.speed > 14, `expected high vehicle speed, got ${extra.speed}`);
    assert.equal(sawBoost, true, 'expected boost pad trigger');

    // Engage drift and hold until mini-turbo threshold
    for (let t = 41; t <= 85; t++) {
      const res = stepCircuitVehicle(
        state,
        extra,
        makeInput({ seq: t, moveX: 0.8, moveY: 1, jumpPressed: true }),
        track,
        t,
        1,
        false
      );
      state = res.nextState;
      extra = res.nextExtra;
    }
    assert.equal(extra.drifting, true);
    assert.ok(extra.driftCharge >= 40, `expected drift charge >= 40, got ${extra.driftCharge}`);

    // Release drift -> mini-turbo boost
    const rel = stepCircuitVehicle(
      state,
      extra,
      makeInput({ seq: 86, moveY: 1, jumpPressed: false }),
      track,
      86,
      1,
      false
    );
    assert.equal(rel.nextExtra.drifting, false);
    assert.ok(rel.events.some((e) => e.type === 'boost'), 'expected mini-turbo boost on drift release');

    // Curb deflection check
    let curbState = createInitialMovementState({ x: 5.5, y: 0.05, z: 25 }, Math.PI / 2);
    let curbExtra = createInitialVehicleExtra(Math.PI / 2);
    curbExtra.speed = 12;
    const curbRes = stepCircuitVehicle(curbState, curbExtra, makeInput({ seq: 1, moveY: 1 }), track, 1, 1, false);
    assert.ok(curbRes.nextState.position.x <= 5.05, 'curb should deflect vehicle inward');
    assert.ok(curbRes.nextExtra.speed < 12.6, 'curb contact should scrub speed');

    // Simulate 3-lap completion progression
    let lapState = createInitialMovementState({ x: 0, y: 0.05, z: 20 }, 0);
    let lapExtra = createInitialVehicleExtra(0);
    for (let lap = 1; lap <= 3; lap++) {
      lapState.position = { x: 0, y: 0.05, z: 20 };
      const cpStep = stepCircuitVehicle(lapState, lapExtra, makeInput({ seq: lap * 2 - 1 }), track, lap * 100, 1, false);
      lapState = cpStep.nextState;
      lapExtra = cpStep.nextExtra;
      assert.equal(lapState.lastCheckpointOrder, 1);

      lapState.position = { x: 0, y: 0.05, z: 40 };
      const finStep = stepCircuitVehicle(lapState, lapExtra, makeInput({ seq: lap * 2 }), track, lap * 100 + 50, 1, false);
      lapState = finStep.nextState;
      lapExtra = finStep.nextExtra;
      if (lap < 3) {
        assert.equal(lapState.finished, false);
        assert.equal(lapExtra.lap, lap + 1);
        assert.equal(lapState.lastCheckpointOrder, 0);
      } else {
        assert.equal(lapState.finished, true);
        assert.ok(finStep.events.some((e) => e.type === 'finish'));
      }
    }
  });
});

describe('DistrictStore v2 Discovery, Favorites, Cosmetics & Infra Status', () => {
  it('registers all 6 official courses, supports discover filtering, favorites, vehiclePaint locking, and honest infra status', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genesis-store-v2-'));
    try {
      const store = new DistrictStore(tmpDir);
      assert.equal(OFFICIAL_COURSES.length, 6);

      const all = store.discoverCourses();
      assert.equal(all.length, 6);

      const circuitOnly = store.discoverCourses({ category: 'circuit' });
      assert.equal(circuitOnly.length, 2);
      assert.ok(circuitOnly.every((c) => c.category === 'circuit'));

      const unknownOnly = store.discoverCourses({ category: 'unknown' });
      assert.equal(unknownOnly.length, 1);
      assert.equal(unknownOnly[0].mapId, 'jade_sanctuary');

      const searchCanopy = store.discoverCourses({ query: 'terracotta' });
      assert.equal(searchCanopy.length, 1);
      assert.equal(searchCanopy[0].mapId, 'terracotta_canopy');

      const profile = store.getOrCreateDevProfile('pilot_v2');
      const fav1 = store.toggleFavoriteCourse(profile.userId, 'solaris_loop');
      assert.deepEqual(fav1.favoriteMapIds, ['solaris_loop']);
      const fav2 = store.toggleFavoriteCourse(profile.userId, 'solaris_loop');
      assert.deepEqual(fav2.favoriteMapIds, []);

      // Standard vehiclePaint unlocked at 0 XP
      const updatedOk = store.updateCosmetics(profile.userId, { vehiclePaint: '#1EA8A8' });
      assert.equal(updatedOk.cosmetics.vehiclePaint, '#1EA8A8');

      // Veteran vehiclePaint locked at 0 XP (600 XP required)
      assert.throws(() => {
        store.updateCosmetics(profile.userId, { vehiclePaint: '#E9B44C' });
      });

      const infra = store.getInfraStatus();
      assert.equal(typeof infra.persistence, 'string');
      assert.equal(typeof infra.ghostStorage, 'string');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
