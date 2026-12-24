import { withChecksum, type CourseManifest } from '../courseManifest';
import { RULES_VERSION } from './firstLight';

/**
 * TERRACOTTA CANOPY (v1)
 * Elevated vertical garden district featuring wall-runs, boost strips, twin-path slide deck,
 * moving jade lifts, and architectural terracotta framing.
 */
export const TERRACOTTA_CANOPY_V1: CourseManifest = withChecksum({
  mapId: 'terracotta_canopy',
  version: 1,
  title: 'Terracotta Canopy',
  subtitle: 'Vertical garden parkour featuring wall-runs, boost pads, and canopy lifts.',
  category: 'rift_run',
  difficulty: 'Standard',
  theme: 'terracotta_canopy',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 135_000,
  bounds: { min: { x: -38, y: -15, z: -15 }, max: { x: 38, y: 40, z: 165 } },
  killY: -6,
  spawnYaw: 0,
  spawnPoints: [
    { x: -6, y: 1.1, z: 0 },
    { x: -3, y: 1.1, z: 0 },
    { x: 0, y: 1.1, z: 0 },
    { x: 3, y: 1.1, z: 0 },
    { x: 6, y: 1.1, z: 0 },
  ],
  collision: [
    // Start terrace + garden framing
    { id: 'tc_start', kind: 'box', position: { x: 0, y: 0, z: 2 }, size: { x: 18, y: 2, z: 12 }, role: 'plaza_stone' },
    { id: 'tc_tree_l', kind: 'decor', position: { x: -7.5, y: 1.0, z: 2 }, size: { x: 2.5, y: 5, z: 2.5 }, role: 'decor_tree' },
    { id: 'tc_tree_r', kind: 'decor', position: { x: 7.5, y: 1.0, z: 2 }, size: { x: 2.5, y: 5, z: 2.5 }, role: 'decor_tree' },

    // Opening boost strip & jump
    { id: 'tc_boost_1', kind: 'box', position: { x: 0, y: 0.05, z: 12 }, size: { x: 5.5, y: 1.8, z: 6 }, role: 'boost', boostPower: 11.8 },
    { id: 'tc_runway_1', kind: 'box', position: { x: 0, y: 0.5, z: 22.5 }, size: { x: 9, y: 1.8, z: 10 }, role: 'safe' },

    // Section 1: Wall-Run Canyon (Safe low bridge OR fast elevated wall-run flank!)
    { id: 'tc_safe_bridge', kind: 'box', position: { x: -7, y: 0.4, z: 36 }, size: { x: 5.5, y: 1.4, z: 15 }, role: 'safe' },
    { id: 'tc_wr_left', kind: 'box', position: { x: 3.6, y: 3.2, z: 36 }, size: { x: 0.8, y: 4.5, z: 16 }, role: 'wallrun' },
    { id: 'tc_wr_pad', kind: 'box', position: { x: 6.2, y: 0.9, z: 36 }, size: { x: 3.2, y: 1.2, z: 12 }, role: 'shortcut' },
    { id: 'tc_cp1_deck', kind: 'box', position: { x: 0, y: 1.2, z: 50 }, size: { x: 16, y: 2, z: 9 }, role: 'deck' },

    // Section 2: Canopy Arches & Sliding Bridge
    { id: 'tc_arch_1', kind: 'decor', position: { x: 0, y: 2.2, z: 50 }, size: { x: 13, y: 7, z: 1.5 }, role: 'decor_arch' },
    { id: 'tc_ramp_1', kind: 'ramp', position: { x: 0, y: 2.5, z: 58.5 }, size: { x: 8, y: 2.6, z: 8 }, role: 'safe', rampAxis: '+z' },
    {
      id: 'tc_slide_1',
      kind: 'box',
      position: { x: 0, y: 3.4, z: 68 },
      size: { x: 6.5, y: 1.3, z: 6 },
      role: 'trim',
      moving: { axis: 'x', amplitude: 4.2, periodTicks: 135, phaseOffset: 0 },
    },
    { id: 'tc_island_mid', kind: 'box', position: { x: 0, y: 4.0, z: 77 }, size: { x: 10, y: 1.8, z: 7 }, role: 'plaza_stone' },
    { id: 'tc_tree_m1', kind: 'decor', position: { x: -3.8, y: 4.9, z: 77 }, size: { x: 2, y: 4.5, z: 2 }, role: 'decor_tree' },
    {
      id: 'tc_lift_up',
      kind: 'box',
      position: { x: 0, y: 6.0, z: 86 },
      size: { x: 6.5, y: 1.3, z: 6 },
      role: 'trim',
      moving: { axis: 'y', amplitude: 2.2, periodTicks: 150, phaseOffset: 0.3 },
    },
    { id: 'tc_cp2_deck', kind: 'box', position: { x: 0, y: 7.4, z: 96 }, size: { x: 14, y: 2, z: 8 }, role: 'deck' },

    // Section 3: Sky-Garden Finale (boost chain + dual-path)
    { id: 'tc_boost_2', kind: 'box', position: { x: 0, y: 7.6, z: 106 }, size: { x: 5.5, y: 1.6, z: 7 }, role: 'boost', boostPower: 13.0 },
    { id: 'tc_safe_arc_1', kind: 'box', position: { x: -8, y: 7.6, z: 117 }, size: { x: 5.2, y: 1.5, z: 12 }, role: 'safe' },
    { id: 'tc_short_wall', kind: 'box', position: { x: 4.5, y: 10.6, z: 118 }, size: { x: 0.8, y: 4.6, z: 14 }, role: 'wallrun' },
    { id: 'tc_short_pad', kind: 'box', position: { x: 7.0, y: 8.2, z: 118 }, size: { x: 3.4, y: 1.1, z: 11 }, role: 'shortcut' },
    { id: 'tc_finish', kind: 'box', position: { x: 0, y: 8.0, z: 131 }, size: { x: 16, y: 2.2, z: 11 }, role: 'apron' },
    { id: 'tc_tree_f1', kind: 'decor', position: { x: -6.5, y: 9.1, z: 133 }, size: { x: 2.6, y: 5.5, z: 2.6 }, role: 'decor_tree' },
    { id: 'tc_tree_f2', kind: 'decor', position: { x: 6.5, y: 9.1, z: 133 }, size: { x: 2.6, y: 5.5, z: 2.6 }, role: 'decor_tree' },
  ],
  checkpoints: [
    {
      id: 'tc_cp1',
      order: 1,
      label: 'Canopy Walk',
      trigger: { id: 'tc_cp1_t', position: { x: 0, y: 4.4, z: 50 }, size: { x: 14, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 3.0, z: 49 },
      respawnYaw: 0,
    },
    {
      id: 'tc_cp2',
      order: 2,
      label: 'High Terrace',
      trigger: { id: 'tc_cp2_t', position: { x: 0, y: 10.6, z: 96 }, size: { x: 13, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 9.2, z: 95 },
      respawnYaw: 0,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['tc_cp1'], required: true },
    { id: 'tc_cp1', nextIds: ['tc_cp2'], required: true },
    { id: 'tc_cp2', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [
    {
      id: 'tc_gate_1',
      label: 'Garden Gate',
      type: 'timing_gate',
      position: { x: 0, y: 6.6, z: 77.5 },
      size: { x: 9.6, y: 3.4, z: 0.9 },
      periodTicks: 140,
      closedDurationTicks: 46,
      warningDurationTicks: 28,
      phaseOffset: 15,
    },
  ],
  finishTrigger: { id: 'tc_fin_t', position: { x: 0, y: 11.4, z: 131 }, size: { x: 14, y: 5, z: 3.5 } },
  moderationStatus: 'official',
});

/**
 * AZURE SPIRE (v1)
 * High-altitude technical coastal transit course built for Flow chaining, boost chains,
 * dual wall-run canyon, and rhythmic timing gates.
 */
export const AZURE_SPIRE_V1: CourseManifest = withChecksum({
  mapId: 'azure_spire',
  version: 1,
  title: 'Azure Spire',
  subtitle: 'High-altitude technical viaduct designed for Flow chaining and wall-runs.',
  category: 'rift_run',
  difficulty: 'Technical',
  theme: 'azure_spire',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 140_000,
  bounds: { min: { x: -40, y: -15, z: -15 }, max: { x: 40, y: 45, z: 180 } },
  killY: -6,
  spawnYaw: 0,
  spawnPoints: [
    { x: -5, y: 1.1, z: 0 },
    { x: -2.5, y: 1.1, z: 0 },
    { x: 0, y: 1.1, z: 0 },
    { x: 2.5, y: 1.1, z: 0 },
    { x: 5, y: 1.1, z: 0 },
  ],
  collision: [
    { id: 'az_start', kind: 'box', position: { x: 0, y: 0, z: 1 }, size: { x: 16, y: 2, z: 10 }, role: 'deck' },
    { id: 'az_boost_1', kind: 'box', position: { x: 0, y: 0.1, z: 10 }, size: { x: 5.5, y: 1.8, z: 6.5 }, role: 'boost', boostPower: 12.5 },
    { id: 'az_step_1', kind: 'box', position: { x: -3.2, y: 0.8, z: 20.5 }, size: { x: 4.8, y: 1.4, z: 5.2 }, role: 'safe' },
    { id: 'az_step_2', kind: 'box', position: { x: 3.2, y: 1.6, z: 27.5 }, size: { x: 4.8, y: 1.4, z: 5.2 }, role: 'safe' },
    { id: 'az_mid_1', kind: 'box', position: { x: 0, y: 2.0, z: 36 }, size: { x: 11, y: 1.8, z: 7 }, role: 'deck' },

    // Technical dual wall-run canyon
    { id: 'az_wr_l', kind: 'box', position: { x: -4.2, y: 4.4, z: 48 }, size: { x: 0.9, y: 4.6, z: 16 }, role: 'wallrun' },
    { id: 'az_wr_r', kind: 'box', position: { x: 4.2, y: 4.4, z: 48 }, size: { x: 0.9, y: 4.6, z: 16 }, role: 'wallrun' },
    { id: 'az_canyon_floor', kind: 'box', position: { x: 0, y: 1.4, z: 48 }, size: { x: 6.2, y: 1.2, z: 16 }, role: 'safe' },
    { id: 'az_cp1', kind: 'box', position: { x: 0, y: 2.2, z: 62 }, size: { x: 14, y: 2, z: 8 }, role: 'deck' },

    // Elevated ascending ramp & twin gates
    { id: 'az_ramp_1', kind: 'ramp', position: { x: 0, y: 3.8, z: 70 }, size: { x: 8, y: 3.2, z: 9 }, role: 'safe', rampAxis: '+z' },
    { id: 'az_gate_deck', kind: 'box', position: { x: 0, y: 5.0, z: 82 }, size: { x: 10, y: 1.8, z: 14 }, role: 'deck' },
    { id: 'az_boost_2', kind: 'box', position: { x: 0, y: 5.1, z: 94 }, size: { x: 5.2, y: 1.6, z: 6 }, role: 'boost', boostPower: 13.5 },
    { id: 'az_cp2', kind: 'box', position: { x: 0, y: 5.8, z: 105 }, size: { x: 13, y: 2, z: 8 }, role: 'deck' },

    // Moving viaduct sequence + dash shortcut
    {
      id: 'az_lift_1',
      kind: 'box',
      position: { x: -4.2, y: 6.2, z: 115 },
      size: { x: 5.5, y: 1.2, z: 6 },
      role: 'trim',
      moving: { axis: 'x', amplitude: 3.4, periodTicks: 120, phaseOffset: 0 },
    },
    {
      id: 'az_lift_2',
      kind: 'box',
      position: { x: 0, y: 7.4, z: 125 },
      size: { x: 5.8, y: 1.2, z: 6 },
      role: 'trim',
      moving: { axis: 'y', amplitude: 2.0, periodTicks: 135, phaseOffset: 1.2 },
    },
    { id: 'az_short_pad', kind: 'box', position: { x: 7.8, y: 7.8, z: 120 }, size: { x: 3.0, y: 1.1, z: 10 }, role: 'shortcut' },
    { id: 'az_arch_f', kind: 'decor', position: { x: 0, y: 9.2, z: 138 }, size: { x: 14, y: 8, z: 1.8 }, role: 'decor_arch' },
    { id: 'az_finish', kind: 'box', position: { x: 0, y: 8.6, z: 140 }, size: { x: 16, y: 2.4, z: 13 }, role: 'apron' },
  ],
  checkpoints: [
    {
      id: 'az_cp_1',
      order: 1,
      label: 'Spire Canyon',
      trigger: { id: 'az_cp_1_t', position: { x: 0, y: 5.2, z: 62 }, size: { x: 13, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 3.9, z: 61 },
      respawnYaw: 0,
    },
    {
      id: 'az_cp_2',
      order: 2,
      label: 'Viaduct Crest',
      trigger: { id: 'az_cp_2_t', position: { x: 0, y: 8.9, z: 105 }, size: { x: 12, y: 5, z: 5 } },
      respawnPoint: { x: 0, y: 7.6, z: 104 },
      respawnYaw: 0,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['az_cp_1'], required: true },
    { id: 'az_cp_1', nextIds: ['az_cp_2'], required: true },
    { id: 'az_cp_2', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [
    {
      id: 'az_gate_a',
      label: 'Pulse Gate A',
      type: 'timing_gate',
      position: { x: 0, y: 7.6, z: 79 },
      size: { x: 9.6, y: 3.4, z: 0.9 },
      periodTicks: 125,
      closedDurationTicks: 42,
      warningDurationTicks: 24,
      phaseOffset: 0,
    },
    {
      id: 'az_gate_b',
      label: 'Pulse Gate B',
      type: 'timing_gate',
      position: { x: 0, y: 7.6, z: 86 },
      size: { x: 9.6, y: 3.4, z: 0.9 },
      periodTicks: 125,
      closedDurationTicks: 42,
      warningDurationTicks: 24,
      phaseOffset: 60,
    },
  ],
  finishTrigger: { id: 'az_fin_t', position: { x: 0, y: 12.0, z: 141 }, size: { x: 14, y: 5, z: 3.5 } },
  moderationStatus: 'official',
});
