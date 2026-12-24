import { withChecksum, type CourseManifest } from '../courseManifest';

export const RULES_VERSION = '1.1.0';

/**
 * FIRST LIGHT (v1)
 * Flagship launch course enhanced with terracotta framing, boost pad, wall-run flank,
 * and clean branching safe vs shortcut routes.
 */
export const FIRST_LIGHT_V1: CourseManifest = withChecksum({
  mapId: 'first_light',
  version: 1,
  title: 'First Light',
  subtitle: 'Suspended sunlit transit course with split routes, wall-run line, and dash finish.',
  category: 'rift_run',
  difficulty: 'Intro',
  theme: 'heights_first_light',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 120_000,
  bounds: { min: { x: -35, y: -15, z: -15 }, max: { x: 35, y: 35, z: 148 } },
  killY: -6,
  spawnYaw: 0,
  spawnPoints: [
    { x: -7, y: 1.1, z: 0 },
    { x: -5, y: 1.1, z: 0 },
    { x: -3, y: 1.1, z: 0 },
    { x: -1, y: 1.1, z: 0 },
    { x: 1, y: 1.1, z: 0 },
    { x: 3, y: 1.1, z: 0 },
    { x: 5, y: 1.1, z: 0 },
    { x: 7, y: 1.1, z: 0 },
  ],
  collision: [
    // Start Deck
    { id: 'start_deck', kind: 'box', position: { x: 0, y: 0, z: 1.5 }, size: { x: 20, y: 2, z: 11 }, role: 'deck' },
    { id: 'start_guard_l', kind: 'box', position: { x: -10.2, y: 1.4, z: 1.5 }, size: { x: 0.6, y: 1.2, z: 11 }, role: 'wall' },
    { id: 'start_guard_r', kind: 'box', position: { x: 10.2, y: 1.4, z: 1.5 }, size: { x: 0.6, y: 1.2, z: 11 }, role: 'wall' },
    { id: 'fl_tree_sl', kind: 'decor', position: { x: -8.5, y: 1.0, z: 3 }, size: { x: 2.2, y: 4.8, z: 2.2 }, role: 'decor_tree' },
    { id: 'fl_tree_sr', kind: 'decor', position: { x: 8.5, y: 1.0, z: 3 }, size: { x: 2.2, y: 4.8, z: 2.2 }, role: 'decor_tree' },

    // Warm-up + Boost pad
    { id: 'warmup_bridge', kind: 'box', position: { x: 0, y: 0, z: 11 }, size: { x: 9, y: 1.6, z: 5.5 }, role: 'boost', boostPower: 10.8 },
    { id: 'warmup_step', kind: 'box', position: { x: 0, y: 0.4, z: 18 }, size: { x: 10, y: 1.6, z: 5 }, role: 'safe' },
    { id: 'split_entry', kind: 'box', position: { x: 0, y: 0.8, z: 25.5 }, size: { x: 16, y: 1.8, z: 6.5 }, role: 'deck' },

    // Section 1: Safe wide arc vs narrow shortcut + wall-run panel!
    { id: 'split_safe_1', kind: 'box', position: { x: -10.5, y: 0.8, z: 33 }, size: { x: 5.5, y: 1.4, z: 11 }, role: 'safe' },
    { id: 'split_safe_2', kind: 'box', position: { x: -10.5, y: 1.2, z: 44.5 }, size: { x: 5.5, y: 1.4, z: 9.5 }, role: 'safe' },
    { id: 'split_safe_3', kind: 'box', position: { x: -6.5, y: 1.2, z: 52.5 }, size: { x: 7.5, y: 1.4, z: 5 }, role: 'safe' },

    { id: 'split_short_1', kind: 'box', position: { x: 3.5, y: 1.1, z: 32.5 }, size: { x: 2.8, y: 1.0, z: 3.8 }, role: 'shortcut' },
    { id: 'split_short_2', kind: 'box', position: { x: 5.0, y: 1.6, z: 39.2 }, size: { x: 2.6, y: 1.0, z: 3.8 }, role: 'shortcut' },
    { id: 'split_short_3', kind: 'box', position: { x: 3.0, y: 1.8, z: 46.0 }, size: { x: 2.8, y: 1.0, z: 3.8 }, role: 'shortcut' },
    // Optional fast wall-run rail beside shortcut
    { id: 'fl_wallrun_rail', kind: 'box', position: { x: 8.6, y: 3.4, z: 39.5 }, size: { x: 0.8, y: 4.0, z: 14 }, role: 'wallrun' },

    // Checkpoint 1 Deck
    { id: 'cp1_deck', kind: 'box', position: { x: 0, y: 1.2, z: 57 }, size: { x: 14, y: 2, z: 7 }, role: 'deck' },
    { id: 'fl_arch_1', kind: 'decor', position: { x: 0, y: 2.2, z: 57 }, size: { x: 12.5, y: 6.5, z: 1.5 }, role: 'decor_arch' },

    // Section 2: Prism Steps
    { id: 'prism_ramp', kind: 'ramp', position: { x: 0, y: 2.4, z: 64.5 }, size: { x: 8, y: 2.4, z: 8 }, role: 'safe', rampAxis: '+z' },
    { id: 'prism_step_1', kind: 'box', position: { x: -2.2, y: 3.2, z: 72 }, size: { x: 4.5, y: 1.4, z: 4.2 }, role: 'safe' },
    { id: 'prism_step_2', kind: 'box', position: { x: 2.2, y: 4.2, z: 77.5 }, size: { x: 4.5, y: 1.4, z: 4.2 }, role: 'safe' },
    { id: 'prism_step_3', kind: 'box', position: { x: 0, y: 5.0, z: 84.5 }, size: { x: 9, y: 1.6, z: 6.5 }, role: 'deck' },

    // Checkpoint 2: Lift Deck
    { id: 'cp2_deck', kind: 'box', position: { x: 0, y: 5.0, z: 92 }, size: { x: 12, y: 1.8, z: 6 }, role: 'deck' },
    {
      id: 'lift_platform_main',
      kind: 'box',
      position: { x: 0, y: 6.8, z: 99.5 },
      size: { x: 6.5, y: 1.2, z: 5.5 },
      role: 'trim',
      moving: { axis: 'y', amplitude: 1.9, periodTicks: 150, phaseOffset: 0 },
    },
    { id: 'lift_bypass_shortcut', kind: 'box', position: { x: 7.2, y: 6.2, z: 99.5 }, size: { x: 2.4, y: 1.0, z: 5.0 }, role: 'shortcut' },

    // Final Section: Last Light
    { id: 'upper_hub', kind: 'box', position: { x: 0, y: 8.2, z: 107 }, size: { x: 13, y: 1.8, z: 6 }, role: 'deck' },
    { id: 'last_safe_1', kind: 'box', position: { x: -7.5, y: 8.2, z: 113.5 }, size: { x: 4.5, y: 1.3, z: 8.5 }, role: 'safe' },
    { id: 'last_safe_2', kind: 'box', position: { x: -4.5, y: 8.2, z: 120.5 }, size: { x: 6.5, y: 1.3, z: 5 }, role: 'safe' },
    { id: 'last_dash_pad', kind: 'box', position: { x: 2.2, y: 8.4, z: 116.5 }, size: { x: 3.4, y: 1.1, z: 3.6 }, role: 'shortcut' },

    { id: 'finish_deck', kind: 'box', position: { x: 0, y: 8.2, z: 127 }, size: { x: 15, y: 2, z: 9 }, role: 'deck' },
    { id: 'results_apron', kind: 'box', position: { x: 0, y: 8.2, z: 136 }, size: { x: 16, y: 2, z: 9 }, role: 'apron' },
  ],
  checkpoints: [
    {
      id: 'cp_1',
      order: 1,
      label: 'The Split',
      trigger: { id: 'cp_1_trig', position: { x: 0, y: 4.2, z: 57 }, size: { x: 14, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 2.8, z: 56 },
      respawnYaw: 0,
    },
    {
      id: 'cp_2',
      order: 2,
      label: 'Lift Deck',
      trigger: { id: 'cp_2_trig', position: { x: 0, y: 8.0, z: 92 }, size: { x: 12, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 6.6, z: 91 },
      respawnYaw: 0,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['safe_split', 'short_split'], required: true },
    { id: 'safe_split', nextIds: ['cp_1'], required: false },
    { id: 'short_split', nextIds: ['cp_1'], required: false },
    { id: 'cp_1', nextIds: ['prism_steps'], required: true },
    { id: 'prism_steps', nextIds: ['cp_2'], required: true },
    { id: 'cp_2', nextIds: ['lift_section'], required: true },
    { id: 'lift_section', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [
    {
      id: 'prism_gate_1',
      label: 'Prism Gate',
      type: 'timing_gate',
      position: { x: 0, y: 7.4, z: 85.2 },
      size: { x: 8.6, y: 3.4, z: 0.9 },
      periodTicks: 150,
      closedDurationTicks: 54,
      warningDurationTicks: 30,
      phaseOffset: 0,
    },
  ],
  finishTrigger: {
    id: 'finish_gate',
    position: { x: 0, y: 11.4, z: 128.5 },
    size: { x: 13.5, y: 5, z: 3.2 },
  },
  moderationStatus: 'official',
});

/**
 * THE PLAZA (12-player Social Hub)
 * Sunlit architectural garden metropolis plaza with 5 activity portals connecting
 * Rift Run, Practice, Daily Rift, The Circuit, and The Unknown.
 */
export const PLAZA_HUB_V1: CourseManifest = withChecksum({
  mapId: 'the_plaza',
  version: 1,
  title: 'The Plaza',
  subtitle: 'Central sunlit social district connecting every Genesis experience.',
  category: 'plaza',
  theme: 'plaza_daylight',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 300_000,
  bounds: { min: { x: -38, y: -10, z: -38 }, max: { x: 38, y: 28, z: 38 } },
  killY: -5,
  spawnYaw: 0,
  spawnPoints: [
    { x: 0, y: 1.0, z: -14 },
    { x: -3, y: 1.0, z: -14 },
    { x: 3, y: 1.0, z: -14 },
    { x: -5, y: 1.0, z: -15 },
    { x: 5, y: 1.0, z: -15 },
    { x: -2, y: 1.0, z: -16 },
    { x: 2, y: 1.0, z: -16 },
    { x: -4, y: 1.0, z: -17 },
    { x: 4, y: 1.0, z: -17 },
    { x: 0, y: 1.0, z: -18 },
    { x: -6, y: 1.0, z: -12 },
    { x: 6, y: 1.0, z: -12 },
  ],
  collision: [
    // Expansive warm limestone main square
    { id: 'plaza_main', kind: 'box', position: { x: 0, y: -1, z: 0 }, size: { x: 62, y: 2, z: 62 }, role: 'plaza_stone' },
    // Elevated north portal dais (Rift Run primary)
    { id: 'plaza_north_dais', kind: 'box', position: { x: 0, y: 0.4, z: 18 }, size: { x: 18, y: 1.2, z: 11 }, role: 'deck' },
    { id: 'plaza_north_ramp', kind: 'ramp', position: { x: 0, y: 0.5, z: 10.5 }, size: { x: 8, y: 1.0, z: 4 }, role: 'safe', rampAxis: '+z' },
    // Central solar plinth
    { id: 'plaza_center_plinth', kind: 'box', position: { x: 0, y: 0.35, z: -2 }, size: { x: 6.5, y: 0.7, z: 6.5 }, role: 'plaza_accent' },
    // Seating terraces flanking central pool
    { id: 'plaza_bench_w', kind: 'box', position: { x: -10, y: 0.42, z: -5 }, size: { x: 1.8, y: 0.85, z: 7 }, role: 'trim' },
    { id: 'plaza_bench_e', kind: 'box', position: { x: 10, y: 0.42, z: -5 }, size: { x: 1.8, y: 0.85, z: 7 }, role: 'trim' },
    // West: Practice | East: Daily Rift
    { id: 'plaza_west_pad', kind: 'box', position: { x: -20, y: 0.25, z: 0 }, size: { x: 9.5, y: 0.5, z: 9.5 }, role: 'deck' },
    { id: 'plaza_east_pad', kind: 'box', position: { x: 20, y: 0.25, z: 0 }, size: { x: 9.5, y: 0.5, z: 9.5 }, role: 'deck' },
    // NW: The Circuit | NE: The Unknown
    { id: 'plaza_nw_pad', kind: 'box', position: { x: -18, y: 0.25, z: 15 }, size: { x: 9.5, y: 0.5, z: 9.5 }, role: 'road' },
    { id: 'plaza_ne_pad', kind: 'box', position: { x: 18, y: 0.25, z: 15 }, size: { x: 9.5, y: 0.5, z: 9.5 }, role: 'plaza_accent' },
    // Warm architectural parapet walls
    { id: 'plaza_wall_n', kind: 'box', position: { x: 0, y: 1.1, z: 31 }, size: { x: 62, y: 2.2, z: 1.4 }, role: 'wall' },
    { id: 'plaza_wall_s', kind: 'box', position: { x: 0, y: 1.1, z: -31 }, size: { x: 62, y: 2.2, z: 1.4 }, role: 'wall' },
    { id: 'plaza_wall_w', kind: 'box', position: { x: -31, y: 1.1, z: 0 }, size: { x: 1.4, y: 2.2, z: 62 }, role: 'wall' },
    { id: 'plaza_wall_e', kind: 'box', position: { x: 31, y: 1.1, z: 0 }, size: { x: 1.4, y: 2.2, z: 62 }, role: 'wall' },
  ],
  checkpoints: [],
  routeGraph: [],
  hazards: [],
  finishTrigger: null,
  portals: [
    {
      id: 'portal_rift_run',
      label: 'Rift Run',
      subtitle: 'Flagship Flow parkour · 2–8 players',
      mode: 'rift_run_public',
      position: { x: 0, y: 1.0, z: 19.5 },
      radius: 4.2,
      colorHex: '#E07A5F',
    },
    {
      id: 'portal_practice',
      label: 'Practice Lab',
      subtitle: 'Solo courses, wall-runs & ghosts',
      mode: 'practice',
      position: { x: -20, y: 0.5, z: 0 },
      radius: 3.8,
      colorHex: '#40916C',
    },
    {
      id: 'portal_daily',
      label: 'Daily Rift',
      subtitle: 'Seeded daily sprint & leaderboard',
      mode: 'daily_rift',
      position: { x: 20, y: 0.5, z: 0 },
      radius: 3.8,
      colorHex: '#E9B44C',
    },
    {
      id: 'portal_circuit',
      label: 'The Circuit',
      subtitle: 'Arcade vehicle racing · 3 laps',
      mode: 'circuit_race',
      position: { x: -18, y: 0.5, z: 15 },
      radius: 3.8,
      colorHex: '#1EA8A8',
    },
    {
      id: 'portal_unknown',
      label: 'The Unknown',
      subtitle: '2–4 player co-op sanctuary',
      mode: 'unknown_coop',
      position: { x: 18, y: 0.5, z: 15 },
      radius: 3.8,
      colorHex: '#2D6A4F',
    },
  ],
  moderationStatus: 'official',
});
