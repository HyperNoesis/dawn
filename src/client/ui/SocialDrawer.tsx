import React, { useEffect, useState } from 'react';
import { Flag, Search, ShieldBan, UserPlus, X } from 'lucide-react';
import type { FriendRecord, GameInvite, ReportRecord } from '../../shared/types';
import { apiClient } from '../net/apiClient';

interface SocialDrawerProps {
  open: boolean;
  onClose: () => void;
  currentRoomCode?: string;
  invites: GameInvite[];
  onInviteFriend: (friendId: string) => void;
  onAcceptInvite: (inviteId: string) => void;
  onDeclineInvite: (inviteId: string) => void;
  onCreatePrivateRoom: () => void;
  onJoinRoomCode: (code: string) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn') => void;
  currentMatchId?: string | null;
  currentMapId?: string | null;
}

export const SocialDrawer: React.FC<SocialDrawerProps> = ({
  open,
  onClose,
  currentRoomCode,
  invites,
  onInviteFriend,
  onAcceptInvite,
  onDeclineInvite,
  onCreatePrivateRoom,
  onJoinRoomCode,
  onNotify,
  currentMatchId,
  currentMapId,
}) => {
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ userId: string; username: string; displayName: string; accentColor: string; level: number }>
  >([]);
  const [joinCode, setJoinCode] = useState('');
  const [reportTarget, setReportTarget] = useState<{ userId: string; name: string } | null>(null);
  const [reportReason, setReportReason] = useState<ReportRecord['reason']>('griefing');

  const refreshFriends = async () => {
    setLoading(true);
    try {
      const res = await apiClient.getFriends();
      setFriends(res.friends);
    } catch {
      // handled silently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) void refreshFriends();
  }, [open]);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const res = await apiClient.searchPlayers(searchQuery.trim());
      setSearchResults(res.players);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Search failed', 'warn');
    }
  };

  const handleAddFriend = async (target: string) => {
    try {
      await apiClient.sendFriendRequest(target);
      onNotify('Friend request sent.', 'success');
      await refreshFriends();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add friend', 'warn');
    }
  };

  const handleRespond = async (friendId: string, accept: boolean) => {
    try {
      const res = await apiClient.respondFriendRequest(friendId, accept);
      setFriends(res.friends);
      onNotify(accept ? 'Friend accepted.' : 'Request declined.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to respond', 'warn');
    }
  };

  const handleBlock = async (friendId: string) => {
    try {
      const res = await apiClient.blockPlayer(friendId);
      setFriends(res.friends);
      onNotify('Player blocked.', 'info');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to block', 'warn');
    }
  };

  const handleSubmitReport = async () => {
    if (!reportTarget) return;
    try {
      await apiClient.submitReport({
        targetUserId: reportTarget.userId,
        matchId: currentMatchId ?? null,
        mapId: currentMapId ?? null,
        reason: reportReason,
        detailCode: 'social_drawer',
      });
      onNotify('Report recorded for review.', 'info');
      setReportTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not submit report', 'warn');
    }
  };

  const accepted = friends.filter((f) => f.status === 'accepted');
  const incoming = friends.filter((f) => f.status === 'pending_incoming');
  const outgoing = friends.filter((f) => f.status === 'pending_outgoing');

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-[#0D1117] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-[#F0F6FC]" style={{ fontFamily: 'var(--font-display)' }}>
              Friends &amp; Private Rooms
            </h2>
            <p className="text-xs text-slate-400">Accepted friends only · Invites expire in 5 min</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            aria-label="Close friends panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto district-scroll p-5 space-y-6">
          {/* Private Room Controls */}
          <section className="space-y-3 pb-5 border-b border-white/10">
            <h3 className="text-sm font-semibold text-slate-200">Private Match Room</h3>
            {currentRoomCode ? (
              <div className="p-3 rounded-lg bg-[#161B22] border border-amber-500/35 flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-400">Active Room Code</p>
                  <p className="text-xl font-mono font-semibold tracking-wider text-amber-400 tabular-nums">
                    {currentRoomCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(currentRoomCode).catch(() => {});
                    onNotify('Room code copied.', 'success');
                  }}
                  className="px-3 py-2 text-xs font-medium rounded-lg bg-white/10 hover:bg-white/15 text-white whitespace-nowrap shrink-0"
                >
                  Copy Code
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onCreatePrivateRoom}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F14] font-semibold text-sm transition-colors"
              >
                Create Private Room
              </button>
            )}

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 4) {
                  onJoinRoomCode(joinCode.trim().toUpperCase());
                  setJoinCode('');
                  onClose();
                }
              }}
            >
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 8))}
                placeholder="Enter room code"
                className="flex-1 min-h-[44px] px-3 rounded-lg bg-[#161B22] border border-white/10 text-sm font-mono text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white whitespace-nowrap shrink-0"
              >
                Join
              </button>
            </form>
          </section>

          {/* Pending Room Invites */}
          {invites.length > 0 && (
            <section className="space-y-2 pb-5 border-b border-white/10">
              <h3 className="text-sm font-semibold text-amber-400">Pending Invites</h3>
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="p-3 rounded-lg bg-[#161B22] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{inv.senderName}</p>
                    <p className="text-xs text-slate-400 font-mono">Room {inv.roomCode}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onAcceptInvite(inv.id);
                        onClose();
                      }}
                      className="min-h-[36px] px-3 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#0B0F14] text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineInvite(inv.id)}
                      className="min-h-[36px] px-3 rounded-md bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Find Players */}
          <section className="space-y-3 pb-5 border-b border-white/10">
            <h3 className="text-sm font-semibold text-slate-200">Add Friend</h3>
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search username"
                className="flex-1 min-h-[44px] px-3 rounded-lg bg-[#161B22] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-white flex items-center justify-center"
                aria-label="Search players"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="space-y-2 pt-1">
                {searchResults.map((p) => (
                  <div key={p.userId} className="flex items-center justify-between py-2 border-b border-white/5 last:border-0">
                    <div>
                      <p className="text-sm font-medium text-white">{p.displayName}</p>
                      <p className="text-xs text-slate-400">
                        @{p.username} · Level {p.level}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddFriend(p.username)}
                      className="min-h-[36px] px-3 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Incoming Requests */}
          {incoming.length > 0 && (
            <section className="space-y-2 pb-5 border-b border-white/10">
              <h3 className="text-sm font-semibold text-slate-200">Friend Requests</h3>
              {incoming.map((f) => (
                <div key={f.friendId} className="flex items-center justify-between py-2">
                  <div>
                    <p className="text-sm font-medium text-white">{f.displayName}</p>
                    <p className="text-xs text-slate-400">@{f.username}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleRespond(f.friendId, true)}
                      className="px-3 py-1.5 rounded-md bg-emerald-500 text-[#0B0F14] text-xs font-semibold"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespond(f.friendId, false)}
                      className="px-3 py-1.5 rounded-md bg-white/10 text-slate-200 text-xs font-medium"
                    >
                      Ignore
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Accepted Friends */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">
              Accepted Friends ({accepted.length})
            </h3>
            {loading ? (
              <p className="text-xs text-slate-400 py-2">Loading friends…</p>
            ) : accepted.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                No accepted friends yet. Open a second browser tab with another username to test live multiplayer and invites.
              </p>
            ) : (
              accepted.map((f) => (
                <div key={f.friendId} className="flex items-center justify-between py-2.5 border-b border-white/5 last:border-0 gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{f.displayName}</p>
                    <p className="text-xs text-slate-400 truncate">@{f.username}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onInviteFriend(f.friendId)}
                      className="min-h-[34px] px-3 rounded-md bg-amber-500 hover:bg-amber-400 text-[#0B0F14] text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Invite
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTarget({ userId: f.friendId, name: f.displayName })}
                      className="w-8 h-8 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-400"
                      aria-label={`Report ${f.displayName}`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBlock(f.friendId)}
                      className="w-8 h-8 rounded-md hover:bg-red-500/20 flex items-center justify-center text-slate-400 hover:text-red-300"
                      aria-label={`Block ${f.displayName}`}
                    >
                      <ShieldBan className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}

            {outgoing.length > 0 && (
              <div className="pt-3 text-xs text-slate-500">
                Pending sent: {outgoing.map((o) => `@${o.username}`).join(', ')}
              </div>
            )}
          </section>

          {/* Inline report dialog */}
          {reportTarget && (
            <section className="p-4 rounded-lg bg-[#161B22] border border-red-500/30 space-y-3">
              <p className="text-sm font-medium text-white">Report {reportTarget.name}</p>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportRecord['reason'])}
                className="w-full min-h-[40px] px-3 rounded-md bg-[#0D1117] border border-white/10 text-sm text-white"
              >
                <option value="griefing">Griefing / disruption</option>
                <option value="exploiting">Cheating / exploiting</option>
                <option value="inappropriate_name">Inappropriate name</option>
                <option value="harassment">Harassment</option>
              </select>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-3 py-1.5 text-xs rounded-md bg-white/10 text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitReport}
                  className="px-3 py-1.5 text-xs rounded-md bg-red-500 text-white font-semibold"
                >
                  Submit Report
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
