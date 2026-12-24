import React, { useState } from 'react';
import { CheckCircle2, Play, Plus, Trash2, Upload, X } from 'lucide-react';
import { withChecksum, type CollisionPrimitive, type CourseManifest } from '../../shared/courseManifest';
import { RULES_VERSION } from '../../shared/courses/firstLight';
import { apiClient } from '../net/apiClient';

interface CreatorModalProps {
  open: boolean;
  onClose: () => void;
  onTestCourse: (mapId: string, mapVersion: number) => void;
  onNotify: (msg: string, tone: 'info' | 'success' | 'warn') => void;
}

interface PlacedPiece {
  id: string;
  role: CollisionPrimitive['role'];
  kind: CollisionPrimitive['kind'];
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  movingY: boolean;
}

const DEFAULT_PIECES: PlacedPiece[] = [
  { id: 'c_start', role: 'deck', kind: 'box', x: 0, y: 0, z: 0, w: 12, h: 2, d: 10, movingY: false },
  { id: 'c_safe_1', role: 'safe', kind: 'box', x: 0, y: 0.4, z: 10, w: 7, h: 1.5, d: 6, movingY: false },
  { id: 'c_short_1', role: 'shortcut', kind: 'box', x: 6, y: 0.9, z: 17, w: 3, h: 1.1, d: 4.5, movingY: false },
  { id: 'c_lift_1', role: 'trim', kind: 'box', x: 0, y: 1.6, z: 22, w: 6, h: 1.2, d: 5, movingY: true },
  { id: 'c_finish', role: 'apron', kind: 'box', x: 0, y: 2.2, z: 34, w: 12, h: 2, d: 10, movingY: false },
];

