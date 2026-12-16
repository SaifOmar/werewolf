const SETTINGS_KEY = "werewolf_audio_settings";
const CAMPFIRE_SRC = "/assets/audio/campfire.mp3";
const MUSIC_SRC = "/assets/audio/music.mp3";
const CROSSFADE_SEC = 5;

export interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number;
  campfireEnabled: boolean;
  campfireVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
}

const DEFAULT_SETTINGS: AudioSettings = {
  sfxEnabled: true,
  sfxVolume: 0.75,
  campfireEnabled: true,
  campfireVolume: 0.55,
  musicEnabled: true,
  musicVolume: 0.35,
};

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

const readSettings = (): AudioSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      sfxVolume: typeof parsed.sfxVolume === "number" ? clamp01(parsed.sfxVolume) : DEFAULT_SETTINGS.sfxVolume,
      campfireEnabled: typeof parsed.campfireEnabled === "boolean" ? parsed.campfireEnabled : DEFAULT_SETTINGS.campfireEnabled,
      campfireVolume: typeof parsed.campfireVolume === "number" ? clamp01(parsed.campfireVolume) : DEFAULT_SETTINGS.campfireVolume,
      musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
      musicVolume: typeof parsed.musicVolume === "number" ? clamp01(parsed.musicVolume) : DEFAULT_SETTINGS.musicVolume,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
};

const saveSettings = (settings: AudioSettings): void => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    void 0;
  }
};

const buildFadeCurve = (fadeIn: boolean, steps = 64): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(new ArrayBuffer(steps * 4));
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    curve[i] = fadeIn ? Math.sin(t * Math.PI * 0.5) : Math.cos(t * Math.PI * 0.5);
  }
  return curve;
};

const FADE_IN_CURVE = buildFadeCurve(true);
const FADE_OUT_CURVE = buildFadeCurve(false);

class SeamlessLoopChannel {
  private readonly srcUrl: string;
  private buffer: AudioBuffer | null = null;
  private loading = false;
  private masterGain: GainNode | null = null;
  private voices = new Map<AudioBufferSourceNode, GainNode>();
  private loopTimer: ReturnType<typeof setTimeout> | null = null;
  private wantedGain = 0;
  private running = false;

  constructor(srcUrl: string) {
    this.srcUrl = srcUrl;
  }

  sync(ctx: AudioContext | null, enabled: boolean, gainValue: number): void {
    this.wantedGain = enabled ? gainValue : 0;
    if (!enabled || gainValue <= 0.001 || !ctx) {
      this.stop(ctx);
      return;
    }
    this.running = true;
    if (!this.masterGain) {
      const master = ctx.createGain();
      master.gain.setValueAtTime(this.wantedGain, ctx.currentTime);
      master.connect(ctx.destination);
      this.masterGain = master;
    } else {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.wantedGain, now + 0.45);
    }
    if (!this.buffer) {
      this.load(ctx);
      return;
    }
    if (this.voices.size === 0 && !this.loopTimer) {
      this.spawnPass(ctx, true);
    }
  }

  private load(ctx: AudioContext): void {
    if (this.buffer || this.loading) return;
    this.loading = true;
    fetch(this.srcUrl)
      .then((res) => res.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.buffer = decoded;
        this.loading = false;
        if (this.running && this.wantedGain > 0.001 && this.voices.size === 0 && !this.loopTimer) {
          this.spawnPass(ctx, true);
        }
      })
      .catch(() => {
        this.loading = false;
      });
  }

  private spawnPass(ctx: AudioContext, firstPass: boolean): void {
    if (!this.running || !this.buffer || !this.masterGain) return;
    const buffer = this.buffer;
    const offset = 0.08;
    const playLen = Math.max(CROSSFADE_SEC * 2 + 2, buffer.duration - 0.16);
    const fadeSec = Math.min(CROSSFADE_SEC, playLen * 0.25);
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const voiceGain = ctx.createGain();
    const fadeInDur = firstPass ? 1.6 : fadeSec;
    voiceGain.gain.setValueCurveAtTime(FADE_IN_CURVE, now, fadeInDur);
    voiceGain.gain.setValueCurveAtTime(FADE_OUT_CURVE, now + playLen - fadeSec, fadeSec);

    src.connect(voiceGain);
    voiceGain.connect(this.masterGain);

    this.voices.set(src, voiceGain);
    src.onended = () => {
      this.voices.delete(src);
      try {
        src.disconnect();
        voiceGain.disconnect();
      } catch {
        void 0;
      }
    };

    src.start(now, offset, playLen);

    const nextDelayMs = Math.max(500, (playLen - fadeSec) * 1000);
    this.loopTimer = setTimeout(() => {
      this.loopTimer = null;
      if (this.running && this.wantedGain > 0.001) {
        this.spawnPass(ctx, false);
      }
    }, nextDelayMs);
  }

  stop(ctx: AudioContext | null): void {
    this.running = false;
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    const entries = Array.from(this.voices.entries());
    this.voices.clear();
    if (entries.length > 0 && ctx) {
      const now = ctx.currentTime;
      entries.forEach(([, gain]) => {
        try {
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(gain.gain.value, now);
          gain.gain.linearRampToValueAtTime(0.0001, now + 0.65);
        } catch {
          void 0;
        }
      });
      setTimeout(() => {
        entries.forEach(([src, gain]) => {
          try {
            src.stop();
            src.disconnect();
            gain.disconnect();
          } catch {
            void 0;
          }
        });
      }, 680);
    }
  }
}

