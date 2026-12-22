import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Move,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Scaling,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  validateCourseManifest,
  type CollisionPrimitive,
  type CourseManifest,
} from '../../shared/courseManifest';
import { RULES_VERSION } from '../../shared/courses/firstLight';
import { apiClient } from '../net/apiClient';
import { CreatorSceneController, type CreatorSelectionInfo, type GizmoMode } from '../engine/creatorScene';

interface CreatorStudioProps {
  onClose: () => void;
  onTestPlay: (mapId: string) => void;
}

const ASSET_PALETTE: Array<{
  label: string;
  kind: CollisionPrimitive['kind'];
  role: CollisionPrimitive['role'];
  size: { x: number; y: number; z: number };
  rampAxis?: '+z' | '-z' | '+x' | '-x';
  moving?: CollisionPrimitive['moving'];
}> = [
  { label: 'Stone Deck', kind: 'box', role: 'deck', size: { x: 10, y: 1.6, z: 10 } },
  { label: 'Safe Lane', kind: 'box', role: 'safe', size: { x: 6, y: 1.2, z: 10 } },
  { label: 'Shortcut Tile', kind: 'box', role: 'shortcut', size: { x: 4, y: 1.2, z: 6 } },
  { label: 'Ramp (+Z)', kind: 'ramp', role: 'safe', size: { x: 6, y: 3, z: 8 }, rampAxis: '+z' },
  { label: 'Wall-Run Panel', kind: 'box', role: 'wallrun', size: { x: 1.2, y: 4.5, z: 12 } },
  { label: 'Boost Strip', kind: 'box', role: 'boost', size: { x: 5, y: 0.4, z: 8 } },
  { label: 'Moving Lift', kind: 'box', role: 'trim', size: { x: 6, y: 1.2, z: 6 }, moving: { axis: 'y', amplitude: 3.5, periodTicks: 150, phaseOffset: 0 } },
  { label: 'Garden Tree', kind: 'decor', role: 'decor_tree', size: { x: 2.6, y: 5.5, z: 2.6 } },
  { label: 'Terracotta Arch', kind: 'decor', role: 'decor_arch', size: { x: 10, y: 6.5, z: 1.4 } },
];

function createStarterCourse(): CourseManifest {
  return {
    mapId: `custom_${Date.now().toString(36).slice(-5)}`,
    version: 1,
    title: 'Sunlit Trial',
    subtitle: 'Created in Genesis Course Studio',
    category: 'rift_run',
    difficulty: 'Standard',
    theme: 'terracotta_canopy',
    rulesVersion: RULES_VERSION,
    timeLimitMs: 120_000,
    bounds: { min: { x: -40, y: -15, z: -12 }, max: { x: 40, y: 32, z: 100 } },
    killY: -6,
    spawnYaw: 0,
    spawnPoints: [{ x: 0, y: 1.5, z: 0 }],
    collision: [
      { id: 'start_pad', kind: 'box', position: { x: 0, y: 0, z: 2 }, size: { x: 12, y: 1.6, z: 10 }, role: 'deck' },
      { id: 'seg_boost', kind: 'box', position: { x: 0, y: 0.25, z: 14 }, size: { x: 6, y: 1.2, z: 10 }, role: 'boost' },
      { id: 'seg_wall', kind: 'box', position: { x: -4.8, y: 3.0, z: 28 }, size: { x: 1.2, y: 4.5, z: 14 }, role: 'wallrun' },
      { id: 'seg_safe', kind: 'box', position: { x: 3.5, y: 0.5, z: 28 }, size: { x: 6, y: 1.2, z: 16 }, role: 'safe' },
      { id: 'finish_pad', kind: 'box', position: { x: 0, y: 0.8, z: 46 }, size: { x: 12, y: 1.6, z: 12 }, role: 'apron' },
    ],
    checkpoints: [
      {
        id: 'cp_1',
        order: 1,
        label: 'Mid Span',
        trigger: { id: 'cp_1_t', position: { x: 0, y: 3.4, z: 22 }, size: { x: 12, y: 4.5, z: 3 } },
        respawnPoint: { x: 0, y: 2.2, z: 20 },
        respawnYaw: 0,
      },
    ],
    routeGraph: [
      { id: 'start', nextIds: ['cp_1'], required: true },
      { id: 'cp_1', nextIds: ['finish'], required: true },
      { id: 'finish', nextIds: [], required: true },
    ],
    hazards: [],
    finishTrigger: { id: 'fin_t', position: { x: 0, y: 3.8, z: 49 }, size: { x: 10, y: 4.8, z: 3 } },
    checksum: 'unsaved-draft', // schema needs 8+ chars; the server computes the real one on save
  };
}

