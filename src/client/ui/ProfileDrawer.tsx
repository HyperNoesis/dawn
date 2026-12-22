import React, { useState } from 'react';
import { Award, Check, Lock, X } from 'lucide-react';
import { COSMETIC_CATALOG, getRankTier, levelProgress } from '../../shared/cosmetics';
import type { AchievementItem, PlayerCosmetics, PlayerProfile, PlayerStats } from '../../shared/types';
import { apiClient } from '../net/apiClient';
import { formatRaceTime } from './format';

interface ProfileDrawerProps {
  open: boolean;
  onClose: () => void;
  profile: PlayerProfile | null;
  stats: PlayerStats | null;
  achievements: AchievementItem[];
  onProfileUpdated: (profile: PlayerProfile) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn') => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({
  open,
  onClose,
  profile,
  stats,
  achievements,
  onProfileUpdated,
  onNotify,
}) => {
  const [nameDraft, setNameDraft] = useState(profile?.displayName ?? '');
  const [saving, setSaving] = useState(false);

  if (!open || !profile || !stats) return null;

  const lvl = levelProgress(profile.xp);
  const rankTier = getRankTier(stats.rating, stats.provisional);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim() || nameDraft.trim() === profile.displayName) return;
    setSaving(true);
    try {
      const res = await apiClient.updateDisplayName(nameDraft.trim());
      onProfileUpdated(res.profile);
      onNotify('Display name updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update name.', 'warn');
    } finally {
      setSaving(false);
    }
  };

  const handleEquip = async (slot: keyof PlayerCosmetics, value: string) => {
    try {
      const res = await apiClient.updateCosmetics({ [slot]: value });
      onProfileUpdated(res.profile);
      onNotify('Loadout updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Item locked.', 'warn');
    }
  };

  const slots: Array<{ key: keyof PlayerCosmetics; label: string }> = [
    { key: 'accentColor', label: 'Accent Finish' },
    { key: 'vehiclePaint', label: 'Circuit Vehicle Paint' },
    { key: 'visorStyle', label: 'Helmet Visor' },
    { key: 'packStyle', label: 'Dash Pack' },
    { key: 'trailStyle', label: 'Dash Trail' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-lg h-full bg-[#0D1117] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-[#F0F6FC]" style={{ fontFamily: 'var(--font-display)' }}>
              Runner Profile
            </h2>
            <p className="text-xs text-slate-400">
              @{profile.username} · {profile.authMode === 'supabase_jwt' ? 'Genesis Account' : 'Standalone Dev Identity'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            aria-label="Close profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto district-scroll p-5 space-y-6">
          {/* Stats Overview */}
          <section className="grid grid-cols-3 gap-4 pb-5 border-b border-white/10">
            <div>
              <p className="text-xs text-slate-400">Rating</p>
              <p className="text-xl font-mono font-semibold text-amber-400 tabular-nums">{stats.rating}</p>
              <p className="text-xs text-slate-400">{rankTier.name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Best Light</p>
              <p className="text-xl font-mono font-semibold text-white tabular-nums">
                {stats.bestTimeMs ? formatRaceTime(stats.bestTimeMs) : '—'}
              </p>
              <p className="text-xs text-slate-400">{stats.matchesPlayed} runs</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Level {lvl.level}</p>
              <p className="text-xl font-mono font-semibold text-white tabular-nums">{profile.xp} XP</p>
              <div className="mt-1.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-[#E9B44C]" style={{ width: `${Math.round(lvl.ratio * 100)}%` }} />
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-400">Circuit Wins</p>
              <p className="text-lg font-mono font-semibold text-[#1EA8A8] tabular-nums">{stats.circuitWins ?? 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Sanctuary</p>
              <p className="text-lg font-mono font-semibold text-[#40916C] tabular-nums">{stats.unknownCompletions ?? 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Daily Runs</p>
              <p className="text-lg font-mono font-semibold text-white tabular-nums">{stats.dailyCompletions}</p>
            </div>
          </section>

          {/* Display Name */}
          <section className="pb-5 border-b border-white/10 space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">Display Name</h3>
            <form onSubmit={handleSaveName} className="flex gap-2">
              <input
                type="text"
                value={nameDraft || profile.displayName}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={24}
                className="flex-1 min-h-[42px] px-3 rounded-lg bg-[#161B22] border border-white/10 text-sm text-white focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              >
                Save
              </button>
            </form>
          </section>

          {/* Cosmetic Loadout */}
          <section className="space-y-4 pb-5 border-b border-white/10">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">Cosmetic Loadout</h3>
              <p className="text-xs text-slate-400">Purely visual — no speed, jump, or collision advantages.</p>
            </div>

            {slots.map(({ key, label }) => {
              const items = COSMETIC_CATALOG.filter((c) => c.slot === key);
              return (
                <div key={key} className="space-y-2">
                  <p className="text-xs font-medium text-slate-300">{label}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {items.map((item) => {
                      const unlocked = profile.xp >= item.unlockXp;
                      const equipped = profile.cosmetics[key] === item.value;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!unlocked}
                          onClick={() => handleEquip(key, item.value)}
                          className={`min-h-[48px] px-3 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-2 ${
                            equipped
                              ? 'bg-amber-500/15 border-amber-500 text-white'
                              : unlocked
                              ? 'bg-[#161B22] border-white/10 hover:border-white/25 text-slate-200'
                              : 'bg-[#161B22]/50 border-white/5 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {(key === 'accentColor' || key === 'vehiclePaint') && (
                              <span
                                className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                                style={{ backgroundColor: item.value }}
                              />
                            )}
                            <span className="text-xs font-medium truncate">{item.name}</span>
                          </div>
                          {equipped ? (
                            <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : !unlocked ? (
                            <span className="text-[10px] font-mono tabular-nums flex items-center gap-1 shrink-0">
                              <Lock className="w-3 h-3" />
                              {item.unlockXp}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Achievements */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-200">Achievements</h3>
            <div className="divide-y divide-white/5">
              {achievements.map((a) => (
                <div key={a.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Award
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        a.unlocked ? 'text-amber-400' : 'text-slate-600'
                      }`}
                    />
                    <div>
                      <p className={`text-sm font-medium ${a.unlocked ? 'text-white' : 'text-slate-400'}`}>
                        {a.title}
                      </p>
                      <p className="text-xs text-slate-500">{a.description}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-400 shrink-0">
                    {a.unlocked ? 'Earned' : 'Locked'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
