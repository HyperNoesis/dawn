import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateCourseManifest, withChecksum } from '../src/shared/courseManifest';
import { generateDailyRiftManifest } from '../src/shared/courses/dailyRift';
import { FIRST_LIGHT_V1, PLAZA_HUB_V1 } from '../src/shared/courses/firstLight';
import { computePairwiseRatings } from '../src/shared/rating';

describe('Course Manifest Validation & Daily Rift Determinism', () => {
  it('validates official FIRST LIGHT v1 course manifest and checksum', () => {
    const res = validateCourseManifest(FIRST_LIGHT_V1, { requireFinish: true });
    assert.equal(res.valid, true, `Errors: ${res.errors.join(', ')}`);
  });

  it('validates THE PLAZA hub manifest without requiring finish trigger', () => {
    const res = validateCourseManifest(PLAZA_HUB_V1, { requireFinish: false });
    assert.equal(res.valid, true, `Errors: ${res.errors.join(', ')}`);
  });

  it('detects tampered manifest checksum', () => {
    const tampered = { ...FIRST_LIGHT_V1, checksum: 'deadbeef' };
    const res = validateCourseManifest(tampered, { requireFinish: true });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.toLowerCase().includes('checksum')));
  });

  it('detects unreachable required route nodes', () => {
    const broken = withChecksum({
      ...FIRST_LIGHT_V1,
      routeGraph: [
        { id: 'start', nextIds: ['cp_1'], required: true },
        { id: 'cp_1', nextIds: [], required: true },
        { id: 'finish', nextIds: [], required: true },
      ],
    });
    const res = validateCourseManifest(broken, { requireFinish: true });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.toLowerCase().includes('unreachable')));
  });

  it('generates identical Daily Rift manifest for identical UTC dateKey', () => {
    const a = generateDailyRiftManifest('2026-12-22');
    const b = generateDailyRiftManifest('2026-12-22');
    const c = generateDailyRiftManifest('2026-12-23');
    assert.equal(a.checksum, b.checksum);
    assert.notEqual(a.checksum, c.checksum);
    assert.equal(validateCourseManifest(a, { requireFinish: true }).valid, true);
  });
});

describe('Pairwise Elo Rating Formula', () => {
  it('awards positive delta to winner and negative to loser using provisional K=32', () => {
    const updates = computePairwiseRatings([
      {
        userId: 'a',
        rating: 1000,
        rankedMatchesPlayed: 0,
        status: 'finished',
        finishTick: 900,
        lastCheckpointOrder: 2,
        lastCheckpointSplitMs: 22000,
      },
      {
        userId: 'b',
        rating: 1000,
        rankedMatchesPlayed: 0,
        status: 'finished',
        finishTick: 1020,
        lastCheckpointOrder: 2,
        lastCheckpointSplitMs: 25000,
      },
    ]);
    const a = updates.find((u) => u.userId === 'a')!;
    const b = updates.find((u) => u.userId === 'b')!;
    assert.equal(a.placement, 1);
    assert.equal(b.placement, 2);
    assert.equal(a.kFactor, 32);
    assert.equal(a.ratingDelta, 16);
    assert.equal(b.ratingDelta, -16);
  });

  it('uses lower K=20 after first 10 ranked matches', () => {
    const updates = computePairwiseRatings([
      {
        userId: 'vet1',
        rating: 1200,
        rankedMatchesPlayed: 15,
        status: 'finished',
        finishTick: 800,
        lastCheckpointOrder: 2,
        lastCheckpointSplitMs: 20000,
      },
      {
        userId: 'vet2',
        rating: 1200,
        rankedMatchesPlayed: 15,
        status: 'finished',
        finishTick: 850,
        lastCheckpointOrder: 2,
        lastCheckpointSplitMs: 21000,
      },
    ]);
    assert.equal(updates[0].kFactor, 20);
    assert.equal(updates[0].ratingDelta, 10);
    assert.equal(updates[1].ratingDelta, -10);
  });

  it('orders DNF players after finishers by highest checkpoint reached', () => {
    const updates = computePairwiseRatings([
      {
        userId: 'fin',
        rating: 1000,
        rankedMatchesPlayed: 0,
        status: 'finished',
        finishTick: 1100,
        lastCheckpointOrder: 2,
        lastCheckpointSplitMs: 28000,
      },
      {
        userId: 'dnf_cp0',
        rating: 1000,
        rankedMatchesPlayed: 0,
        status: 'dnf',
        finishTick: null,
        lastCheckpointOrder: 0,
        lastCheckpointSplitMs: 0,
      },
      {
        userId: 'dnf_cp1',
        rating: 1000,
        rankedMatchesPlayed: 0,
        status: 'dnf',
        finishTick: null,
        lastCheckpointOrder: 1,
        lastCheckpointSplitMs: 14000,
      },
    ]);
    assert.equal(updates[0].userId, 'fin');
    assert.equal(updates[1].userId, 'dnf_cp1');
    assert.equal(updates[2].userId, 'dnf_cp0');
  });
});