export function CreatorStudio({ onClose, onTestPlay }: CreatorStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctrlRef = useRef<CreatorSceneController | null>(null);

  const [course, setCourse] = useState<CourseManifest>(createStarterCourse);
  const [undoStack, setUndoStack] = useState<CourseManifest[]>([]);
  const [redoStack, setRedoStack] = useState<CourseManifest[]>([]);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('move');
  const [snapStep, setSnapStep] = useState<number>(1);
  const [selection, setSelection] = useState<CreatorSelectionInfo | null>(null);
  const [drafts, setDrafts] = useState<CourseManifest[]>([]);
  const [statusMsg, setStatusMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [busy, setBusy] = useState(false);

  const commitCourse = (updater: (prev: CourseManifest) => CourseManifest) => {
    setCourse((prev) => {
      const next = updater(prev);
      setUndoStack((st) => [...st.slice(-24), prev]);
      setRedoStack([]);
      return next;
    });
  };

  useEffect(() => {
    apiClient.listDrafts().then((r) => setDrafts(r.drafts)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = new CreatorSceneController(canvasRef.current);
    ctrlRef.current = ctrl;
    ctrl.onSelect = (sel) => setSelection(sel);
    ctrl.onPieceTransformed = (id, kind, pos, size, rotationY) => {
      setCourse((prev) => {
        if (kind === 'piece') {
          return {
            ...prev,
            collision: prev.collision.map((p) => (p.id === id ? { ...p, position: pos, size, rotationY } : p)),
          };
        }
        if (kind === 'finish' && prev.finishTrigger) {
          return { ...prev, finishTrigger: { ...prev.finishTrigger, position: pos, size } };
        }
        if (kind === 'checkpoint') {
          return {
            ...prev,
            checkpoints: prev.checkpoints.map((c) =>
              c.id === id ? { ...c, trigger: { ...c.trigger, position: pos, size }, respawnPoint: { x: pos.x, y: pos.y - 1.2, z: pos.z } } : c
            ),
          };
        }
        return prev;
      });
    };
    ctrl.syncManifest(course);
    return () => {
      ctrl.dispose();
      ctrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    ctrlRef.current?.syncManifest(course);
  }, [course]);

  useEffect(() => {
    ctrlRef.current?.setGizmoMode(gizmoMode);
  }, [gizmoMode]);

  useEffect(() => {
    ctrlRef.current?.setSnapStep(snapStep);
  }, [snapStep]);

  const validation = validateCourseManifest(course, { requireFinish: true, skipChecksum: true });
  const selectedPiece =
    selection?.kind === 'piece' ? course.collision.find((p) => p.id === selection.id) ?? null : null;

  const undo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, course]);
    setCourse(prev);
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, course]);
    setCourse(next);
  };

  const addAsset = (item: (typeof ASSET_PALETTE)[number]) => {
    const id = `${item.role}_${Date.now().toString(36).slice(-4)}`;
    const maxZ = course.collision.reduce((m, p) => Math.max(m, p.position.z), 0);
    const piece: CollisionPrimitive = {
      id,
      kind: item.kind,
      role: item.role,
      position: { x: 0, y: item.role === 'wallrun' ? 3 : 0.4, z: Math.min(82, maxZ + 8) },
      size: { ...item.size },
      rampAxis: item.rampAxis,
      moving: item.moving,
    };
    commitCourse((prev) => ({ ...prev, collision: [...prev.collision, piece] }));
    setTimeout(() => ctrlRef.current?.select(id, 'piece'), 40);
  };

  const duplicateSelected = () => {
    if (!selectedPiece) return;
    const copyId = `${selectedPiece.role}_${Date.now().toString(36).slice(-4)}`;
    const copy: CollisionPrimitive = {
      ...selectedPiece,
      id: copyId,
      position: { x: selectedPiece.position.x + 2, y: selectedPiece.position.y, z: selectedPiece.position.z + 4 },
      size: { ...selectedPiece.size },
    };
    commitCourse((prev) => ({ ...prev, collision: [...prev.collision, copy] }));
    setTimeout(() => ctrlRef.current?.select(copyId, 'piece'), 40);
  };

  const deleteSelected = () => {
    if (!selectedPiece) return;
    commitCourse((prev) => ({ ...prev, collision: prev.collision.filter((p) => p.id !== selectedPiece.id) }));
    ctrlRef.current?.select(null);
  };

  const updateSelectedProp = (axis: 'x' | 'y' | 'z', group: 'position' | 'size', value: number) => {
    if (!selectedPiece || !Number.isFinite(value)) return;
    commitCourse((prev) => ({
      ...prev,
      collision: prev.collision.map((p) =>
        p.id === selectedPiece.id ? { ...p, [group]: { ...p[group], [axis]: value } } : p
      ),
    }));
  };

  const handleSave = async (): Promise<string | null> => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { checksum: _omit, ...rest } = course;
      const res = await apiClient.saveDraft(rest);
      setCourse(res.manifest);
      const list = await apiClient.listDrafts();
      setDrafts(list.drafts);
      setStatusMsg({
        text: res.validation.valid
          ? `Draft "${res.manifest.title}" saved and validated.`
          : `Saved with ${res.validation.errors.length} validation issue(s).`,
        tone: res.validation.valid ? 'ok' : 'err',
      });
      return res.manifest.mapId;
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Save failed.', tone: 'err' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    const savedId = await handleSave();
    if (!savedId) return;
    setBusy(true);
    try {
      const res = await apiClient.publishDraft(savedId);
      setStatusMsg({
        text: `Published immutable version ${res.manifest.mapId} v${res.manifest.version} to Discover!`,
        tone: 'ok',
      });
    } catch (err) {
      setStatusMsg({ text: err instanceof Error ? err.message : 'Publish failed.', tone: 'err' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#14213D] text-[#F5F2EB]">
      {/* Top studio toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101A30] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 hover:bg-white/10"
            aria-label="Close Studio"
          >
            <X className="h-4 w-4" />
          </button>
          <div>
            <input
              value={course.title}
              onChange={(e) => setCourse((p) => ({ ...p, title: e.target.value }))}
              className="w-48 bg-transparent text-sm font-semibold text-[#F5F2EB] outline-none focus:underline"
              aria-label="Course title"
            />
            <div className="text-[11px] text-[#9FB3C8]">3D Course Creator Studio · Drag canvas to orbit, scroll to zoom</div>
          </div>
        </div>

        {/* Gizmo mode controls */}
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/25 p-1">
          {(
            [
              { id: 'move', label: 'Move', icon: Move },
              { id: 'rotate', label: 'Rotate', icon: RotateCw },
              { id: 'scale', label: 'Scale', icon: Scaling },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setGizmoMode(m.id)}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium ${
                gizmoMode === m.id ? 'bg-[#1EA8A8] text-[#0E1726]' : 'text-[#CBD5E1] hover:bg-white/10'
              }`}
            >
              <m.icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          ))}
          <select
            value={snapStep}
            onChange={(e) => setSnapStep(Number(e.target.value))}
            className="ml-1 rounded bg-[#14213D] px-2 py-1 text-xs text-[#E8DFD1] outline-none"
            aria-label="Grid snap"
          >
            <option value={0}>Snap: Off</option>
            <option value={0.5}>Snap: 0.5m</option>
            <option value={1}>Snap: 1m</option>
            <option value={2}>Snap: 2m</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <button onClick={undo} disabled={undoStack.length === 0} className="rounded-lg border border-white/15 bg-white/5 p-2 disabled:opacity-40" aria-label="Undo">
            <Undo2 className="h-4 w-4" />
          </button>
          <button onClick={redo} disabled={redoStack.length === 0} className="rounded-lg border border-white/15 bg-white/5 p-2 disabled:opacity-40" aria-label="Redo">
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            onClick={handleSave}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/15"
          >
            <Save className="h-3.5 w-3.5" /> Save
          </button>
          <button
            onClick={async () => {
              const id = await handleSave();
              if (id) onTestPlay(id);
            }}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-lg bg-[#E9B44C] px-3 py-1.5 text-xs font-semibold text-[#14213D] hover:bg-[#f0c264]"
          >
            <Play className="h-3.5 w-3.5" /> Test in 3D
          </button>
          <button
            onClick={handlePublish}
            disabled={busy || !validation.valid}
            className="flex items-center gap-1.5 rounded-lg bg-[#40916C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4ca67d] disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" /> Publish
          </button>
        </div>
      </div>

      {/* Main 3-column studio workspace */}
      <div className="flex min-h-0 flex-1">
        {/* Left: Approved asset library & drafts */}
        <aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-[#101A30] p-3">
          <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9FB3C8] uppercase">
            Approved Pieces
          </div>
          <div className="space-y-1.5 overflow-y-auto">
            {ASSET_PALETTE.map((item) => (
              <button
                key={item.label}
                onClick={() => addAsset(item)}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-left text-xs font-medium text-[#F5F2EB] hover:border-[#1EA8A8] hover:bg-white/10"
              >
                <span>{item.label}</span>
                <Plus className="h-3.5 w-3.5 text-[#1EA8A8]" />
              </button>
            ))}
          </div>

          {drafts.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#9FB3C8] uppercase">My Drafts</div>
              <div className="max-h-36 space-y-1 overflow-y-auto">
                {drafts.map((d) => (
                  <button
                    key={d.mapId}
                    onClick={() => setCourse(d)}
                    className="w-full truncate rounded bg-white/5 px-2 py-1.5 text-left text-xs text-[#E8DFD1] hover:bg-white/10"
                  >
                    {d.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Center: Live 3D Babylon.js Gizmo Viewport */}
        <div className="relative min-w-0 flex-1">
          <canvas ref={canvasRef} className="h-full w-full outline-none" />
          {statusMsg && (
            <div
              className={`absolute top-3 left-1/2 -translate-x-1/2 rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
                statusMsg.tone === 'ok'
                  ? 'border-[#40916C] bg-[#14213D]/95 text-[#A7F3D0]'
                  : 'border-[#E07A5F] bg-[#14213D]/95 text-[#FDE68A]'
              }`}
            >
              {statusMsg.text}
            </div>
          )}
        </div>

        {/* Right: Inspector & Live Validation */}
        <aside className="flex w-64 shrink-0 flex-col border-l border-white/10 bg-[#101A30] p-3">
          <div className="mb-2 text-[11px] font-semibold tracking-wider text-[#9FB3C8] uppercase">Inspector</div>
          {selectedPiece ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="truncate font-semibold text-[#E9B44C]">{selectedPiece.id}</span>
                <div className="flex gap-1">
                  <button onClick={duplicateSelected} className="rounded border border-white/15 p-1.5 hover:bg-white/10" aria-label="Duplicate">
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button onClick={deleteSelected} className="rounded border border-[#E07A5F]/40 p-1.5 text-[#E07A5F] hover:bg-[#E07A5F]/15" aria-label="Delete">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] text-[#9FB3C8]">Position (m)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['x', 'y', 'z'] as const).map((ax) => (
                    <label key={ax} className="block">
                      <span className="text-[10px] uppercase text-[#9FB3C8]">{ax}</span>
                      <input
                        type="number"
                        step={0.5}
                        value={selectedPiece.position[ax]}
                        onChange={(e) => updateSelectedProp(ax, 'position', parseFloat(e.target.value))}
                        className="w-full rounded border border-white/15 bg-black/30 px-1.5 py-1 text-xs tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[11px] text-[#9FB3C8]">Size (m)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['x', 'y', 'z'] as const).map((ax) => (
                    <label key={ax} className="block">
                      <span className="text-[10px] uppercase text-[#9FB3C8]">{ax}</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0.5}
                        value={selectedPiece.size[ax]}
                        onChange={(e) => updateSelectedProp(ax, 'size', Math.max(0.5, parseFloat(e.target.value)))}
                        className="w-full rounded border border-white/15 bg-black/30 px-1.5 py-1 text-xs tabular-nums"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-[11px] text-[#9FB3C8]">Theme</span>
                <select
                  value={course.theme ?? 'terracotta_canopy'}
                  onChange={(e) => setCourse((p) => ({ ...p, theme: e.target.value as CourseManifest['theme'] }))}
                  className="mt-1 w-full rounded border border-white/15 bg-black/30 px-2 py-1.5 text-xs"
                >
                  <option value="terracotta_canopy">Terracotta Canopy</option>
                  <option value="azure_spire">Azure Spire</option>
                  <option value="heights_first_light">First Light</option>
                  <option value="unknown_sanctuary">Jade Sanctuary</option>
                </select>
              </label>
            </div>
          ) : (
            <p className="text-xs text-[#9FB3C8]">Click any block in the 3D scene to drag, rotate, resize, or inspect its dimensions.</p>
          )}

          {/* Validation Checklist */}
          <div className="mt-auto border-t border-white/10 pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider">
              <span className="text-[#9FB3C8]">Validation</span>
              {validation.valid ? (
                <span className="flex items-center gap-1 text-[#40916C]">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                </span>
              ) : (
                <span className="text-[#E07A5F]">{validation.errors.length} issue(s)</span>
              )}
            </div>
            {validation.errors.length > 0 && (
              <ul className="max-h-28 space-y-1 overflow-y-auto text-[11px] text-[#FDE68A]">
                {validation.errors.map((err, i) => (
                  <li key={i}>• {err}</li>
                ))}
              </ul>
            )}
            <div className="mt-2 text-[11px] text-[#9FB3C8] tabular-nums">
              Pieces: {course.collision.length} · Checkpoints: {course.checkpoints.length}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
