import React, { useEffect, useState } from 'react';
import { Ghost, X } from 'lucide-react';
import type { MatchResultRecord } from '../../shared/types';
import { apiClient } from '../net/apiClient';
import { formatDateShort, formatRaceTime } from './format';

interface LeaderboardsDrawerProps {
  open: boolean;
  onClose: () => void;
  onChallengeGhost: (runId: string, mapId: string, mapVersion: number) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn') => void;
}

type TabKey = 'first_light' | 'daily_rift' | 'rating' | 'history';

export const LeaderboardsDrawer: React.FC<LeaderboardsDrawerProps> = ({
  open,
  onClose,
  onChallengeGhost,
  onNotify,
}) => {
  const [tab, setTab] = useState<TabKey>('first_light');
  const [entries, setEntries] = useState<Array<Record<string, unknown>>>([]);
  const [matches, setMatches] = useState<MatchResultRecord[]>([]);
  const [mapMeta, setMapMeta] = useState<{ mapId: string; mapVersion: number }>({
    mapId: 'first_light',
    mapVersion: 1,
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    if (tab === 'history') {
      apiClient
        .getMatchHistory()
        .then((res) => setMatches(res.matches))
        .catch(() => setMatches([]))
        .finally(() => setLoading(false));
      return;
    }
    apiClient
      .getLeaderboards(tab)
      .then((res) => {
        setEntries(res.entries);
        if (res.mapId) {
          setMapMeta({ mapId: res.mapId, mapVersion: res.mapVersion ?? 1 });
        }
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load leaderboard', 'warn'))
      .finally(() => setLoading(false));
  }, [open, tab]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-lg h-full bg-[#0D1117] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-[#F0F6FC]" style={{ fontFamily: 'var(--font-display)' }}>
              Records &amp; Leaderboards
            </h2>
            <p className="text-xs text-slate-400">Server-verified runs and Elo standings only</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            aria-label="Close leaderboards"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#161B22]">
            {(
              [
                ['first_light', 'First Light'],
                ['daily_rift', 'Daily Rift'],
                ['rating', 'Rating'],
                ['history', 'History'],
              ] as Array<[TabKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex-1 min-h-[36px] px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === key ? 'bg-amber-500 text-[#0B0F14] font-semibold' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto district-scroll p-5">
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">Loading verified records…</p>
          ) : tab === 'history' ? (
            matches.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">
                No completed runs recorded yet. Finish a Practice, Daily Rift, or Rift Run race to post your first result.
              </p>
            ) : (
              <div className="space-y-2">
                {matches.map((m) => (
                  <div
                    key={`${m.matchId}:${m.userId}`}
                    className="py-3 border-b border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">
                        {m.mapId === 'first_light' ? 'First Light' : m.mapId} · v{m.mapVersion}
                      </p>
                      <p className="text-xs text-slate-400">
                        {m.mode.replace(/_/g, ' ')} · Place {m.placement} · {formatDateShort(m.createdAt)}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-sm font-semibold text-white">{formatRaceTime(m.finishMs)}</p>
                      <p className="text-xs text-slate-400">
                        +{m.xpEarned} XP
                        {m.ratingDelta !== 0 && ` · ${m.ratingDelta > 0 ? '+' : ''}${m.ratingDelta}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : entries.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              No verified entries on this board yet. Be the first player to record a run.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {entries.map((entry) => {
                const rank = Number(entry.rank);
                const displayName = String(entry.displayName ?? 'Runner');
                const ghostRunId = typeof entry.ghostRunId === 'string' ? entry.ghostRunId : null;
                return (
                  <div key={`${rank}_${String(entry.userId)}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-sm font-mono tabular-nums text-slate-400">{rank}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{displayName}</p>
                        {tab === 'rating' ? (
                          <p className="text-xs text-slate-400 tabular-nums">
                            {entry.provisional ? 'Provisional' : `Level ${String(entry.level)}`} ·{' '}
                            {String(entry.wins)} wins / {String(entry.matchesPlayed)} matches
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400">
                            {String(entry.mode ?? '').replace(/_/g, ' ')} ·{' '}
                            {formatDateShort(String(entry.createdAt ?? ''))}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-mono font-semibold text-amber-400 tabular-nums">
                        {tab === 'rating'
                          ? String(entry.rating)
                          : formatRaceTime(entry.finishMs as number | null)}
                      </span>
                      {ghostRunId && tab !== 'rating' && (
                        <button
                          type="button"
                          onClick={() => {
                            onChallengeGhost(ghostRunId, mapMeta.mapId, mapMeta.mapVersion);
                            onClose();
                          }}
                          className="min-h-[34px] px-2.5 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Ghost className="w-3.5 h-3.5" />
                          Race Ghost
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
