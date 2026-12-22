import type { CosmeticItem, EmoteId, PlayerCosmetics, PresetQuickMessageId } from './types';

export const DEFAULT_COSMETICS: PlayerCosmetics = {
  accentColor: '#E07A5F',
  visorStyle: 'amber_band',
  packStyle: 'compact_fin',
  trailStyle: 'subtle_spark',
  nameplateStyle: 'minimal_slate',
  vehiclePaint: '#1EA8A8',
};

export const COSMETIC_CATALOG: CosmeticItem[] = [
  {
    id: 'accent_terracotta',
    name: 'Sunlit Terracotta',
    slot: 'accentColor',
    value: '#E07A5F',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Signature warm clay finish of The Plaza.',
  },
  {
    id: 'accent_turquoise',
    name: 'District Turquoise',
    slot: 'accentColor',
    value: '#1EA8A8',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Coastal transit line trim.',
  },
  {
    id: 'accent_jade',
    name: 'Canopy Jade',
    slot: 'accentColor',
    value: '#40916C',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Inspired by the vertical sky-gardens.',
  },
  {
    id: 'accent_amber',
    name: 'Solar Brass',
    slot: 'accentColor',
    value: '#E9B44C',
    rarity: 'Earned',
    unlockXp: 150,
    description: 'Unlocked after your first verified finishes.',
  },
  {
    id: 'accent_limestone',
    name: 'Warm Limestone',
    slot: 'accentColor',
    value: '#EAE2D3',
    rarity: 'Earned',
    unlockXp: 400,
    description: 'Architectural stone-ivory shell.',
  },
  {
    id: 'accent_navy',
    name: 'Deep Harbor',
    slot: 'accentColor',
    value: '#3A86FF',
    rarity: 'Veteran',
    unlockXp: 900,
    description: 'Awarded to seasoned District competitors.',
  },
  {
    id: 'visor_amber_band',
    name: 'Wide Band',
    slot: 'visorStyle',
    value: 'amber_band',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Classic wraparound runner visor.',
  },
  {
    id: 'visor_split_crest',
    name: 'Split Crest',
    slot: 'visorStyle',
    value: 'split_crest',
    rarity: 'Earned',
    unlockXp: 250,
    description: 'Twin-bar silhouette with elevated brow.',
  },
  {
    id: 'visor_halo_arc',
    name: 'Halo Arc',
    slot: 'visorStyle',
    value: 'halo_arc',
    rarity: 'Veteran',
    unlockXp: 700,
    description: 'Floating brass ring crest above the helmet.',
  },
  {
    id: 'pack_compact_fin',
    name: 'Compact Fin',
    slot: 'packStyle',
    value: 'compact_fin',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Streamlined kinetic dash pack.',
  },
  {
    id: 'pack_twin_vane',
    name: 'Twin Vane',
    slot: 'packStyle',
    value: 'twin_vane',
    rarity: 'Earned',
    unlockXp: 300,
    description: 'Angled stabilizer fins for crisp silhouette.',
  },
  {
    id: 'trail_subtle_spark',
    name: 'Spark Slip',
    slot: 'trailStyle',
    value: 'subtle_spark',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Light kinetic streaks while dashing.',
  },
  {
    id: 'trail_prism_wake',
    name: 'Prism Wake',
    slot: 'trailStyle',
    value: 'prism_wake',
    rarity: 'Earned',
    unlockXp: 500,
    description: 'Layered geometric Flow ribbon.',
  },
  {
    id: 'plate_minimal_slate',
    name: 'Minimal Navy',
    slot: 'nameplateStyle',
    value: 'minimal_slate',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Clean high-contrast floating tag.',
  },
  {
    id: 'plate_gold_rule',
    name: 'Brass Rule',
    slot: 'nameplateStyle',
    value: 'gold_rule',
    rarity: 'Veteran',
    unlockXp: 800,
    description: 'Subtle brass underline framing your callsign.',
  },
  {
    id: 'veh_turquoise',
    name: 'Harbor Teal',
    slot: 'vehiclePaint',
    value: '#1EA8A8',
    rarity: 'Standard',
    unlockXp: 0,
    description: 'Standard Circuit chassis lacquer.',
  },
  {
    id: 'veh_coral',
    name: 'Coral GT',
    slot: 'vehiclePaint',
    value: '#E07A5F',
    rarity: 'Earned',
    unlockXp: 120,
    description: 'Warm sunlit racing livery.',
  },
  {
    id: 'veh_brass',
    name: 'Solar Gold',
    slot: 'vehiclePaint',
    value: '#E9B44C',
    rarity: 'Veteran',
    unlockXp: 600,
    description: 'Championship metallic brass coat.',
  },
];

export const EMOTE_LABELS: Record<EmoteId, string> = {
  wave: 'Wave',
  cheer: 'Cheer',
  ready: 'Ready',
  gg: 'GG',
};

export const QUICK_MESSAGES: Record<PresetQuickMessageId, string> = {
  ready_to_run: 'Ready to run.',
  good_luck: 'Good luck everyone.',
  nice_shortcut: 'Nice shortcut!',
  rematch: 'Rematch?',
  gg_everyone: 'Good race!',
  follow_me: 'Follow me to Rift Run.',
  hit_switch: 'Stand on the switch!',
  found_relic: 'Found a hidden relic!',
};

export function xpToLevel(xp: number): number {
  if (xp < 0) return 1;
  return Math.floor(Math.sqrt(xp / 60)) + 1;
}

export function levelProgress(xp: number): { level: number; current: number; required: number; ratio: number } {
  const level = xpToLevel(xp);
  const startXp = (level - 1) * (level - 1) * 60;
  const nextXp = level * level * 60;
  const current = Math.max(0, xp - startXp);
  const required = Math.max(1, nextXp - startXp);
  return {
    level,
    current,
    required,
    ratio: Math.min(1, current / required),
  };
}

export function getRankTier(rating: number, provisional: boolean): { name: string; band: string } {
  if (provisional) return { name: 'Provisional', band: 'First 10 matches' };
  if (rating >= 1600) return { name: 'Vanguard', band: '1600+' };
  if (rating >= 1400) return { name: 'Strider', band: '1400–1599' };
  if (rating >= 1200) return { name: 'Pathfinder', band: '1200–1399' };
  if (rating >= 1000) return { name: 'Runner', band: '1000–1199' };
  return { name: 'Initiate', band: 'Under 1000' };
}

export function getUnlockedCosmeticIds(xp: number): string[] {
  return COSMETIC_CATALOG.filter((item) => xp >= item.unlockXp).map((item) => item.id);
}

export function isCosmeticValueUnlocked(
  slot: CosmeticItem['slot'],
  value: string,
  xp: number
): boolean {
  const item = COSMETIC_CATALOG.find((c) => c.slot === slot && c.value === value);
  if (!item) return false;
  return xp >= item.unlockXp;
}
