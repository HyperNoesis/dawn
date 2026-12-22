import { withChecksum, type CourseManifest } from '../courseManifest';
import { RULES_VERSION } from './firstLight';

/**
 * THE UNKNOWN — JADE SANCTUARY (v1)
 * Cooperative exploration scenario (2–4 players recommended, solo completable via generous hold timers).
 * Features 3 ancient pressure switches raising jade bridges, 5 hidden lantern relics, and the sanctuary vault.
 */
export const JADE_SANCTUARY_V1: CourseManifest = withChecksum({
  mapId: 'jade_sanctuary',
  version: 1,
  title: 'Jade Sanctuary',
  subtitle: 'Co-op exploration · Activate pressure switches to raise bridges and recover 5 hidden relics.',
  category: 'unknown',
  difficulty: 'Standard',
  theme: 'unknown_sanctuary',
  rulesVersion: RULES_VERSION,
  timeLimitMs: 360_000,
  bounds: { min: { x: -45, y: -15, z: -15 }, max: { x: 45, y: 35, z: 140 } },
  killY: -6,
  spawnYaw: 0,
  spawnPoints: [
    { x: -3, y: 1.2, z: 0 },
    { x: -1, y: 1.2, z: 0 },
    { x: 1, y: 1.2, z: 0 },
    { x: 3, y: 1.2, z: 0 },
  ],
  collision: [
    // Chamber 1: Entry Courtyard
    { id: 'uk_entry', kind: 'box', position: { x: 0, y: 0, z: 6 }, size: { x: 24, y: 2, z: 20 }, role: 'plaza_stone' },
    { id: 'uk_tree_1', kind: 'decor', position: { x: -9.5, y: 1.0, z: 4 }, size: { x: 3, y: 6, z: 3 }, role: 'decor_tree' },
    { id: 'uk_tree_2', kind: 'decor', position: { x: 9.5, y: 1.0, z: 4 }, size: { x: 3, y: 6, z: 3 }, role: 'decor_tree' },
    // Hidden West Alcove (Relic 1)
    { id: 'uk_alcove_w', kind: 'box', position: { x: -18, y: 0.4, z: 10 }, size: { x: 9, y: 1.6, z: 9 }, role: 'safe' },

    // Switch 1 raises Bridge 1 across the Mist Chasm
    {
      id: 'uk_bridge_1',
      kind: 'box',
      position: { x: 0, y: 0.4, z: 24 },
      size: { x: 9, y: 1.2, z: 16 },
      role: 'bridge_coop',
      requiresSwitchId: 'sw_west_gate',
    },

    // Chamber 2: Twin Terrace Atrium
    { id: 'uk_atrium', kind: 'box', position: { x: 0, y: 0.6, z: 44 }, size: { x: 28, y: 2, z: 24 }, role: 'plaza_stone' },
    { id: 'uk_arch_1', kind: 'decor', position: { x: 0, y: 1.6, z: 34 }, size: { x: 14, y: 8, z: 1.8 }, role: 'decor_arch' },
    // Side elevated ledge for Relic 2 & Switch 2
    { id: 'uk_ramp_e', kind: 'ramp', position: { x: 10, y: 2.2, z: 44 }, size: { x: 5, y: 2.4, z: 8 }, role: 'safe', rampAxis: '+z' },
    { id: 'uk_upper_e', kind: 'box', position: { x: 12, y: 3.0, z: 54 }, size: { x: 9, y: 1.6, z: 9 }, role: 'deck' },

    // Switch 2 raises Bridge 2 (East Span)
    {
      id: 'uk_bridge_2',
      kind: 'box',
      position: { x: 0, y: 1.0, z: 64 },
      size: { x: 9, y: 1.2, z: 16 },
      role: 'bridge_coop',
      requiresSwitchId: 'sw_east_upper',
    },

    // Chamber 3: Reflecting Spire Terrace
    { id: 'uk_spire', kind: 'box', position: { x: 0, y: 1.2, z: 84 }, size: { x: 26, y: 2, z: 22 }, role: 'plaza_stone' },
    { id: 'uk_spire_w', kind: 'box', position: { x: -18, y: 2.0, z: 84 }, size: { x: 8, y: 1.6, z: 8 }, role: 'shortcut' },
    { id: 'uk_tree_3', kind: 'decor', position: { x: -9, y: 2.2, z: 90 }, size: { x: 2.8, y: 5.5, z: 2.8 }, role: 'decor_tree' },
    { id: 'uk_tree_4', kind: 'decor', position: { x: 9, y: 2.2, z: 90 }, size: { x: 2.8, y: 5.5, z: 2.8 }, role: 'decor_tree' },

    // Switch 3 raises Final Sanctuary Vault Bridge
    {
      id: 'uk_bridge_3',
      kind: 'box',
      position: { x: 0, y: 1.6, z: 102 },
      size: { x: 10, y: 1.2, z: 15 },
      role: 'bridge_coop',
      requiresSwitchId: 'sw_sanctuary_seal',
    },

    // Finale: Sanctuary Vault
    { id: 'uk_vault', kind: 'box', position: { x: 0, y: 1.8, z: 120 }, size: { x: 20, y: 2.2, z: 20 }, role: 'apron' },
    { id: 'uk_arch_fin', kind: 'decor', position: { x: 0, y: 2.9, z: 121 }, size: { x: 15, y: 9, z: 2 }, role: 'decor_arch' },
  ],
  checkpoints: [
    {
      id: 'uk_cp1',
      order: 1,
      label: 'Twin Atrium',
      trigger: { id: 'uk_cp1_t', position: { x: 0, y: 4.0, z: 42 }, size: { x: 20, y: 5, z: 6 } },
      respawnPoint: { x: 0, y: 2.6, z: 40 },
      respawnYaw: 0,
    },
    {
      id: 'uk_cp2',
      order: 2,
      label: 'Spire Terrace',
      trigger: { id: 'uk_cp2_t', position: { x: 0, y: 4.6, z: 82 }, size: { x: 20, y: 5, z: 6 } },
      respawnPoint: { x: 0, y: 3.2, z: 80 },
      respawnYaw: 0,
    },
  ],
  routeGraph: [
    { id: 'start', nextIds: ['uk_cp1'], required: true },
    { id: 'uk_cp1', nextIds: ['uk_cp2'], required: true },
    { id: 'uk_cp2', nextIds: ['finish'], required: true },
    { id: 'finish', nextIds: [], required: true },
  ],
  hazards: [],
  coopSwitches: [
    {
      id: 'sw_west_gate',
      label: 'Courtyard Seal',
      position: { x: 6, y: 1.1, z: 11 },
      radius: 2.2,
      unlocksBridgeId: 'uk_bridge_1',
      holdTicks: 480, // 16s generous hold for team coordination or solo play
      colorHex: '#1EA8A8',
    },
    {
      id: 'sw_east_upper',
      label: 'Atrium Terrace Seal',
      position: { x: 12, y: 3.9, z: 54 },
      radius: 2.2,
      unlocksBridgeId: 'uk_bridge_2',
      holdTicks: 480,
      colorHex: '#E9B44C',
    },
    {
      id: 'sw_sanctuary_seal',
      label: 'Sanctuary Seal',
      position: { x: -18, y: 2.9, z: 84 },
      radius: 2.2,
      unlocksBridgeId: 'uk_bridge_3',
      holdTicks: 600,
      colorHex: '#40916C',
    },
  ],
  coopRelics: [
    { id: 'rel_alcove', label: 'Sunlit Shard', position: { x: -18, y: 2.2, z: 10 } },
    { id: 'rel_courtyard', label: 'Entry Lantern', position: { x: -7.5, y: 2.1, z: 12 } },
    { id: 'rel_atrium', label: 'Jade Core', position: { x: -9.5, y: 2.5, z: 48 } },
    { id: 'rel_terrace', label: 'Brass Sigil', position: { x: 13.5, y: 4.8, z: 56 } },
    { id: 'rel_spire', label: 'Sanctuary Echo', position: { x: 9.5, y: 3.1, z: 78 } },
  ],
  finishTrigger: { id: 'uk_fin_t', position: { x: 0, y: 5.0, z: 122 }, size: { x: 14, y: 5, z: 5 } },
  moderationStatus: 'official',
});
