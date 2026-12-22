import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Check,
  Compass,
  Download,
  Ghost,
  Hammer,
  LogOut,
  MessageSquare,
  Play,
  Settings,
  Trophy,
  User,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { EMOTE_LABELS, QUICK_MESSAGES } from './shared/cosmetics';
import type { CourseManifest } from './shared/courseManifest';
import type { ServerMessage } from './shared/protocol';
import {
  DEFAULT_USER_SETTINGS,
  type AchievementItem,
  type EmoteId,
  type GameInvite,
  type GameMode,
  type MatchResultRecord,
  type PlayerProfile,
  type PlayerStats,
  type PresetQuickMessageId,
  type RaceSnapshot,
  type UserSettings,
} from './shared/types';
import { DistrictAudioBus } from './client/audio/audioBus';
import type {
  DistrictSceneController,
  ActivePortalHint,
  LiveHudMetrics,
} from './client/engine/districtScene';
import { checkWebGLSupport } from './client/engine/webgl';
import { apiClient } from './client/net/apiClient';
import { DistrictNetworkClient, type ConnectionState } from './client/net/networkClient';
const CreatorStudio = lazy(() => import('./client/ui/CreatorStudio').then((m) => ({ default: m.CreatorStudio })));
import { DiscoverModal } from './client/ui/DiscoverModal';
import { LeaderboardsDrawer } from './client/ui/LeaderboardsDrawer';
import { MobileControls } from './client/ui/MobileControls';
import { ProfileDrawer } from './client/ui/ProfileDrawer';
import { SettingsDrawer } from './client/ui/SettingsDrawer';
import { SocialDrawer } from './client/ui/SocialDrawer';
import { formatRaceTime, formatShortDuration } from './client/ui/format';

type AppScreen = 'boot' | 'auth' | 'loading' | 'playing' | 'unsupported';

const SETTINGS_STORAGE_KEY = 'genesis_district_settings_v1';

