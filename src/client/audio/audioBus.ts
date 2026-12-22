import type { UserSettings } from '../../shared/types';

/**
 * Procedural Web Audio synthesizer with independent Master, Music, and Effects channels.
 * All audio cues have explicit visual counterparts in the HUD (accessibility spec Section 15.2).
 */
export class DistrictAudioBus {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientOscA: OscillatorNode | null = null;
  private ambientOscB: OscillatorNode | null = null;
  private melodyTimer: ReturnType<typeof setInterval> | null = null;
  private settings: Pick<UserSettings, 'masterVolume' | 'musicVolume' | 'effectsVolume' | 'muted'> = {
    masterVolume: 0.75,
    musicVolume: 0.35,
    effectsVolume: 0.8,
    muted: false,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.effectsGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  updateSettings(settings: Pick<UserSettings, 'masterVolume' | 'musicVolume' | 'effectsVolume' | 'muted'>): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.effectsGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const m = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.effectsGain.gain.setTargetAtTime(this.settings.effectsVolume, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.08, now, 0.08);
  }

  startAmbient(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || this.ambientOscA) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.connect(this.musicGain);

    this.ambientOscA = ctx.createOscillator();
    this.ambientOscA.type = 'sine';
    this.ambientOscA.frequency.value = 110; // warm A2 drone
    this.ambientOscA.connect(filter);
    this.ambientOscA.start();

    this.ambientOscB = ctx.createOscillator();
    this.ambientOscB.type = 'triangle';
    this.ambientOscB.frequency.value = 164.81; // E3 fifth
    this.ambientOscB.connect(filter);
    this.ambientOscB.start();
    this.startMelody();
  }

  /** Sparse, warm pentatonic melody over the drone. Original and generated, so no licence needed. */
  private startMelody(): void {
    const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25];
    let step = 0;
    let degree = 2;
    this.melodyTimer = setInterval(() => {
      const ctx = this.ctx;
      if (!ctx || !this.musicGain || ctx.state !== 'running') return;
      step += 1;
      // Rest on some beats so it breathes
      if (step % 8 === 5 || step % 8 === 7) return;
      degree = Math.max(0, Math.min(scale.length - 1, degree + Math.floor(Math.random() * 5) - 2));
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = step % 8 === 0 ? scale[degree] / 2 : scale[degree];
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.9, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.45);
    }, 480);
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume = 0.2
  ): void {
    if (this.settings.muted || this.settings.masterVolume <= 0 || this.settings.effectsVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.effectsGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.effectsGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playJump(): void {
    this.tone(240, 480, 0.12, 'triangle', 0.18);
  }

  playLand(impactSpeed = 8): void {
    const intensity = Math.min(0.28, 0.08 + impactSpeed * 0.012);
    this.tone(130, 52, 0.09, 'sine', intensity);
  }

  playDash(): void {
    this.tone(520, 160, 0.19, 'sawtooth', 0.11);
  }

  playCheckpoint(): void {
    this.tone(523.25, 659.25, 0.14, 'sine', 0.2);
    setTimeout(() => this.tone(659.25, 783.99, 0.22, 'sine', 0.2), 75);
  }

  playCountdownTick(go = false): void {
    if (go) {
      this.tone(880, 1046.5, 0.28, 'triangle', 0.24);
    } else {
      this.tone(440, 420, 0.11, 'sine', 0.16);
    }
  }

  playFinish(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, n * 1.01, 0.28, 'triangle', 0.18), i * 85);
    });
  }

  playRespawn(): void {
    this.tone(300, 140, 0.22, 'sine', 0.16);
  }

  playBlocked(): void {
    this.tone(160, 110, 0.09, 'square', 0.09);
  }

  playSlide(): void {
    this.tone(190, 95, 0.16, 'triangle', 0.12);
  }

  playWallRun(): void {
    this.tone(310, 420, 0.08, 'sine', 0.08);
  }

  playVault(): void {
    this.tone(260, 560, 0.11, 'triangle', 0.16);
  }

  playBoost(): void {
    this.tone(280, 920, 0.24, 'sawtooth', 0.12);
  }

  playFlowUp(tier: number): void {
    const base = 440 + tier * 110;
    this.tone(base, base * 1.25, 0.16, 'sine', 0.15);
  }

  playSwitch(): void {
    this.tone(349.23, 523.25, 0.18, 'triangle', 0.2);
    setTimeout(() => this.tone(523.25, 698.46, 0.2, 'sine', 0.18), 90);
  }

  playRelic(): void {
    const notes = [659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, n * 1.02, 0.24, 'sine', 0.18), i * 65);
    });
  }

  dispose(): void {
    if (this.melodyTimer) clearInterval(this.melodyTimer);
    this.melodyTimer = null;
    try {
      this.ambientOscA?.stop();
      this.ambientOscB?.stop();
      this.ambientOscA?.disconnect();
      this.ambientOscB?.disconnect();
    } catch {
      // ignore
    }
    this.ambientOscA = null;
    this.ambientOscB = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
