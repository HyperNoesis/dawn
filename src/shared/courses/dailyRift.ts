import { withChecksum, type CourseManifest } from '../courseManifest';
import { RULES_VERSION } from './firstLight';

/** Deterministic PRNG (Mulberry32) so every player gets the exact same Daily Rift for a UTC dateKey. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dateKeyToSeed(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function getTodayUtcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Generates an immutable, deterministic Daily Rift course for a given UTC dateKey.
 * Guarantees fair jump spacing, safe path reachability, and identical layout for every player.
 */
export function generateDailyRiftManifest(dateKey: string): CourseManifest {
  const seed = dateKeyToSeed(dateKey);
  const rng = mulberry32(seed);
  const sideFlip = rng() > 0.5 ? 1 : -1;
  const gatePeriod = 120 + Math.floor(rng() * 45);
  const liftAmp = 1.6 + rng() * 1.1;
  const driftX = (rng() * 3.5 + 2.5) * sideFlip;

  return withChecksum({
    mapId: `daily_rift_${dateKey.replace(/-/g, '')}`,
    version: 1,
    title: `Daily Rift · ${dateKey}`,
    subtitle: 'Seeded skyway sprint refreshed daily at 00:00 UTC.',
    theme: 'daily_skyway',
    rulesVersion: RULES_VERSION,
    timeLimitMs: 120_000,
    bounds: {
      min: { x: -35, y: -15, z: -15 },
      max: { x: 35, y: 35, z: 135 },
    },
    killY: -6,
    spawnYaw: 0,
    spawnPoints: [
      { x: -3, y: 1.1, z: 0 },
      { x: 0, y: 1.1, z: 0 },
      { x: 3, y: 1.1, z: 0 },
    ],
    collision: [
      { id: 'd_start', kind: 'box', position: { x: 0, y: 0, z: 0 }, size: { x: 14, y: 2, z: 9 }, role: 'deck' },
      { id: 'd_step_1', kind: 'box', position: { x: sideFlip * 2.2, y: 0.4, z: 9.2 }, size: { x: 6, y: 1.5, z: 5.5 }, role: 'safe' },
      { id: 'd_step_2', kind: 'box', position: { x: -sideFlip * 2.2, y: 1.1, z: 16.5 }, size: { x: 6, y: 1.5, z: 5.5 }, role: 'safe' },
      { id: 'd_short_1', kind: 'box', position: { x: 0, y: 1.0, z: 22.8 }, size: { x: 3.0, y: 1.1, z: 3.8 }, role: 'shortcut' },
      { id: 'd_bridge_safe', kind: 'box', position: { x: driftX * 1.4, y: 1.2, z: 26 }, size: { x: 4.8, y: 1.4, z: 11 }, role: 'safe' },
      { id: 'd_cp1', kind: 'box', position: { x: 0, y: 1.4, z: 36 }, size: { x: 13, y: 2, z: 7 }, role: 'deck' },

      // Section 2: Moving transverse bridge + ramp
      {
        id: 'd_slide_lift',
        kind: 'box',
        position: { x: 0, y: 2.0, z: 45 },
        size: { x: 6.2, y: 1.2, z: 5.5 },
        role: 'trim',
        moving: { axis: 'x', amplitude: 3.5, periodTicks: 140, phaseOffset: sideFlip > 0 ? 0 : Math.PI },
      },
      { id: 'd_mid_deck', kind: 'box', position: { x: 0, y: 2.0, z: 54 }, size: { x: 10, y: 1.8, z: 6.5 }, role: 'deck' },
      { id: 'd_ramp_up', kind: 'ramp', position: { x: 0, y: 3.2, z: 62 }, size: { x: 7.5, y: 2.4, z: 8 }, role: 'safe', rampAxis: '+z' },
      { id: 'd_gate_deck', kind: 'box', position: { x: 0, y: 4.0, z: 70.5 }, size: { x: 11, y: 1.8, z: 7 }, role: 'deck' },
      { id: 'd_cp2', kind: 'box', position: { x: 0, y: 4.0, z: 78.5 }, size: { x: 12, y: 1.8, z: 6 }, role: 'deck' },

      // Final vertical lift & dash option
      {
        id: 'd_vert_lift',
        kind: 'box',
        position: { x: -sideFlip * 2, y: 5.4, z: 86 },
        size: { x: 6, y: 1.2, z: 5.5 },
        role: 'trim',
        moving: { axis: 'y', amplitude: liftAmp, periodTicks: 135, phaseOffset: 0.4 },
      },
      { id: 'd_dash_short', kind: 'box', position: { x: sideFlip * 4.2, y: 5.6, z: 88.5 }, size: { x: 2.8, y: 1.0, z: 4.5 }, role: 'shortcut' },
      { id: 'd_upper_safe', kind: 'box', position: { x: -sideFlip * 2.5, y: 6.4, z: 95 }, size: { x: 6.2, y: 1.4, z: 5.5 }, role: 'safe' },
      { id: 'd_finish', kind: 'box', position: { x: 0, y: 6.4, z: 105 }, size: { x: 14, y: 2, z: 9 }, role: 'deck' },
      { id: 'd_apron', kind: 'box', position: { x: 0, y: 6.4, z: 114 }, size: { x: 14, y: 2, z: 8 }, role: 'apron' },
    ],
    checkpoints: [
      {
        id: 'd_cp_1',
        order: 1,
        label: 'Crosswind',
        trigger: { id: 'd_cp_1_t', position: { x: 0, y: 4.4, z: 36 }, size: { x: 13, y: 5, z: 5 } },
        respawnPoint: { x: 0, y: 3.1, z: 35 },
        respawnYaw: 0,
      },
      {
        id: 'd_cp_2',
        order: 2,
        label: 'Sky Gate',
        trigger: { id: 'd_cp_2_t', position: { x: 0, y: 7.0, z: 78.5 }, size: { x: 12, y: 5, z: 5 } },
        respawnPoint: { x: 0, y: 5.7, z: 77.5 },
        respawnYaw: 0,
      },
    ],
    routeGraph: [
      { id: 'start', nextIds: ['d_cp_1'], required: true },
      { id: 'd_cp_1', nextIds: ['d_cp_2'], required: true },
      { id: 'd_cp_2', nextIds: ['finish'], required: true },
      { id: 'finish', nextIds: [], required: true },
    ],
    hazards: [
      {
        id: 'd_gate_1',
        label: 'Sky Gate',
        type: 'timing_gate',
        position: { x: 0, y: 6.4, z: 71 },
        size: { x: 10.6, y: 3.4, z: 0.9 },
        periodTicks: gatePeriod,
        closedDurationTicks: 48,
        warningDurationTicks: 28,
        phaseOffset: Math.floor(rng() * 40),
      },
    ],
    finishTrigger: {
      id: 'd_finish_gate',
      position: { x: 0, y: 9.6, z: 106.5 },
      size: { x: 12.5, y: 5, z: 3.0 },
    },
    moderationStatus: 'official',
  });
}