type SettingsListener = (settings: AudioSettings) => void;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxMasterGain: GainNode | null = null;
  private settings: AudioSettings = readSettings();
  private listeners = new Set<SettingsListener>();
  private campfire = new SeamlessLoopChannel(CAMPFIRE_SRC);
  private music = new SeamlessLoopChannel(MUSIC_SRC);
  private ambienceMode: "night" | "village" | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.sfxMasterGain && this.ctx) {
      const g = this.ctx.createGain();
      g.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume : 0;
      g.connect(this.ctx.destination);
      this.sfxMasterGain = g;
    }
    if (!this.noiseBuffer && this.ctx) {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private sfxDest(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0.001) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxMasterGain) return null;
    this.sfxMasterGain.gain.value = this.settings.sfxVolume;
    return { ctx, out: this.sfxMasterGain };
  }

  getSettings(): AudioSettings {
    return this.settings;
  }

  isAllMuted(): boolean {
    return !this.settings.sfxEnabled && !this.settings.campfireEnabled && !this.settings.musicEnabled;
  }

  subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  updateSettings(patch: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    if (this.sfxMasterGain) {
      this.sfxMasterGain.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume : 0;
    }
    this.syncAmbienceChannels();
    this.listeners.forEach((fn) => fn(this.settings));
  }

  private syncAmbienceChannels(): void {
    if (!this.ambienceMode) {
      this.campfire.stop(this.ctx);
      this.music.stop(this.ctx);
      return;
    }
    const needsLoop =
      (this.settings.campfireEnabled && this.settings.campfireVolume > 0.001) ||
      (this.settings.musicEnabled && this.settings.musicVolume > 0.001);
    const ctx = needsLoop ? this.ensureContext() : this.ctx;
    const fireScale = this.ambienceMode === "night" ? 0.22 : 0.34;
    const musicScale = this.ambienceMode === "night" ? 0.32 : 0.24;
    this.campfire.sync(ctx, this.settings.campfireEnabled, this.settings.campfireVolume * fireScale);
    this.music.sync(ctx, this.settings.musicEnabled, this.settings.musicVolume * musicScale);
  }

  unlock(): void {
    this.ensureContext();
    if (this.ambienceMode) {
      this.syncAmbienceChannels();
    }
  }

  startAmbience(mode: "night" | "village"): void {
    this.ambienceMode = mode;
    this.syncAmbienceChannels();
  }

  stopAmbience(): void {
    this.ambienceMode = null;
    this.campfire.stop(this.ctx);
    this.music.stop(this.ctx);
  }

  playClick(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.055);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playCardFlip(): void {
    const dest = this.sfxDest();
    if (!dest || !this.noiseBuffer) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.09);
    filter.Q.value = 1.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.12);

    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = "sine";
    snap.frequency.setValueAtTime(360, now + 0.05);
    snap.frequency.exponentialRampToValueAtTime(160, now + 0.12);
    snapGain.gain.setValueAtTime(0.08, now + 0.05);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    snap.connect(snapGain);
    snapGain.connect(out);
    snap.start(now + 0.05);
    snap.stop(now + 0.14);
  }

  playWake(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.45);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.48);
    });
  }

  playHowl(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.38);
    osc.frequency.exponentialRampToValueAtTime(350, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(195, now + 1.35);

    lfo.frequency.value = 5.5;
    lfoGain.gain.value = 8;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(620, now);
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.25);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 1.45);
    lfo.stop(now + 1.45);
  }

  playMystic(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  playSwap(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    [
      { f0: 280, f1: 640, delay: 0 },
      { f0: 620, f1: 260, delay: 0.09 },
    ].forEach(({ f0, f1, delay }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t = now + delay;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + 0.22);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playHex(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1200, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.42);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  playHeartbeat(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    [0, 0.18].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
      gain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playVote(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  playResults(won: boolean): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const chord = won ? [261.63, 329.63, 392.0, 523.25] : [220.0, 261.63, 311.13, 196.0];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = won ? "triangle" : "sawtooth";
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = won ? 1800 : 750;
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.9);
    });
  }

  playRoleReveal(teamTone: "villain" | "neutral" | "village"): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(teamTone === "villain" ? 92 : 112, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.52);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.28, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.65);

    if (this.noiseBuffer) {
      const whoosh = ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.5);
      filter.Q.value = 1.6;
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.001, now);
      wGain.gain.linearRampToValueAtTime(0.14, now + 0.08);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      whoosh.connect(filter);
      filter.connect(wGain);
      wGain.connect(out);
      whoosh.start(now);
      whoosh.stop(now + 0.56);
    }

    if (teamTone === "villain") {
      const notes = [110, 155.56, 207.65, 311.13];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + 0.05 + idx * 0.035);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 1.25);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(760, now + 0.05);
        filter.frequency.exponentialRampToValueAtTime(240, now + 1.25);
        const t = now + 0.05 + idx * 0.035;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.22);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 1.28);
      });
    } else if (teamTone === "neutral") {
      const notes = [523.25, 622.25, 739.99, 698.46];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const t = now + 0.06 + idx * 0.095;
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime(idx % 2 === 0 ? -12 : 14, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.76);
      });
    } else {
      const notes = [220, 329.63, 440, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx < 2 ? "sine" : "triangle";
        const t = now + 0.04 + idx * 0.055;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(idx < 2 ? 0.09 : 0.055, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 1.16);
      });
    }
  }

  playCardSeal(): void {
    const dest = this.sfxDest();
    if (!dest) return;
    const { ctx, out } = dest;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.12);
  }
}

export const soundEngine = new SoundEngine();