export const CreatorModal: React.FC<CreatorModalProps> = ({
  open,
  onClose,
  onTestCourse,
  onNotify,
}) => {
  const [title, setTitle] = useState('Skyline Sprint');
  const [mapId, setMapId] = useState('skyline_sprint');
  const [pieces, setPieces] = useState<PlacedPiece[]>(DEFAULT_PIECES);
  const [validation, setValidation] = useState<{ valid: boolean; errors: string[]; warnings: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const buildManifest = (): CourseManifest => {
    const cleanId = mapId.toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 48) || 'custom_course';
    const lastPiece = pieces[pieces.length - 1] ?? DEFAULT_PIECES[0];
    const cpMid = pieces[Math.floor(pieces.length / 2)] ?? lastPiece;

    return withChecksum({
      mapId: cleanId,
      version: 1,
      title: title.trim() || 'Custom Course',
      subtitle: 'Community-built modular parkour course.',
      theme: 'heights_first_light',
      rulesVersion: RULES_VERSION,
      timeLimitMs: 120_000,
      bounds: { min: { x: -35, y: -15, z: -15 }, max: { x: 35, y: 35, z: 145 } },
      killY: -6,
      spawnPoints: [{ x: 0, y: 1.4, z: 0 }],
      spawnYaw: 0,
      collision: pieces.map((p) => ({
        id: p.id,
        kind: p.kind,
        position: { x: p.x, y: p.y, z: p.z },
        size: { x: p.w, y: p.h, z: p.d },
        role: p.role,
        rampAxis: p.kind === 'ramp' ? '+z' : undefined,
        moving: p.movingY ? { axis: 'y', amplitude: 1.5, periodTicks: 140, phaseOffset: 0 } : undefined,
      })),
      checkpoints: [
        {
          id: 'c_cp_1',
          order: 1,
          label: 'Midpoint',
          trigger: { id: 'c_cp_1_t', position: { x: cpMid.x, y: cpMid.y + 3, z: cpMid.z }, size: { x: 8, y: 5, z: 5 } },
          respawnPoint: { x: cpMid.x, y: cpMid.y + cpMid.h / 2 + 1.0, z: cpMid.z },
          respawnYaw: 0,
        },
      ],
      routeGraph: [
        { id: 'start', nextIds: ['c_cp_1'], required: true },
        { id: 'c_cp_1', nextIds: ['finish'], required: true },
        { id: 'finish', nextIds: [], required: true },
      ],
      hazards: [],
      finishTrigger: {
        id: 'c_fin_t',
        position: { x: lastPiece.x, y: lastPiece.y + lastPiece.h / 2 + 2.5, z: lastPiece.z },
        size: { x: Math.max(6, lastPiece.w - 1), y: 5, z: 4 },
      },
      moderationStatus: 'draft',
    });
  };

  const addPiece = (role: CollisionPrimitive['role'], kind: CollisionPrimitive['kind'] = 'box', movingY = false) => {
    const prev = pieces[pieces.length - 1];
    const nextZ = prev ? prev.z + Math.max(8, prev.d) : 0;
    const nextY = prev ? prev.y + 0.5 : 0;
    setPieces((cur) => [
      ...cur,
      {
        id: `p_${cur.length + 1}_${role}`,
        role,
        kind,
        x: 0,
        y: Number(nextY.toFixed(1)),
        z: nextZ,
        w: role === 'shortcut' ? 3 : 7,
        h: 1.5,
        d: kind === 'ramp' ? 8 : 6,
        movingY,
      },
    ]);
    setValidation(null);
  };

  const updatePiece = (idx: number, patch: Partial<PlacedPiece>) => {
    setPieces((cur) => cur.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
    setValidation(null);
  };

  const removePiece = (idx: number) => {
    if (pieces.length <= 2) return;
    setPieces((cur) => cur.filter((_, i) => i !== idx));
    setValidation(null);
  };

  const handleValidate = async () => {
    setBusy(true);
    try {
      const res = await apiClient.validateCourse(buildManifest());
      setValidation(res);
      onNotify(res.valid ? 'Course manifest validated.' : 'Course has validation errors.', res.valid ? 'success' : 'warn');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Validation failed', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAndTest = async () => {
    setBusy(true);
    try {
      const m = buildManifest();
      const { checksum: _ignore, ...rest } = m;
      const saved = await apiClient.saveDraft(rest);
      setValidation(saved.validation);
      if (saved.validation.valid) {
        onNotify('Draft saved. Launching test run…', 'success');
        onTestCourse(saved.manifest.mapId, saved.manifest.version);
        onClose();
      } else {
        onNotify('Fix validation issues before testing.', 'warn');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', 'warn');
    } finally {
      setBusy(false);
    }
  };

  const handlePublish = async () => {
    setBusy(true);
    try {
      const m = buildManifest();
      const { checksum: _ignore, ...rest } = m;
      const saved = await apiClient.saveDraft(rest);
      setValidation(saved.validation);
      if (!saved.validation.valid) {
        onNotify('Cannot publish an invalid course.', 'warn');
        return;
      }
      const pub = await apiClient.publishDraft(saved.manifest.mapId);
      onNotify(`Published ${pub.manifest.title} v${pub.manifest.version} (immutable).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Publish failed', 'warn');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0D1117] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-[#F0F6FC]" style={{ fontFamily: 'var(--font-display)' }}>
              Course Builder Foundation
            </h2>
            <p className="text-xs text-slate-400">
              Approved grid-snapped prefabs · Automatic reachability &amp; checksum verification
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            aria-label="Close course builder"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto district-scroll p-6 space-y-5">
          {/* Course Metadata */}
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Course Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={60}
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#161B22] border border-white/10 text-sm text-white"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-slate-400">Map ID</span>
              <input
                type="text"
                value={mapId}
                onChange={(e) => setMapId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_'))}
                maxLength={48}
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#161B22] border border-white/10 text-sm font-mono text-white"
              />
            </label>
          </div>

          {/* Prefab Adder */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => addPiece('safe', 'box')}
              className="min-h-[38px] px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-medium text-emerald-200 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Safe Platform
            </button>
            <button
              type="button"
              onClick={() => addPiece('shortcut', 'box')}
              className="min-h-[38px] px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-medium text-amber-200 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Shortcut Pad
            </button>
            <button
              type="button"
              onClick={() => addPiece('safe', 'ramp')}
              className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Ramp
            </button>
            <button
              type="button"
              onClick={() => addPiece('trim', 'box', true)}
              className="min-h-[38px] px-3 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-200 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Moving Lift
            </button>
          </div>

          {/* Placed Pieces List */}
          <div className="overflow-x-auto border border-white/10 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-[#161B22] text-slate-400 text-left">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Piece</th>
                  <th className="px-3 py-2.5 font-medium">X</th>
                  <th className="px-3 py-2.5 font-medium">Y</th>
                  <th className="px-3 py-2.5 font-medium">Z</th>
                  <th className="px-3 py-2.5 font-medium">Width</th>
                  <th className="px-3 py-2.5 font-medium">Depth</th>
                  <th className="px-3 py-2.5 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                {pieces.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-white/[0.02]">
                    <td className="px-3 py-2 font-sans text-slate-200">
                      {p.role === 'apron' ? 'Finish Deck' : p.movingY ? 'Moving Lift' : `${p.role} ${p.kind}`}
                    </td>
                    {(['x', 'y', 'z', 'w', 'd'] as const).map((field) => (
                      <td key={field} className="px-2 py-1.5">
                        <input
                          type="number"
                          step={field === 'y' ? 0.5 : 1}
                          value={p[field]}
                          onChange={(e) => updatePiece(idx, { [field]: Number(e.target.value) })}
                          className="w-16 px-2 py-1 rounded bg-[#161B22] border border-white/10 text-white"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removePiece(idx)}
                        disabled={pieces.length <= 2}
                        className="p-1.5 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-300 disabled:opacity-30"
                        aria-label="Remove piece"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {validation && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-1 ${
                validation.valid
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-red-500/10 border-red-500/35 text-red-200'
              }`}
            >
              <p className="font-semibold">
                {validation.valid
                  ? 'Valid course manifest — ready to test play or publish.'
                  : 'Validation failed:'}
              </p>
              {validation.errors.map((err, i) => (
                <p key={i}>• {err}</p>
              ))}
              {validation.warnings.map((w, i) => (
                <p key={i} className="text-amber-200">
                  Note: {w}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleValidate}
            className="min-h-[40px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" />
            Validate
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveAndTest}
              className="min-h-[40px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0F14] text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Play className="w-4 h-4" />
              Test in 3D
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handlePublish}
              className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0F14] text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Publish Version
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
