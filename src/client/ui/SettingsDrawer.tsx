import React from 'react';
import { Download, Volume2, VolumeX, X } from 'lucide-react';
import type { GraphicsPreset, UserSettings } from '../../shared/types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  settings,
  onChange,
}) => {
  if (!open) return null;

  const update = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-[#0D1117] border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-lg font-semibold text-[#F0F6FC]" style={{ fontFamily: 'var(--font-display)' }}>
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-300"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto district-scroll p-5 space-y-6">
          {/* Graphics */}
          <section className="space-y-3 pb-5 border-b border-white/10">
            <h3 className="text-sm font-semibold text-slate-200">Graphics Preset</h3>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#161B22]">
              {(['low', 'balanced', 'high'] as GraphicsPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => update('graphicsPreset', preset)}
                  className={`min-h-[38px] text-xs font-medium capitalize rounded-md transition-colors ${
                    settings.graphicsPreset === preset
                      ? 'bg-amber-500 text-[#0B0F14] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              Adjusts device pixel ratio cap for smooth 30–60 FPS across phones and laptops.
            </p>
          </section>

          {/* Audio */}
          <section className="space-y-4 pb-5 border-b border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">Audio</h3>
              <button
                type="button"
                onClick={() => update('muted', !settings.muted)}
                className="min-h-[36px] px-3 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium text-white flex items-center gap-1.5"
              >
                {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {settings.muted ? 'Muted' : 'Sound On'}
              </button>
            </div>

            {(
              [
                ['masterVolume', 'Master Volume'],
                ['effectsVolume', 'Effects Volume'],
                ['musicVolume', 'Ambient Music'],
              ] as Array<['masterVolume' | 'effectsVolume' | 'musicVolume', string]>
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums">{Math.round(settings[key] * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[key]}
                  onChange={(e) => update(key, Number(e.target.value))}
                  className="w-full accent-amber-500 h-2 cursor-pointer"
                />
              </div>
            ))}
          </section>

          {/* Controls & Accessibility */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-200">Controls &amp; Accessibility</h3>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Camera Sensitivity</span>
                <span className="font-mono tabular-nums">{settings.cameraSensitivity.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => update('cameraSensitivity', Number(e.target.value))}
                className="w-full accent-amber-500 h-2 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Touch Joystick Size</span>
                <span className="font-mono tabular-nums">{Math.round(settings.joystickScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={settings.joystickScale}
                onChange={(e) => update('joystickScale', Number(e.target.value))}
                className="w-full accent-amber-500 h-2 cursor-pointer"
              />
            </div>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
              <div>
                <p className="text-sm text-white">Reduced Motion</p>
                <p className="text-xs text-slate-400">Disables FOV punch and idle ring rotation.</p>
              </div>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) => update('reducedMotion', e.target.checked)}
                className="w-5 h-5 accent-amber-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
              <div>
                <p className="text-sm text-white">Left-Handed Touch Layout</p>
                <p className="text-xs text-slate-400">Swaps mobile joystick and Jump/Dash sides.</p>
              </div>
              <input
                type="checkbox"
                checked={settings.leftHandedMobile}
                onChange={(e) => update('leftHandedMobile', e.target.checked)}
                className="w-5 h-5 accent-amber-500"
              />
            </label>
          </section>

          <section className="pt-5 border-t border-white/10 space-y-2">
            <h3 className="text-sm font-semibold text-slate-200">Standalone Handoff</h3>
            <p className="text-xs text-slate-400">
              Download the complete source archive including server, client, shared rules, SQL migrations, tests, and docs.
            </p>
            <a
              href="/api/download/source-zip"
              download="genesis-the-district-standalone.zip"
              className="w-full min-h-[42px] px-4 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4 text-amber-400" />
              Download Full Source ZIP
            </a>
          </section>
        </div>
      </div>
    </div>
  );
};
