import { withChecksum, type CourseManifest } from '../courseManifest';
import { RULES_VERSION } from './firstLight';

/**
 * SOLARIS LOOP (v1)
 * Sunlit coastal promenade circuit — 3-lap sweeping rectangular oval with wide drift corners,
 * boost strips, and terracotta viaduct arches.
 */
export const SOLARIS_LOOP_V1: CourseManifest = withChecksum({
  mapId: 'solaris_loop',
  version: 1,
  title: 'Solaris Loop',
  subtitle: 'Sunlit coastal arcade circuit · 3 laps with wide drift hairpins and boost lanes.',
  category: 'circuit',
  difficulty: 'Intro',
  theme: 'circuit_solaris',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 240_000,
  lapsTotal: 3,
  bounds: { min: { x: -75, y: -10, z: -30 }, max: { x: 75, y: 25, z: 125 } },
  killY: -5,
  spawnYaw: 0,
  spawnPoints: [
    { x: -3.5, y: 1.0, z: 0 },
    { x: 0, y: 1.0, z: 0 },
    { x: 3.5, y: 1.0, z: 0 },
    { x: -3.5, y: 1.0, z: -4 },
    { x: 0, y: 1.0, z: -4 },
    { x: 3.5, y: 1.0, z: -4 },
  ],
  collision: [
    // Continuous road surface (loop layout around central garden island)
    { id: 'sl_main_s', kind: 'box', position: { x: 0, y: -0.6, z: 45 }, size: { x: 20, y: 1.2, z: 112 }, role: 'road' },
    { id: 'sl_boost_1', kind: 'box', position: { x: 0, y: -0.52, z: 32 }, size: { x: 7, y: 1.2, z: 10 }, role: 'boost', boostPower: 26 },
    { id: 'sl_top_turn', kind: 'box', position: { x: 26, y: -0.6, z: 95 }, size: { x: 72, y: 1.2, z: 22 }, role: 'road' },
    { id: 'sl_back_s', kind: 'box', position: { x: 52, y: -0.6, z: 45 }, size: { x: 20, y: 1.2, z: 112 }, role: 'road' },
    { id: 'sl_boost_2', kind: 'box', position: { x: 52, y: -0.52, z: 58 }, size: { x: 7, y: 1.2, z: 10 }, role: 'boost', boostPower: 27 },
    { id: 'sl_bot_turn', kind: 'box', position: { x: 26, y: -0.6, z: -5 }, size: { x: 72, y: 1.2, z: 22 }, role: 'road' },

    // Outer guard curbs
    { id: 'sl_curb_w', kind: 'box', position: { x: -10.6, y: 0.6, z: 45 }, size: { x: 1.2, y: 1.5, z: 120 }, role: 'curb' },
    { id: 'sl_curb_e', kind: 'box', position: { x: 62.6, y: 0.6, z: 45 }, size: { x: 1.2, y: 1.5, z: 120 }, role: 'curb' },
    { id: 'sl_curb_n', kind: 'box', position: { x: 26, y: 0.6, z: 106.6 }, size: { x: 74, y: 1.5, z: 1.2 }, role: 'curb' },
    { id: 'sl_curb_s', kind: 'box', position: { x: 26, y: 0.6, z: -16.6 }, size: { x: 74, y: 1.5, z: 1.2 }, role: 'curb' },

    // Inner plaza island curbs + centerpiece garden
    { id: 'sl_in_curb', kind: 'box', position: { x: 26, y: 0.5, z: 45 }, size: { x: 30, y: 1.2, z: 76 }, role: 'plaza_stone' },
    { id: 'sl_tree_1', kind: 'decor', position: { x: 26, y: 1.1, z: 25 }, size: { x: 4, y: 7, z: 4 }, role: 'decor_tree' },
    { id: 'sl_tree_2', kind: 'decor', position: { x: 26, y: 1.1, z: 65 }, size: { x: 4, y: 7, z: 4 }, role: 'decor_tree' },
    { id: 'sl_arch_start', kind: 'decor', position: { x: 0, y: 1.0, z: 14 }, size: { x: 18, y: 8.5, z: 2 }, role: 'decor_arch' },
  ],
  checkpoints: [
    {
      id: 'sl_cp1',
      order: 1,
      label: 'North Sweeper',
      trigger: { id: 'sl_cp1_t', position: { x: 26, y: 2.5, z: 95 }, size: { x: 6, y: 5, z: 22 } },
      respawnPoint: { x: 26, y: 1.0, z: 95 },
      respawnYaw: Math.PI / 2,
    },
    {
      id: 'sl_cp2',
      order: 2,
      label: 'Backstretch',
      trigger: { id: 'sl_cp2_t', position: { x: 52, y: 2.5, z: 40 }, size: { x: 20, y: 5, z: 6 } },
      respawnPoint: { x: 52, y: 1.0, z: 40 },
      respawnYaw: Math.PI,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['sl_cp1'], required: true },
    { id: 'sl_cp1', nextIds: ['sl_cp2'], required: true },
    { id: 'sl_cp2', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [],
  finishTrigger: { id: 'sl_fin', position: { x: 0, y: 2.5, z: 14 }, size: { x: 20, y: 5, z: 4 } },
  moderationStatus: 'official',
});

/**
 * HARBOR SWITCHBACK (v1)
 * Twilight navy & turquoise elevated dockyard circuit with jump ramp and double boost lanes.
 */
export const HARBOR_SWITCHBACK_V1: CourseManifest = withChecksum({
  mapId: 'harbor_switchback',
  version: 1,
  title: 'Harbor Switchback',
  subtitle: 'Technical twilight dockyard circuit · 3 laps with jump ramp and fast straight.',
  category: 'circuit',
  difficulty: 'Technical',
  theme: 'circuit_harbor',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 260_000,
  lapsTotal: 3,
  bounds: { min: { x: -85, y: -10, z: -30 }, max: { x: 85, y: 28, z: 135 } },
  killY: -5,
  spawnYaw: 0,
  spawnPoints: [
    { x: -3.5, y: 1.0, z: 0 },
    { x: 0, y: 1.0, z: 0 },
    { x: 3.5, y: 1.0, z: 0 },
    { x: 0, y: 1.0, z: -4 },
  ],
  collision: [
    { id: 'hs_straight', kind: 'box', position: { x: 0, y: -0.6, z: 48 }, size: { x: 18, y: 1.2, z: 118 }, role: 'road' },
    { id: 'hs_ramp_1', kind: 'ramp', position: { x: 0, y: 0.9, z: 42 }, size: { x: 12, y: 1.8, z: 10 }, role: 'trim', rampAxis: '+z' },
    { id: 'hs_top', kind: 'box', position: { x: 32, y: -0.6, z: 100 }, size: { x: 82, y: 1.2, z: 20 }, role: 'road' },
    { id: 'hs_boost_1', kind: 'box', position: { x: 30, y: -0.52, z: 100 }, size: { x: 12, y: 1.2, z: 7 }, role: 'boost', boostPower: 28 },
    { id: 'hs_east', kind: 'box', position: { x: 64, y: -0.6, z: 48 }, size: { x: 18, y: 1.2, z: 118 }, role: 'road' },
    { id: 'hs_boost_2', kind: 'box', position: { x: 64, y: -0.52, z: 45 }, size: { x: 7, y: 1.2, z: 12 }, role: 'boost', boostPower: 28 },
    { id: 'hs_bot', kind: 'box', position: { x: 32, y: -0.6, z: -4 }, size: { x: 82, y: 1.2, z: 20 }, role: 'road' },

    { id: 'hs_cw', kind: 'box', position: { x: -9.6, y: 0.6, z: 48 }, size: { x: 1.2, y: 1.5, z: 124 }, role: 'curb' },
    { id: 'hs_ce', kind: 'box', position: { x: 73.6, y: 0.6, z: 48 }, size: { x: 1.2, y: 1.5, z: 124 }, role: 'curb' },
    { id: 'hs_cn', kind: 'box', position: { x: 32, y: 0.6, z: 110.6 }, size: { x: 84, y: 1.5, z: 1.2 }, role: 'curb' },
    { id: 'hs_cs', kind: 'box', position: { x: 32, y: 0.6, z: -14.6 }, size: { x: 84, y: 1.5, z: 1.2 }, role: 'curb' },
    { id: 'hs_island', kind: 'box', position: { x: 32, y: 0.5, z: 48 }, size: { x: 40, y: 1.4, z: 78 }, role: 'deck' },
    { id: 'hs_arch', kind: 'decor', position: { x: 0, y: 1.0, z: 14 }, size: { x: 17, y: 8.5, z: 2 }, role: 'decor_arch' },
  ],
  checkpoints: [
    {
      id: 'hs_cp1',
      order: 1,
      label: 'Quay Crest',
      trigger: { id: 'hs_cp1_t', position: { x: 32, y: 2.5, z: 100 }, size: { x: 6, y: 5, z: 20 } },
      respawnPoint: { x: 32, y: 1.0, z: 100 },
      respawnYaw: Math.PI / 2,
    },
    {
      id: 'hs_cp2',
      order: 2,
      label: 'Pier Return',
      trigger: { id: 'hs_cp2_t', position: { x: 64, y: 2.5, z: 36 }, size: { x: 18, y: 5, z: 6 } },
      respawnPoint: { x: 64, y: 1.0, z: 36 },
      respawnYaw: Math.PI,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['hs_cp1'], required: true },
    { id: 'hs_cp1', nextIds: ['hs_cp2'], required: true },
    { id: 'hs_cp2', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [],
  finishTrigger: { id: 'hs_fin', position: { x: 0, y: 2.5, z: 14 }, size: { x: 18, y: 5, z: 4 } },
  moderationStatus: 'official',
});