function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_SETTINGS;
    return { ...DEFAULT_USER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_USER_SETTINGS;
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<DistrictSceneController | null>(null);
  const netRef = useRef<DistrictNetworkClient | null>(null);
  const audioRef = useRef<DistrictAudioBus | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const mobileMoveRef = useRef({ x: 0, y: 0 });
  const mobileJumpRef = useRef(false);
  const mobileDashRef = useRef(false);
  const mobileSlideRef = useRef(false);
  const camDragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const [screen, setScreen] = useState<AppScreen>('boot');
  const [unsupportedReason, setUnsupportedReason] = useState('');
  const [settings, setSettings] = useState<UserSettings>(() => loadUserSettings());
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  // Auth & profile state (token held strictly in memory, never localStorage)
  const [authModeLabel, setAuthModeLabel] = useState<'standalone_dev' | 'supabase_jwt'>('standalone_dev');
  const [usernameInput, setUsernameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authFlow, setAuthFlow] = useState<'sign_in' | 'sign_up'>('sign_in');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);

  // Network & room state
  const [connState, setConnState] = useState<ConnectionState>('disconnected');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [region, setRegion] = useState('eu-west');
  const [currentMode, setCurrentMode] = useState<GameMode>('plaza');
  const [currentManifest, setCurrentManifest] = useState<CourseManifest | null>(null);
  const [currentRoomCode, setCurrentRoomCode] = useState<string | undefined>(undefined);
  const [isHost, setIsHost] = useState(false);
  const [snapshot, setSnapshot] = useState<RaceSnapshot | null>(null);
  const [readyStates, setReadyStates] = useState<Record<string, boolean>>({});
  const [raceResults, setRaceResults] = useState<MatchResultRecord[] | null>(null);
  const [savedGhostRunId, setSavedGhostRunId] = useState<string | null>(null);
  const [queueState, setQueueState] = useState<{
    queued: boolean;
    waitingCount: number;
    minPlayers: number;
    elapsedMs: number;
  } | null>(null);
  const [invites, setInvites] = useState<GameInvite[]>([]);
  const [contextLost, setContextLost] = useState(false);

  // Live HUD metrics
  const [hud, setHud] = useState<LiveHudMetrics>({
    dashCooldownRatio: 0,
    dashReady: true,
    speed: 0,
    grounded: true,
    activePortal: null,
    checkpointOrder: 0,
    checkpointTotal: 0,
    hazardWarning: false,
    fps: 60,
    elapsedRaceMs: 0,
    flowScore: 0,
    flowTier: 0,
    sliding: false,
    wallRunning: 0,
    boostActive: false,
    lap: 1,
    lapsTotal: 1,
    driftCharge: 0,
    isCircuit: false,
    isCoop: false,
    coopSwitchesActive: 0,
    coopSwitchesTotal: 0,
    coopRelicsCollected: 0,
    coopRelicsTotal: 0,
    sanctuaryUnlocked: false,
  });

  // Panels & banners
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [leaderboardsOpen, setLeaderboardsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'info' | 'success' | 'warn' } | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showBanner = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    setBanner({ text, tone });
    if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = setTimeout(() => setBanner(null), 3200);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const me = await apiClient.getMe();
      setProfile(me.profile);
      setStats(me.stats);
      setAchievements(me.achievements);
      if (sceneRef.current) {
        sceneRef.current.setLocalIdentity(me.profile.userId, me.profile.displayName, me.profile.cosmetics);
      }
    } catch {
      // non-fatal
    }
  }, []);

  // Boot capability check + config fetch
  useEffect(() => {
    const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(touch);

    const gl = checkWebGLSupport();
    if (!gl.supported) {
      setUnsupportedReason(gl.reason ?? 'WebGL2 is required to render Genesis: The District.');
      setScreen('unsupported');
      return;
    }

    apiClient
      .getConfig()
      .then((cfg) => {
        setAuthModeLabel(cfg.authMode);
        setRegion(cfg.region);
      })
      .catch(() => {
        // server starting up
      })
      .finally(() => {
        setScreen('auth');
      });
  }, []);

  // Persist non-sensitive UI preferences locally
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
    sceneRef.current?.updateSettings(settings);
    audioRef.current?.updateSettings(settings);
  }, [settings]);

  // Helper to push merged keyboard + touch inputs into Babylon controller
  const pushInput = useCallback(() => {
    if (!sceneRef.current) return;
    const k = keysRef.current;
    let mx = mobileMoveRef.current.x;
    let my = mobileMoveRef.current.y;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) my += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) my -= 1;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    sceneRef.current.setInput({
      moveX: mx,
      moveY: my,
      jumpPressed: k.has('Space') || mobileJumpRef.current,
      dashPressed: k.has('ShiftLeft') || k.has('ShiftRight') || mobileDashRef.current,
      slidePressed: k.has('KeyC') || k.has('ControlLeft') || mobileSlideRef.current,
    });
  }, []);

  const triggerPortalAction = useCallback(
    (portal: ActivePortalHint) => {
      if (!netRef.current) return;
      if (portal.mode === 'rift_run_public') {
        netRef.current.queueRiftRun();
        showBanner('Joined Rift Run matchmaking queue.', 'info');
      } else if (portal.mode === 'practice') {
        netRef.current.joinRoom('practice', { mapId: 'first_light', mapVersion: 1 });
      } else if (portal.mode === 'daily_rift') {
        netRef.current.joinRoom('daily_rift');
      } else if (portal.mode === 'circuit_race') {
        netRef.current.joinRoom('circuit_trial', { mapId: 'solaris_loop', mapVersion: 1 });
      } else if (portal.mode === 'unknown_coop') {
        netRef.current.joinRoom('unknown_coop', { mapId: 'jade_sanctuary', mapVersion: 1 });
      } else if (portal.mode === 'creator_hub') {
        setCreatorOpen(true);
      }
    },
    [showBanner]
  );

  // Mount Babylon scene & WebSocket client once player enters Game Mode
  useEffect(() => {
    if (screen !== 'playing' || !profile || !canvasRef.current) return;
    const me = profile;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    // The 3D engine is a large chunk: load it only once the player actually enters the world.
    void import('./client/engine/districtScene').then(({ DistrictSceneController: Scene }) => {
      if (!cancelled) cleanup = mount(Scene);
    });
    return () => { cancelled = true; cleanup?.(); };

    function mount(Scene: typeof import('./client/engine/districtScene').DistrictSceneController): () => void {
    const profile = me;
    const audio = new DistrictAudioBus();
    audio.updateSettings(settings);
    audioRef.current = audio;

    const net = new DistrictNetworkClient();
    netRef.current = net;
    apiClient.onTokenRefresh = (token) => net.setAuthToken(token);

    const scene = new Scene({
      canvas: canvasRef.current!,
      audio,
      settings,
      onSendInput: (frame) => net.sendInput(frame),
      onHudUpdate: (metrics) => setHud(metrics),
      onEventBanner: (text, tone) => showBanner(text, tone),
      onContextLost: (lost) => setContextLost(lost),
    });
    scene.setLocalIdentity(profile.userId, profile.displayName, profile.cosmetics);
    sceneRef.current = scene;

    net.onStateChange = (state) => setConnState(state);
    net.onPing = (rtt) => setRttMs(rtt);
    net.onMessage = async (msg: ServerMessage) => {
      switch (msg.type) {
        case 'auth.ok': {
          setRegion(msg.region);
          setInvites(msg.pendingInvites);
          net.joinRoom('plaza');
          // Invite links (?join=CODE) and Me page links (?mode=...). The Plaza stays as the fallback.
          const q = new URLSearchParams(window.location.search);
          const code = (q.get('join') ?? '').toUpperCase();
          const mode = q.get('mode');
          if (/^[A-Z0-9-]{3,16}$/.test(code)) net.joinRoom('rift_run_private', { roomCode: code });
          else if (mode === 'rift') net.queueRiftRun();
          else if (mode === 'circuit') net.joinRoom('circuit_trial', { mapId: 'solaris_loop', mapVersion: 1 });
          else if (mode === 'unknown') net.joinRoom('unknown_coop', { mapId: 'jade_sanctuary', mapVersion: 1 });
          else if (mode === 'daily') net.joinRoom('daily_rift');
          else if (mode === 'studio') setCreatorOpen(true);
          if (code || mode) window.history.replaceState(null, '', window.location.pathname);
          break;
        }
        case 'room.joined': {
          setCurrentMode(msg.mode);
          setCurrentManifest(msg.manifest);
          setCurrentRoomCode(msg.roomCode);
          setIsHost(msg.isHost);
          setRaceResults(null);
          setSavedGhostRunId(null);
          setQueueState(null);
          net.setRoomSession(msg.roomId, msg.sessionToken);
          scene.loadManifest(msg.manifest, msg.serverTick, msg.mode);

          // Automatically load best verified ghost for Daily Rift / Practice / Circuit Trial!
          if (msg.mode === 'daily_rift' || msg.mode === 'practice' || msg.mode === 'circuit_trial') {
            try {
              const gList = await apiClient.listGhosts(msg.manifest.mapId);
              if (gList.ghosts.length > 0) {
                const { ghost } = await apiClient.getGhost(gList.ghosts[0].runId);
                scene.setGhostReplay(ghost);
                showBanner(`Loaded ghost: ${ghost.displayName} (${formatRaceTime(ghost.durationMs)})`, 'info');
              } else {
                scene.setGhostReplay(null);
              }
            } catch {
              scene.setGhostReplay(null);
            }
          } else if (msg.mode === 'plaza') {
            scene.setGhostReplay(null);
            apiClient
              .getLeaderboards('first_light')
              .then((res) => {
                scene.setPlazaLeaderboard(
                  res.entries.slice(0, 6).map((e) => ({
                    rank: Number(e.rank ?? 0),
                    displayName: String(e.displayName ?? 'Runner'),
                    valueLabel: typeof e.finishMs === 'number' ? formatRaceTime(e.finishMs) : '—',
                  }))
                );
              })
              .catch(() => {});
          }
          break;
        }
        case 'room.snapshot': {
          setSnapshot(msg.snapshot);
          if (msg.readyStates) setReadyStates(msg.readyStates);
          if (msg.hostId) setIsHost(msg.hostId === profile.userId);
          scene.applySnapshot(msg.snapshot);
          break;
        }
        case 'race.finished': {
          setRaceResults(msg.results);
          setSavedGhostRunId(msg.ghostSavedRunId ?? null);
          audio.playFinish();
          void refreshProfile();
          break;
        }
        case 'coop.event': {
          if (msg.kind === 'switch_activated') {
            audio.playSwitch();
            showBanner(`Switch Activated: ${msg.label}`, 'info');
          } else if (msg.kind === 'relic_collected') {
            audio.playRelic();
            showBanner(`Relic Recovered: ${msg.label}`, 'success');
          } else {
            audio.playFinish();
            showBanner(msg.label, 'success');
          }
          break;
        }
        case 'queue.status': {
          setQueueState(
            msg.queued
              ? {
                  queued: true,
                  waitingCount: msg.waitingCount,
                  minPlayers: msg.minPlayers,
                  elapsedMs: msg.elapsedMs,
                }
              : null
          );
          break;
        }
        case 'invite.received': {
          setInvites((cur) => [msg.invite, ...cur.filter((i) => i.id !== msg.invite.id)]);
          showBanner(`Invite from ${msg.invite.senderName} · Room ${msg.invite.roomCode}`, 'info');
          break;
        }
        case 'invite.updated': {
          setInvites((cur) => cur.filter((i) => i.id !== msg.invite.id));
          break;
        }
        case 'player.reconnect': {
          showBanner(
            msg.accepted ? 'Reconnected to active match.' : msg.reason ?? 'Could not reconnect.',
            msg.accepted ? 'success' : 'warn'
          );
          break;
        }
        case 'system.error': {
          if (msg.code === 'ROOM_NOT_AVAILABLE') net.joinRoom('plaza');
          showBanner(msg.message, 'warn');
          break;
        }
      }
    };

    const token = apiClient.getToken();
    if (token) {
      net.connect(token);
    }

    // Keyboard & Pointer bindings
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      audio.startAmbient();
      keysRef.current.add(e.code);
      pushInput();

      if (e.code === 'Escape') {
        setDiscoverOpen(false);
        setSocialOpen(false);
        setLeaderboardsOpen(false);
        setProfileOpen(false);
        setSettingsOpen(false);
        setQuickMenuOpen(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      pushInput();
    };
    const onBlur = () => {
      keysRef.current.clear();
      mobileMoveRef.current = { x: 0, y: 0 };
      mobileJumpRef.current = false;
      mobileDashRef.current = false;
      mobileSlideRef.current = false;
      pushInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // Optional Gamepad API polling loop (left stick move, right stick look, A jump, B/X dash, LB/LT slide)
    let gpRaf = 0;
    const pollGamepad = () => {
      const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
      const pad = pads?.[0];
      if (pad && sceneRef.current) {
        const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : v);
        const gx = dz(pad.axes[0] ?? 0);
        const gy = -dz(pad.axes[1] ?? 0);
        const rx = dz(pad.axes[2] ?? 0);
        const ry = dz(pad.axes[3] ?? 0);
        if (Math.abs(rx) > 0 || Math.abs(ry) > 0) {
          sceneRef.current.adjustCamera(rx * 0.045, ry * 0.03);
        }
        const gpJump = Boolean(pad.buttons[0]?.pressed);
        const gpDash = Boolean(pad.buttons[1]?.pressed || pad.buttons[2]?.pressed);
        const gpSlide = Boolean(pad.buttons[4]?.pressed || pad.buttons[6]?.pressed);
        if (Math.abs(gx) > 0 || Math.abs(gy) > 0 || gpJump || gpDash || gpSlide) {
          sceneRef.current.setInput({
            moveX: gx,
            moveY: gy,
            jumpPressed: gpJump,
            dashPressed: gpDash,
            slidePressed: gpSlide,
          });
        }
      }
      gpRaf = requestAnimationFrame(pollGamepad);
    };
    gpRaf = requestAnimationFrame(pollGamepad);

    return () => {
      cancelAnimationFrame(gpRaf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      net.disconnect();
      scene.dispose();
      audio.dispose();
      netRef.current = null;
      sceneRef.current = null;
      audioRef.current = null;
    };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, profile?.userId]);

  // Handle E / Enter portal interaction key inside The Plaza
  useEffect(() => {
    if (screen !== 'playing') return;
    const onInteract = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if ((e.code === 'KeyE' || e.code === 'Enter') && currentMode === 'plaza' && hud.activePortal) {
        triggerPortalAction(hud.activePortal);
      }
    };
    window.addEventListener('keydown', onInteract);
    return () => window.removeEventListener('keydown', onInteract);
  }, [screen, currentMode, hud.activePortal, triggerPortalAction]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (import.meta.env.PROD || authModeLabel === 'supabase_jwt') {
        const email = emailInput.trim().toLowerCase();
        if (!email || !passwordInput) throw new Error('Enter your email and password.');
        const authResult = authFlow === 'sign_up'
          ? await apiClient.signUpWithSupabase(email, passwordInput)
          : await apiClient.signInWithSupabase(email, passwordInput);

        if (!authResult.access_token) {
          if (authFlow === 'sign_up') {
            setAuthError('Account created. Check your email to confirm it, then return here and sign in.');
            setAuthFlow('sign_in');
            return;
          }
          throw new Error('Supabase did not return an active session. Confirm your email, then try signing in again.');
        }

        apiClient.setSupabaseSession(authResult.access_token, authResult.refresh_token, authResult.expires_in);
        const me = await apiClient.getMe();
        setProfile(me.profile);
        setStats(me.stats);
        setAchievements(me.achievements);
        setPasswordInput('');
        setScreen('playing');
      } else {
        const cleaned = usernameInput.trim();
        if (cleaned.length < 2) throw new Error('Enter a callsign of at least 2 characters.');
        const res = await apiClient.createDevSession(cleaned, cleaned);
        apiClient.setToken(res.token);
        setProfile(res.profile);
        setStats(res.stats);
        const me = await apiClient.getMe();
        setAchievements(me.achievements);
        setScreen('playing');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to start session.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChallengeGhost = async (runId: string, mapId: string, mapVersion: number) => {
    if (!netRef.current || !sceneRef.current) return;
    try {
      const { ghost } = await apiClient.getGhost(runId);
      netRef.current.joinRoom('ghost_challenge', { mapId, mapVersion, ghostRunId: runId });
      setTimeout(() => {
        sceneRef.current?.setGhostReplay(ghost);
      }, 220);
      showBanner(`Racing ghost of ${ghost.displayName} (${formatRaceTime(ghost.durationMs)})`, 'info');
    } catch (err) {
      showBanner(err instanceof Error ? err.message : 'Could not load ghost replay.', 'warn');
    }
  };

  const handleReturnToPlaza = () => {
    setRaceResults(null);
    setExitConfirmOpen(false);
    netRef.current?.joinRoom('plaza');
  };

  const handleLeaveGameMode = () => {
    netRef.current?.disconnect();
    apiClient.setToken(null);
    setProfile(null);
    setStats(null);
    setRaceResults(null);
    setQueueState(null);
    setExitConfirmOpen(false);
    setScreen('auth');
  };

  // ---- Screen: Unsupported WebGL ----
  if (screen === 'unsupported') {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#0B0F14] text-[#F0F6FC]">
        <div className="max-w-md w-full p-8 rounded-xl bg-[#161B22] border border-white/10 space-y-4">
          <h1 className="text-2xl font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            Graphics Support Required
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">{unsupportedReason}</p>
          <p className="text-xs text-slate-400">
            Enable hardware acceleration or open Genesis: The District in a modern WebGL2-capable browser.
          </p>
        </div>
      </div>
    );
  }

  // ---- Screen: Boot / Auth Entry ----
  if (screen === 'boot' || screen === 'auth') {
    return (
      <div className="relative w-full h-full flex items-center justify-center bg-[#14213D] text-[#F5F2EB] overflow-hidden p-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(232,223,209,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(232,223,209,0.12) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#1EA8A8]/20 via-transparent to-transparent" />

        <main className="relative z-10 w-full max-w-md space-y-7">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wider text-[#E9B44C] uppercase">
              Genesis · Standalone Multiplayer World
            </p>
            <h1
              className="text-4xl sm:text-5xl font-semibold tracking-tight text-[#F5F2EB]"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              The District
            </h1>
            <p className="text-sm text-[#E8DFD1]/85 leading-relaxed max-w-sm">
              Explore a sunlit futuristic metropolis. Race Rift Run parkour, drift The Circuit, solve The Unknown co-op sanctuary, and build 3D courses.
            </p>
          </div>

          {screen === 'boot' ? (
            <p className="text-sm text-[#9FB3C8]">Checking WebGL2 capability…</p>
          ) : (
            <form
              onSubmit={handleSignIn}
              className="p-6 rounded-xl bg-[#101A30] border border-[#E9B44C]/25 space-y-4 shadow-2xl"
            >
              {import.meta.env.PROD || authModeLabel === 'supabase_jwt' ? (
                <>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#E8DFD1]">Email address</span>
                    <input type="email" autoComplete="email" required autoFocus value={emailInput} onChange={(e) => setEmailInput(e.target.value)} placeholder="you@example.com" className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#14213D] border border-white/15 text-sm text-white placeholder:text-[#9FB3C8]/60 focus:border-[#1EA8A8] focus:outline-none" />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#E8DFD1]">Password</span>
                    <input type="password" autoComplete={authFlow === 'sign_up' ? 'new-password' : 'current-password'} required minLength={8} maxLength={128} value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} placeholder="At least 8 characters" className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#14213D] border border-white/15 text-sm text-white placeholder:text-[#9FB3C8]/60 focus:border-[#1EA8A8] focus:outline-none" />
                  </label>
                  {authFlow === 'sign_up' && (
                    <label className="flex items-start gap-2 text-xs text-[#E8DFD1]">
                      <input type="checkbox" required className="mt-0.5 h-4 w-4" />
                      <span>I am 13 or older. If I am under 18, a parent or guardian allows me to play.</span>
                    </label>
                  )}
                  {import.meta.env.PROD && authModeLabel !== 'supabase_jwt' && (
                    <p className="text-xs text-[#E9B44C] leading-relaxed">Production authentication is not configured on the server. Set SUPABASE_URL and SUPABASE_ANON_KEY, plus the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY build variables, then redeploy.</p>
                  )}
                  <button type="button" onClick={() => { setAuthFlow(authFlow === 'sign_in' ? 'sign_up' : 'sign_in'); setAuthError(''); }} className="text-xs text-[#55C7C4] hover:text-white transition-colors">
                    {authFlow === 'sign_in' ? 'New runner? Create an account' : 'Already registered? Sign in'}
                  </button>
                </>
              ) : (
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#E8DFD1]">Runner Callsign</span>
                  <input type="text" autoFocus value={usernameInput} onChange={(e) => setUsernameInput(e.target.value)} placeholder="Enter username (e.g. aria)" maxLength={20} className="w-full min-h-[46px] px-3.5 rounded-lg bg-[#14213D] border border-white/15 text-sm text-white placeholder:text-[#9FB3C8]/60 focus:border-[#1EA8A8] focus:outline-none" />
                </label>
              )}

              {authError && <p className="text-xs text-[#E07A5F]">{authError}</p>}

              <button
                type="submit"
                disabled={authBusy || (import.meta.env.PROD && authModeLabel !== 'supabase_jwt')}
                className="w-full min-h-[48px] px-4 rounded-lg bg-[#E9B44C] hover:bg-[#f0c264] disabled:opacity-60 text-[#14213D] font-bold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                {authBusy ? 'Entering The Plaza…' : authFlow === 'sign_up' && (import.meta.env.PROD || authModeLabel === 'supabase_jwt') ? 'Create Account' : 'Enter The District'}
              </button>

              <p className="text-xs text-[#9FB3C8] leading-relaxed">
                Identity:{' '}
                <span className="text-[#E8DFD1] font-medium">
                  {authModeLabel === 'supabase_jwt' ? 'Supabase Auth' : 'Local Development Identity'}
                </span>
                {import.meta.env.PROD ? '. Accounts are authenticated by your Supabase project.' : '. Development callsigns are temporary and not suitable for public accounts.'}
              </p>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9FB3C8]">
              <span>WASD Move</span>
              <span>Space Jump</span>
              <span>C Slide</span>
              <span>Shift Dash</span>
              <span>E Portal</span>
            </div>
            <a
              href="/api/download/source-zip"
              download="genesis-the-district-standalone.zip"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E9B44C] hover:text-[#f0c264] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download full ZIP
            </a>
          </div>
        </main>
      </div>
    );
  }

  // ---- Screen: Active 3D Game World ----
  const isRaceMode = currentMode !== 'plaza';
  const mySnapshot = snapshot?.players.find((p) => p.playerId === profile?.userId);
  const myReady = profile ? readyStates[profile.userId] ?? false : false;
  const activePlayersCount = snapshot?.players.length ?? 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0F14] text-[#F0F6FC]">
      {/* Full-viewport Babylon.js WebGL2 Canvas */}
      <canvas
        ref={canvasRef}
        className="block w-full h-full outline-none touch-none"
        onPointerDown={(e) => {
          if (e.button === 0 || e.pointerType === 'mouse') {
            camDragRef.current = { active: true, x: e.clientX, y: e.clientY };
          }
          audioRef.current?.startAmbient();
        }}
        onPointerMove={(e) => {
          if (camDragRef.current.active && sceneRef.current) {
            const dx = e.clientX - camDragRef.current.x;
            const dy = e.clientY - camDragRef.current.y;
            camDragRef.current.x = e.clientX;
            camDragRef.current.y = e.clientY;
            sceneRef.current.adjustCamera(dx * 0.0055, dy * 0.004);
          }
        }}
        onPointerUp={() => {
          camDragRef.current.active = false;
        }}
        onPointerLeave={() => {
          camDragRef.current.active = false;
        }}
      />

      {/* WebGL Context Lost Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6">
          <div className="max-w-sm p-6 rounded-xl bg-[#161B22] border border-white/10 text-center space-y-2">
            <p className="text-base font-semibold text-white">Graphics Context Interrupted</p>
            <p className="text-xs text-slate-400">Waiting for WebGL recovery…</p>
          </div>
        </div>
      )}

      {/* Top HUD Bar (3 clean zones, zero clutter) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start flex-wrap gap-2 justify-between gap-4 p-3 sm:p-4">
        {/* Top-left: Course / Zone indicator */}
        <div className="pointer-events-auto px-3.5 py-2 rounded-lg bg-[#0B0F14]/75 border border-white/10 backdrop-blur-sm max-w-[44vw]">
          <p className="text-sm font-semibold text-white truncate" style={{ fontFamily: 'var(--font-display)' }}>
            {currentManifest?.title ?? 'The Plaza'}
          </p>
          <p className="text-[11px] text-slate-300 font-mono tabular-nums truncate">
            {isRaceMode
              ? `CP ${hud.checkpointOrder}/${hud.checkpointTotal} · ${currentMode.replace(/_/g, ' ')}`
              : `${mySnapshot?.zone ?? 'Central Plaza'} · ${activePlayersCount} in hub`}
          </p>
        </div>

        {/* Top-center: Countdown / Race Clock */}
        {isRaceMode && snapshot && (
          <div className="pointer-events-none px-4 py-2 rounded-lg bg-[#0B0F14]/80 border border-white/15 backdrop-blur-sm text-center min-w-[104px]">
            {snapshot.phase === 'COUNTDOWN' ? (
              <p className="text-2xl font-mono font-bold text-amber-400 tabular-nums leading-none">
                {snapshot.countdownSecondsLeft > 0 ? snapshot.countdownSecondsLeft : 'GO'}
              </p>
            ) : (
              <p className="text-lg font-mono font-semibold text-white tabular-nums leading-none">
                {formatRaceTime(hud.elapsedRaceMs)}
              </p>
            )}
            <p className="text-[10px] text-slate-400 mt-1 tabular-nums">
              {snapshot.phase === 'ACTIVE' && hud.hazardWarning ? 'Gate closing' : snapshot.phase}
            </p>
          </div>
        )}

        {/* Top-right: Connection RTT + Functional actions */}
        <div className="pointer-events-auto ml-auto max-w-full flex flex-wrap justify-end items-center gap-0.5 sm:gap-1.5 px-2 py-1.5 rounded-lg bg-[#0B0F14]/75 border border-white/10 backdrop-blur-sm">
          <div
            className="hidden sm:flex items-center gap-1.5 px-2 text-[11px] font-mono tabular-nums text-slate-300"
            title={`Connection: ${connState} · Region ${region}`}
          >
            {connState === 'connected' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>{connState === 'connected' && rttMs ? `${rttMs}ms` : connState}</span>
          </div>

          <button
            type="button"
            onClick={() => setDiscoverOpen(true)}
            className="w-10 h-10 rounded-md hover:bg-white/10 flex items-center justify-center text-[#E9B44C]"
            aria-label="Discover experiences"
            title="Discover"
          >
            <Compass className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSocialOpen(true)}
            className="relative w-10 h-10 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-200"
            aria-label="Friends and private rooms"
            title="Friends & Parties"
          >
            <Users className="w-4 h-4" />
            {invites.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E9B44C]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLeaderboardsOpen(true)}
            className="w-10 h-10 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-200"
            aria-label="Leaderboards and ghosts"
            title="Records & Ghosts"
          >
            <Trophy className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="hidden sm:flex w-10 h-10 rounded-md hover:bg-white/10 items-center justify-center text-slate-200"
            aria-label="Course builder"
            title="Course Builder"
          >
            <Hammer className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-10 h-10 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-200"
            aria-label="Runner profile and cosmetics"
            title="Profile & Cosmetics"
          >
            <User className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-10 h-10 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-200"
            aria-label="Settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isRaceMode && snapshot?.phase === 'ACTIVE') {
                setExitConfirmOpen(true);
              } else if (isRaceMode) {
                handleReturnToPlaza();
              } else {
                setExitConfirmOpen(true);
              }
            }}
            className="w-10 h-10 rounded-md hover:bg-red-500/20 flex items-center justify-center text-slate-200 hover:text-red-300"
            aria-label={isRaceMode ? 'Return to Plaza' : 'Exit Game Mode'}
            title={isRaceMode ? 'Return to Plaza' : 'Exit Game Mode'}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Reconnecting Banner */}
      {(connState === 'reconnecting' || connState === 'connecting') && (
        <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-amber-500/95 text-[#0B0F14] text-xs font-semibold shadow-lg">
          {connState === 'reconnecting'
            ? 'Connection interrupted — attempting to rejoin within 20s grace window…'
            : 'Connecting to game server…'}
        </div>
      )}

      {/* Event Banner (Checkpoint / GO / Respawn / Error) */}
      {banner && (
        <div
          className={`pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg text-xs font-semibold border shadow-lg ${
            banner.tone === 'success'
              ? 'bg-emerald-500/90 border-emerald-300 text-[#0B0F14]'
              : banner.tone === 'warn'
              ? 'bg-red-500/90 border-red-300 text-white'
              : 'bg-[#0B0F14]/85 border-white/20 text-white'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Incoming Invite Floating Bar */}
      {invites.length > 0 && !socialOpen && (
        <div className="fixed bottom-24 right-4 z-30 w-72 p-3.5 rounded-xl bg-[#0D1117]/95 border border-amber-500/45 shadow-xl space-y-2.5">
          <div>
            <p className="text-xs text-amber-400 font-medium">Room Invite</p>
            <p className="text-sm font-semibold text-white">
              {invites[0].senderName} · <span className="font-mono">{invites[0].roomCode}</span>
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => netRef.current?.acceptInvite(invites[0].id)}
              className="flex-1 min-h-[38px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0F14] text-xs font-semibold"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => netRef.current?.declineInvite(invites[0].id)}
              className="flex-1 min-h-[38px] rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Bottom Plaza Action Bar (Quick mode entry + Portal Prompt + Emotes) */}
      {currentMode === 'plaza' && !queueState && (
        <div className={`pointer-events-none fixed inset-x-0 ${isTouchDevice ? 'bottom-44' : 'bottom-5'} z-20 flex flex-col items-center gap-3 px-4`}>
          {hud.activePortal && (
            <button
              type="button"
              onClick={() => triggerPortalAction(hud.activePortal!)}
              className="pointer-events-auto min-h-[48px] px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F14] font-semibold text-sm shadow-lg transition-transform active:scale-95 flex items-center gap-2 whitespace-nowrap"
            >
              <span>Enter {hud.activePortal.label}</span>
              <span className="text-xs font-mono opacity-80">[E]</span>
            </button>
          )}

          {(
            <div className="pointer-events-auto max-w-full flex flex-wrap justify-center items-center gap-2 px-3 py-2 rounded-xl bg-[#0B0F14]/80 border border-white/10 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setDiscoverOpen(true)}
                className="min-h-[38px] px-3.5 rounded-md bg-[#E9B44C] hover:bg-[#f0c264] text-[#14213D] text-xs font-bold whitespace-nowrap shrink-0"
              >
                Discover
              </button>
              <button
                type="button"
                onClick={() => netRef.current?.queueRiftRun()}
                className="min-h-[38px] px-3.5 rounded-md bg-white/10 hover:bg-white/15 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                Rift Run
              </button>
              <button
                type="button"
                onClick={() => netRef.current?.joinRoom('circuit_trial', { mapId: 'solaris_loop', mapVersion: 1 })}
                className="min-h-[38px] px-3.5 rounded-md bg-white/10 hover:bg-white/15 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                The Circuit
              </button>
              <button
                type="button"
                onClick={() => netRef.current?.joinRoom('unknown_coop', { mapId: 'jade_sanctuary', mapVersion: 1 })}
                className="min-h-[38px] px-3.5 rounded-md bg-[#40916C]/80 hover:bg-[#40916C] text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                The Unknown
              </button>
              <span className="w-px h-5 bg-white/15 mx-0.5" />
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setQuickMenuOpen((v) => !v)}
                  className="min-h-[38px] px-3 rounded-md bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Emote
                </button>
                {quickMenuOpen && (
                  <div className="absolute bottom-12 right-0 w-52 p-2 rounded-xl bg-[#0D1117] border border-white/15 shadow-2xl space-y-2">
                    <div className="grid grid-cols-2 gap-1">
                      {(Object.keys(EMOTE_LABELS) as EmoteId[]).map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            netRef.current?.sendEmote(em);
                            setQuickMenuOpen(false);
                          }}
                          className="min-h-[34px] rounded-md bg-white/10 hover:bg-amber-500 hover:text-[#0B0F14] text-xs font-medium text-white"
                        >
                          {EMOTE_LABELS[em]}
                        </button>
                      ))}
                    </div>
                    <div className="border-t border-white/10 pt-1.5 space-y-1">
                      {(Object.keys(QUICK_MESSAGES) as PresetQuickMessageId[]).map((mid) => (
                        <button
                          key={mid}
                          type="button"
                          onClick={() => {
                            netRef.current?.sendQuickMessage(mid);
                            setQuickMenuOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/10 text-xs text-slate-300"
                        >
                          {QUICK_MESSAGES[mid]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Desktop Mode-Specific HUD Indicator during Active Play */}
      {isRaceMode && !isTouchDevice && snapshot?.phase === 'ACTIVE' && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg bg-[#14213D]/88 border border-white/15 backdrop-blur-sm flex items-center gap-4">
          {hud.isCoop ? (
            <>
              <div className="text-xs font-mono tabular-nums text-[#E8DFD1]">
                Seals <span className="font-bold text-[#1EA8A8]">{hud.coopSwitchesActive}/{hud.coopSwitchesTotal}</span>
              </div>
              <span className="w-px h-4 bg-white/15" />
              <div className="text-xs font-mono tabular-nums text-[#E8DFD1]">
                Relics <span className="font-bold text-[#E9B44C]">{hud.coopRelicsCollected}/{hud.coopRelicsTotal}</span>
              </div>
              {hud.coopRelicsCollected < hud.coopRelicsTotal && (
                <div className="hidden sm:block text-xs text-[#E8DFD1]/70">Recover every relic to open the sanctuary</div>
              )}
            </>
          ) : hud.isCircuit ? (
            <>
              <div className="text-xs font-mono tabular-nums text-[#E8DFD1]">
                LAP <span className="font-bold text-[#E9B44C]">{hud.lap}/{hud.lapsTotal}</span>
              </div>
              <span className="w-px h-4 bg-white/15" />
              <div className="text-xs font-mono tabular-nums text-white font-semibold">
                {Math.round(hud.speed * 5.2)} km/h
              </div>
              <span className="w-px h-4 bg-white/15" />
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#9FB3C8]">DRIFT</span>
                <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full bg-[#1EA8A8]" style={{ width: `${hud.driftCharge}%` }} />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-[#9FB3C8]">FLOW</span>
                <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div className="h-full bg-[#1EA8A8]" style={{ width: `${hud.flowScore}%` }} />
                </div>
                <span className="text-xs font-mono font-bold text-[#E9B44C] tabular-nums">T{hud.flowTier}</span>
              </div>
              <span className="w-px h-4 bg-white/15" />
            </>
          )}

          {!hud.isCoop && (
            <div className="flex items-center gap-2">
              <Zap className={`w-4 h-4 ${hud.dashReady ? 'text-[#E9B44C]' : 'text-slate-500'}`} />
              <div className="w-20 h-2 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${hud.dashReady ? 'bg-[#E9B44C]' : 'bg-[#1EA8A8]'}`}
                  style={{ width: `${Math.round((1 - hud.dashCooldownRatio) * 100)}%` }}
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-200 min-w-[44px]">
                {hud.dashReady ? (hud.isCircuit ? 'BOOST' : 'DASH') : `${(hud.dashCooldownRatio * (hud.isCircuit ? 4 : 5)).toFixed(1)}s`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Matchmaking Queue Overlay */}
      {queueState?.queued && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-md p-4 rounded-xl bg-[#0D1117]/95 border border-amber-500/40 shadow-2xl space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">Searching Rift Run Match</p>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {queueState.waitingCount}/{queueState.minPlayers} min players · {region} ·{' '}
                {formatShortDuration(queueState.elapsedMs)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => netRef.current?.cancelQueue()}
              className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          </div>
          <p className="text-xs text-slate-400">
            No bots are added as fake players. While waiting, you can practice solo or run the Daily Rift.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                netRef.current?.cancelQueue();
                netRef.current?.joinRoom('practice', { mapId: 'first_light', mapVersion: 1 });
              }}
              className="flex-1 min-h-[38px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
            >
              Practice Solo
            </button>
            <button
              type="button"
              onClick={() => {
                netRef.current?.cancelQueue();
                netRef.current?.joinRoom('daily_rift');
              }}
              className="flex-1 min-h-[38px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
            >
              Daily Rift
            </button>
          </div>
        </div>
      )}

      {/* Private Room Waiting Lobby */}
      {currentMode === 'rift_run_private' && snapshot?.phase === 'WAITING' && (
        <div className="fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
          <div className="w-full max-w-md p-5 rounded-xl bg-[#0D1117]/95 border border-white/15 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-400 font-medium">Private Room Lobby</p>
                <p className="text-2xl font-mono font-semibold text-white tracking-wider">
                  {currentRoomCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSocialOpen(true)}
                className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white"
              >
                Invite Friends
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}/?join=${currentRoomCode}`;
                  void navigator.clipboard.writeText(link).then(
                    () => showBanner('Invite link copied.', 'info'),
                    () => showBanner(link, 'info')
                  );
                }}
                className="min-h-[38px] px-3 rounded-lg bg-amber-400 text-xs font-semibold text-black"
              >
                Copy invite link
              </button>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto district-scroll">
              {snapshot.players.map((p) => (
                <div key={p.playerId} className="flex items-center justify-between text-sm py-1">
                  <span className="text-slate-200">{p.displayName}</span>
                  <span className="text-xs font-mono text-slate-400">
                    {readyStates[p.playerId] ? (
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Ready
                      </span>
                    ) : (
                      'Waiting'
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => netRef.current?.setReady(!myReady)}
                className="flex-1 min-h-[44px] rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white"
              >
                {myReady ? 'Not Ready' : 'Ready Up'}
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={() => netRef.current?.startPrivate()}
                  className="flex-1 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F14] text-sm font-semibold"
                >
                  Start Match
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Authoritative Race Results Overlay */}
      {raceResults && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
          <div className="w-full max-w-lg p-6 rounded-xl bg-[#0D1117] border border-white/15 shadow-2xl space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-amber-400 font-medium">Verified Match Result</p>
                <h2 className="text-2xl font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                  {currentManifest?.title ?? 'Race Complete'}
                </h2>
              </div>
              <Award className="w-6 h-6 text-amber-400" />
            </div>

            <div className="divide-y divide-white/10">
              {raceResults.map((r) => (
                <div key={`${r.matchId}:${r.userId}`} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-sm font-mono tabular-nums text-amber-400 font-semibold">
                      #{r.placement}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {r.displayName}
                        {r.userId === profile?.userId ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-slate-400 font-mono tabular-nums">
                        +{r.xpEarned} XP
                        {r.ratingDelta !== 0 && ` · Rating ${r.ratingDelta > 0 ? '+' : ''}${r.ratingDelta}`}
                      </p>
                    </div>
                  </div>
                  <p className="text-base font-mono font-semibold text-white tabular-nums">
                    {formatRaceTime(r.finishMs)}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setRaceResults(null);
                  netRef.current?.rematch();
                }}
                className="flex-1 min-h-[44px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F14] font-semibold text-sm whitespace-nowrap"
              >
                Rematch
              </button>
              {savedGhostRunId && currentManifest && (
                <button
                  type="button"
                  onClick={() => handleChallengeGhost(savedGhostRunId, currentManifest.mapId, currentManifest.version)}
                  className="min-h-[44px] px-4 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-medium text-sm flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Ghost className="w-4 h-4" />
                  Race Ghost
                </button>
              )}
              <button
                type="button"
                onClick={handleReturnToPlaza}
                className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-white font-medium text-sm whitespace-nowrap"
              >
                The Plaza
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirm Modal */}
      {exitConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-sm p-6 rounded-xl bg-[#0D1117] border border-white/15 space-y-4">
            <h3 className="text-lg font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              {isRaceMode ? 'Leave active race?' : 'Exit Game Mode?'}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isRaceMode
                ? 'Leaving mid-race forfeits this finish and does not award XP or rating gain.'
                : 'Return to the callsign screen and disconnect from The Plaza.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="flex-1 min-h-[42px] rounded-lg bg-white/10 hover:bg-white/15 text-sm font-medium text-white"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={isRaceMode ? handleReturnToPlaza : handleLeaveGameMode}
                className="flex-1 min-h-[42px] rounded-lg bg-red-500 hover:bg-red-400 text-sm font-semibold text-white"
              >
                {isRaceMode ? 'Leave Match' : 'Exit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Touch Controls */}
      <MobileControls
        visible={isTouchDevice && !discoverOpen && !socialOpen && !leaderboardsOpen && !profileOpen && !settingsOpen && !creatorOpen && !raceResults}
        leftHanded={settings.leftHandedMobile}
        joystickScale={settings.joystickScale}
        dashReady={hud.dashReady}
        dashCooldownRatio={hud.dashCooldownRatio}
        isCircuit={hud.isCircuit}
        onMoveChange={(x, y) => {
          mobileMoveRef.current = { x, y };
          pushInput();
        }}
        onJumpChange={(p) => {
          mobileJumpRef.current = p;
          pushInput();
        }}
        onDashChange={(p) => {
          mobileDashRef.current = p;
          pushInput();
        }}
        onSlideChange={(p) => {
          mobileSlideRef.current = p;
          pushInput();
        }}
        onCameraDrag={(dx, dy) => sceneRef.current?.adjustCamera(dx, dy)}
      />

      {/* Discover Hub */}
      {discoverOpen && (
        <DiscoverModal
          favoriteMapIds={profile?.favoriteMapIds ?? []}
          onToggleFavorite={async (mapId) => {
            try {
              const res = await apiClient.toggleFavorite(mapId);
              setProfile(res.profile);
            } catch {
              // ignore
            }
          }}
          onLaunchMode={(mode, mapId) => {
            netRef.current?.joinRoom(mode, mapId ? { mapId } : {});
          }}
          onQueueMode={(mode, mapId) => {
            netRef.current?.queueMode(mode, mapId);
            showBanner(`Queued for ${mode.replace(/_/g, ' ')}.`, 'info');
          }}
          onOpenCreator={() => setCreatorOpen(true)}
          onClose={() => setDiscoverOpen(false)}
        />
      )}

      {/* Drawers & 3D Course Studio */}
      <SocialDrawer
        open={socialOpen}
        onClose={() => setSocialOpen(false)}
        currentRoomCode={currentRoomCode}
        invites={invites}
        onInviteFriend={(fid) => netRef.current?.inviteFriend(fid, currentRoomCode)}
        onAcceptInvite={(id) => netRef.current?.acceptInvite(id)}
        onDeclineInvite={(id) => netRef.current?.declineInvite(id)}
        onCreatePrivateRoom={() => netRef.current?.joinRoom('rift_run_private', { mapId: 'first_light', mapVersion: 1 })}
        onJoinRoomCode={(code) => netRef.current?.joinRoom('rift_run_private', { roomCode: code })}
        onNotify={showBanner}
        currentMatchId={snapshot?.roomId ?? null}
        currentMapId={currentManifest?.mapId ?? null}
      />

      <LeaderboardsDrawer
        open={leaderboardsOpen}
        onClose={() => setLeaderboardsOpen(false)}
        onChallengeGhost={handleChallengeGhost}
        onNotify={showBanner}
      />

      <ProfileDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        stats={stats}
        achievements={achievements}
        onProfileUpdated={(updated) => {
          setProfile(updated);
          sceneRef.current?.setLocalIdentity(updated.userId, updated.displayName, updated.cosmetics);
        }}
        onNotify={showBanner}
      />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
      />

      {creatorOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-black/70 text-white/80 text-sm">Loading Course Studio…</div>}>
        <CreatorStudio
          onClose={() => setCreatorOpen(false)}
          onTestPlay={(mapId) => {
            setCreatorOpen(false);
            netRef.current?.joinRoom('creator_test', { mapId });
          }}
        />
        </Suspense>
      )}
    </div>
  );
}
