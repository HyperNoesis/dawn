import { useEffect, useState } from 'react';
import {
  Compass,
  Flag,
  Hammer,
  Heart,
  Play,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { GameMode } from '../../shared/types';
import { apiClient, type DiscoverCourseItem } from '../net/apiClient';

interface DiscoverModalProps {
  favoriteMapIds: string[];
  onToggleFavorite: (mapId: string) => void;
  onLaunchMode: (mode: GameMode, mapId?: string) => void;
  onQueueMode: (mode: 'rift_run_public' | 'circuit_race' | 'unknown_coop', mapId?: string) => void;
  onOpenCreator: () => void;
  onClose: () => void;
}

type DiscoverTab = 'all' | 'rift_run' | 'circuit' | 'unknown' | 'community' | 'favorites';

function fmtMs(ms: number | null): string {
  if (ms === null) return '—';
  const s = Math.floor(ms / 1000);
  const cs = Math.floor((ms % 1000) / 10);
  return `${s}.${String(cs).padStart(2, '0')}s`;
}

export function DiscoverModal({
  favoriteMapIds,
  onToggleFavorite,
  onLaunchMode,
  onQueueMode,
  onOpenCreator,
  onClose,
}: DiscoverModalProps) {
  const [tab, setTab] = useState<DiscoverTab>('all');
  const [sort, setSort] = useState<'featured' | 'popular' | 'new'>('featured');
  const [query, setQuery] = useState('');
  const [courses, setCourses] = useState<DiscoverCourseItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const category = tab === 'all' || tab === 'favorites' ? undefined : tab;
    apiClient
      .discoverCourses({ q: query.trim() || undefined, category, sort })
      .then((res) => {
        if (active) setCourses(res.courses);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, sort, query]);

  const favSet = new Set(favoriteMapIds);
  const visible = tab === 'favorites' ? courses.filter((c) => favSet.has(c.mapId)) : courses;

  const launchItem = (item: DiscoverCourseItem, multiplayer = false) => {
    if (item.category === 'circuit') {
      if (multiplayer) onQueueMode('circuit_race', item.mapId);
      else onLaunchMode('circuit_trial', item.mapId);
      onClose();
      return;
    }
    if (item.category === 'unknown') {
      onLaunchMode('unknown_coop', item.mapId);
      onClose();
      return;
    }
    if (multiplayer) onQueueMode('rift_run_public', item.mapId);
    else onLaunchMode('practice', item.mapId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1320]/72 p-4 backdrop-blur-sm">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E9B44C]/30 bg-[#14213D] text-[#F5F2EB] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <Compass className="h-5 w-5 text-[#E9B44C]" />
            <div>
              <h2 className="text-lg font-bold tracking-tight">Discover The District</h2>
              <p className="text-xs text-[#9FB3C8]">
                Official courses, The Circuit tracks, The Unknown co-op sanctuary, and community builds
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/10"
            aria-label="Close Discover"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Featured quick actions row */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#101A30] px-6 py-3 sm:grid-cols-4">
          <button
            onClick={() => {
              onQueueMode('rift_run_public');
              onClose();
            }}
            className="flex items-center gap-2 rounded-lg bg-[#E9B44C] px-3 py-2 text-xs font-bold text-[#14213D] hover:bg-[#f0c264]"
          >
            <Trophy className="h-4 w-4" /> Ranked Rift Run
          </button>
          <button
            onClick={() => {
              onLaunchMode('daily_rift');
              onClose();
            }}
            className="flex items-center gap-2 rounded-lg bg-[#1EA8A8] px-3 py-2 text-xs font-bold text-[#0E1726] hover:bg-[#28bfbf]"
          >
            <Sparkles className="h-4 w-4" /> Daily Rift
          </button>
          <button
            onClick={() => {
              onLaunchMode('unknown_coop', 'jade_sanctuary');
              onClose();
            }}
            className="flex items-center gap-2 rounded-lg bg-[#40916C] px-3 py-2 text-xs font-bold text-white hover:bg-[#4ca67d]"
          >
            <Users className="h-4 w-4" /> Jade Sanctuary
          </button>
          <button
            onClick={() => {
              onClose();
              onOpenCreator();
            }}
            className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-[#F5F2EB] hover:bg-white/15"
          >
            <Hammer className="h-4 w-4 text-[#E9B44C]" /> Course Studio
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'All'],
                ['rift_run', 'Rift Run'],
                ['circuit', 'The Circuit'],
                ['unknown', 'The Unknown'],
                ['community', 'Community'],
                ['favorites', 'Favorites'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tab === id ? 'bg-[#E9B44C] text-[#14213D]' : 'bg-white/5 text-[#CBD5E1] hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9FB3C8]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search courses..."
                className="w-44 rounded-lg border border-white/15 bg-black/25 py-1.5 pr-2.5 pl-8 text-xs text-[#F5F2EB] outline-none focus:border-[#1EA8A8]"
              />
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as 'featured' | 'popular' | 'new')}
              className="rounded-lg border border-white/15 bg-black/25 px-2.5 py-1.5 text-xs text-[#E8DFD1] outline-none"
            >
              <option value="featured">Featured</option>
              <option value="popular">Most Played</option>
              <option value="new">Newest</option>
            </select>
          </div>
        </div>

        {/* Courses grid */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#9FB3C8]">Loading experiences…</div>
          ) : visible.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#9FB3C8]">
              {tab === 'favorites'
                ? 'No favorited courses yet. Click the heart icon on any course to bookmark it.'
                : 'No published courses match your filter yet.'}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {visible.map((c) => {
                const isFav = favSet.has(c.mapId);
                return (
                  <div
                    key={`${c.mapId}_v${c.version}`}
                    className="flex flex-col justify-between rounded-xl border border-white/12 bg-white/[0.04] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#F5F2EB]">{c.title}</span>
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#E9B44C]">
                              {c.difficulty}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#9FB3C8]">
                            {c.authorName} · v{c.version}
                            {c.lapsTotal ? ` · ${c.lapsTotal} Laps` : ''}
                          </div>
                        </div>
                        <button
                          onClick={() => onToggleFavorite(c.mapId)}
                          className="rounded-lg p-1.5 hover:bg-white/10"
                          aria-label={isFav ? 'Remove favorite' : 'Favorite course'}
                        >
                          <Heart className={`h-4 w-4 ${isFav ? 'fill-[#E07A5F] text-[#E07A5F]' : 'text-[#9FB3C8]'}`} />
                        </button>
                      </div>
                      {c.subtitle && <p className="mt-2 text-xs text-[#CBD5E1]">{c.subtitle}</p>}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                      <div className="flex items-center gap-3 text-[11px] text-[#9FB3C8] tabular-nums">
                        <span className="flex items-center gap-1">
                          <Flag className="h-3 w-3 text-[#1EA8A8]" /> {c.playsCount} runs
                        </span>
                        <span>PB {fmtMs(c.bestTimeMs)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => launchItem(c, false)}
                          className="flex items-center gap-1 rounded-lg bg-[#1EA8A8] px-3 py-1.5 text-xs font-semibold text-[#0E1726] hover:bg-[#28bfbf]"
                        >
                          <Play className="h-3 w-3" /> {c.category === 'unknown' ? 'Enter' : 'Play'}
                        </button>
                        {c.category !== 'unknown' && (
                          <button
                            onClick={() => launchItem(c, true)}
                            className="rounded-lg border border-[#E9B44C]/40 bg-[#E9B44C]/15 px-2.5 py-1.5 text-xs font-semibold text-[#E9B44C] hover:bg-[#E9B44C]/25"
                          >
                            Queue
                          </button>
                        )}
                      </div>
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
}
