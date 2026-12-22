let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let sfxGain: GainNode | null = null;
let enabled = true;
let muteAll = false;
let sfxVol = 0.85;
let musicVol = 0.35;
let haptics = true;
let screenShake = true;
let shakeAmp = 0;
let shakeUntil = 0;
let shakeHold = 0;
let voices = 0;
let musicMode: "off" | "hq" | "battle" = "off";
let requestedMusic: "off" | "hq" | "battle" = "off";
let unlocked = false;
let hiddenPaused = false;
const lastAt = new Map<string, number>();
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();
let musicVoice: { kind: "hq" | "battle"; source: AudioBufferSourceNode; gain: GainNode } | null = null;
let musicToken = 0;

function ensureContext(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyGains(true);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function audio(): AudioContext | null {
  if (!enabled || muteAll) return null;
  return ensureContext();
}

function ramp(node: GainNode | null, value: number): void {
  if (!node || !ctx) return;
  const now = ctx.currentTime;
  const next = Math.max(0, value);
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(next, now);
  node.gain.setTargetAtTime(next, now, 0.015);
  node.gain.value = next;
}

function applyGains(immediate = false): void {
  if (!ctx || !masterGain || !musicGain || !sfxGain) return;
  const master = !enabled || muteAll ? 0 : 1;
  const music = Math.max(0, Math.min(1, musicVol));
  const sfx = Math.max(0, Math.min(1, sfxVol));
  if (immediate) {
    masterGain.gain.value = master;
    musicGain.gain.value = music;
    sfxGain.gain.value = sfx;
    publishGains();
    return;
  }
  ramp(masterGain, master);
  ramp(musicGain, music);
  ramp(sfxGain, sfx);
  publishGains();
}

function publishGains(): void {
  const host = window as Window & {
    __ironAudioGains?: { music: number; sfx: number; master: number; state: string };
  };
  host.__ironAudioGains = {
    music: musicGain?.gain.value ?? 0,
    sfx: sfxGain?.gain.value ?? 0,
    master: masterGain?.gain.value ?? 0,
    state: ctx?.state ?? "none",
  };
}

export function readAudioGains(): { music: number; sfx: number; master: number; state: string } {
  publishGains();
  return {
    music: musicGain?.gain.value ?? 0,
    sfx: sfxGain?.gain.value ?? 0,
    master: masterGain?.gain.value ?? 0,
    state: ctx?.state ?? "none",
  };
}

export function setAudioEnabled(on: boolean): void {
  enabled = on;
  if (!on) musicMode = "off";
  applyGains();
}

export function setMasterVolume(v: number): void {
  sfxVol = Math.max(0, Math.min(1, v));
  applyGains();
}

export function applyAudioSettings(settings: {
  sound?: boolean;
  masterVolume?: number;
  sfxVolume?: number;
  musicVolume?: number;
  muteAll?: boolean;
  haptics?: boolean;
  screenShake?: boolean;
}): void {
  enabled = settings.sound !== false;
  muteAll = Boolean(settings.muteAll);
  sfxVol = Math.max(0, Math.min(1, settings.sfxVolume ?? settings.masterVolume ?? 0.85));
  musicVol = Math.max(0, Math.min(1, settings.musicVolume ?? 0.35));
  haptics = settings.haptics !== false;
  screenShake = settings.screenShake !== false;
  musicMode = !enabled || muteAll ? "off" : requestedMusic;
  const audioCtx = ensureContext();
  if (audioCtx?.state === "suspended") void audioCtx.resume();
  applyGains();
  if (musicMode === "off") stopMusic(true);
  else if (unlocked) void startMusic(musicMode);
}

export function readShake(): number {
  if (performance.now() < shakeUntil) return shakeHold;
  const amount = shakeAmp;
  shakeAmp *= 0.78;
  if (shakeAmp < 0.15) shakeAmp = 0;
  return amount;
}

export function pulseShake(px: number, ms = 180): void {
  if (!screenShake) return;
  shakeHold = Math.max(2, Math.min(4, px));
  shakeUntil = performance.now() + ms;
}

function allow(kind: string, gap: number): boolean {
  const now = performance.now();
  const prev = lastAt.get(kind) ?? 0;
  if (now - prev < gap || voices > 14) return false;
  lastAt.set(kind, now);
  return true;
}

function buzz(ms: number): void {
  if (!haptics || muteAll || !enabled) return;
  const nav = navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean };
  nav.vibrate?.(ms);
}

function bump(amount: number): void {
  if (!screenShake) return;
  shakeAmp = Math.min(7, shakeAmp + amount);
}

function jitter(base: number): number {
  return base * (0.96 + Math.random() * 0.08);
}

function sfxBus(audioCtx: AudioContext): AudioNode {
  ensureContext();
  return sfxGain ?? audioCtx.destination;
}

function noiseBurst(
  audioCtx: AudioContext,
  when: number,
  duration: number,
  peak: number,
  type: BiquadFilterType,
  freq: number,
  q = 1.1,
): void {
  voices += 1;
  const buffer = audioCtx.createBuffer(1, Math.max(1, Math.floor(audioCtx.sampleRate * duration)), audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = jitter(freq);
  filter.Q.value = q;
  const gain = audioCtx.createGain();
  const level = Math.max(0.0001, peak);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(level, when + Math.min(0.008, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxBus(audioCtx));
  src.start(when);
  src.stop(when + duration + 0.01);
  src.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function subImpact(
  audioCtx: AudioContext,
  when: number,
  startHz: number,
  endHz: number,
  duration: number,
  peak: number,
  lowpass: number,
): void {
  voices += 1;
  const osc = audioCtx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(jitter(startHz), when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, jitter(endHz)), when + duration);
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = lowpass;
  const gain = audioCtx.createGain();
  const level = Math.max(0.0001, peak);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(level, when + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(sfxBus(audioCtx));
  osc.start(when);
  osc.stop(when + duration + 0.02);
  osc.onended = () => {
    voices = Math.max(0, voices - 1);
  };
}

function audioUrl(file: string): string {
  return `${import.meta.env.BASE_URL}audio/${file}`;
}

async function loadBuffer(file: string): Promise<AudioBuffer | null> {
  const cached = buffers.get(file);
  if (cached) return cached;
  const pending = loading.get(file);
  if (pending) return pending;
  const audioCtx = ensureContext();
  if (!audioCtx) return null;
  const task = fetch(audioUrl(file))
    .then((res) => res.arrayBuffer())
    .then((raw) => audioCtx.decodeAudioData(raw.slice(0)))
    .then((decoded) => {
      buffers.set(file, decoded);
      return decoded;
    })
    .catch(() => null);
  loading.set(file, task);
  return task;
}

function stopMusic(immediate: boolean): void {
  musicToken += 1;
  const voice = musicVoice;
  musicVoice = null;
  if (!voice || !ctx) return;
  const now = ctx.currentTime;
  voice.gain.gain.cancelScheduledValues(now);
  if (immediate) {
    voice.gain.gain.value = 0;
    try {
      voice.source.stop();
    } catch {
      /* already stopped */
    }
    return;
  }
  voice.gain.gain.setTargetAtTime(0, now, 0.08);
  window.setTimeout(() => {
    try {
      voice.source.stop();
    } catch {
      /* already stopped */
    }
  }, 400);
}

async function startMusic(kind: "hq" | "battle"): Promise<void> {
  if (!unlocked || hiddenPaused || !enabled || muteAll) return;
  const audioCtx = ensureContext();
  if (!audioCtx || !musicGain) return;
  if (musicVoice?.kind === kind) return;
  const token = ++musicToken;
  const file = kind === "hq" ? "hq_theme_loop.mp3" : "battle_theme_loop.mp3";
  const buffer = await loadBuffer(file);
  if (!buffer || token !== musicToken || musicMode !== kind) return;
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = audioCtx.createGain();
  const now = audioCtx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.6);
  source.connect(gain);
  gain.connect(musicGain);
  source.start();
  const prev = musicVoice;
  musicVoice = { kind, source, gain };
  if (prev) {
    prev.gain.gain.cancelScheduledValues(now);
    prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
    prev.gain.gain.linearRampToValueAtTime(0.0001, now + 0.6);
    window.setTimeout(() => {
      try {
        prev.source.stop();
      } catch {
        /* already stopped */
      }
    }, 650);
  }
}

function ensureMusic(): void {
  if (typeof document === "undefined") return;
  if (!(ensureMusic as { bound?: boolean }).bound) {
    (ensureMusic as { bound?: boolean }).bound = true;
    document.addEventListener("visibilitychange", () => {
      hiddenPaused = document.hidden;
      if (document.hidden) {
        stopMusic(true);
        void ctx?.suspend();
      } else if (unlocked && musicMode !== "off") {
        void ctx?.resume();
        void startMusic(musicMode);
      }
    });
  }
}

function bindUnlock(): void {
  if (typeof window === "undefined") return;
  if ((bindUnlock as { bound?: boolean }).bound) return;
  (bindUnlock as { bound?: boolean }).bound = true;
  const unlock = () => sfx.unlock();
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("touchstart", unlock, { passive: true });
  window.addEventListener("click", unlock, { passive: true });
}

export function setMusicMode(mode: "off" | "hq" | "battle"): void {
  requestedMusic = mode;
  musicMode = !enabled || muteAll ? "off" : mode;
  ensureMusic();
  bindUnlock();
  if (musicMode === "off") stopMusic(true);
  else if (unlocked) void startMusic(musicMode);
}

function playCue(file: string): void {
  if (!enabled || muteAll || sfxVol <= 0.01) return;
  const audioCtx = audio();
  if (!audioCtx) return;
  void loadBuffer(file).then((buffer) => {
    if (!buffer || !enabled || muteAll) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(sfxBus(audioCtx));
    src.start();
  });
}

export const sfx = {
  unlock(): void {
    ensureContext();
    unlocked = true;
    ensureMusic();
    bindUnlock();
    if (musicMode !== "off") void startMusic(musicMode);
    publishGains();
  },
  weapon(typeId: string): void {
    const audioCtx = audio();
    if (!audioCtx || !allow(`w-${typeId}`, 40)) return;
    const now = audioCtx.currentTime;
    if (typeId === "mortar_battery" || typeId === "bazooka_team" || typeId === "javelin_atgm_team") {
      noiseBurst(audioCtx, now, 0.12, 0.16, "lowpass", 500, 0.7);
      subImpact(audioCtx, now, 90, 48, 0.08, 0.08, 220);
      bump(1.6);
      return;
    }
    noiseBurst(audioCtx, now, 0.045, 0.14, "bandpass", typeId === "sniper_nest" ? 1800 : 1400, 0.9);
    bump(0.6);
  },
  gun(): void {
    this.weapon("rifle_squad");
  },
  sniper(): void {
    this.weapon("sniper_nest");
  },
  rocket(): void {
    this.weapon("bazooka_team");
  },
  explosion(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("boom", 50)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.18, 0.2, "lowpass", 280, 0.6);
    subImpact(audioCtx, now, 80, 40, 0.16, 0.12, 180);
    bump(2.4);
  },
  flak(): void {
    this.weapon("flak_cannon");
  },
  cash(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("cash", 70)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.028, 0.05, "bandpass", 2100, 1.4);
  },
  place(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("place", 60)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 110, 48, 0.065, 0.16, 220);
    noiseBurst(audioCtx, now, 0.045, 0.1, "lowpass", 600, 0.7);
    noiseBurst(audioCtx, now + 0.038, 0.022, 0.12, "bandpass", 2400, 1.6);
    bump(2);
    buzz(18);
  },
  upgrade(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("upgrade", 70)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.055, 0.12, "bandpass", 2400, 1.2);
    subImpact(audioCtx, now + 0.065, 140, 90, 0.05, 0.12, 260);
    noiseBurst(audioCtx, now + 0.065, 0.028, 0.1, "bandpass", 2800, 1.8);
  },
  sell(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("sell", 70)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.024, 0.1, "bandpass", 2300, 1.5);
    noiseBurst(audioCtx, now + 0.055, 0.022, 0.09, "bandpass", 1700, 1.3);
  },
  deny(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("deny", 80)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 120, 80, 0.065, 0.1, 240);
    noiseBurst(audioCtx, now, 0.03, 0.06, "bandpass", 700, 0.8);
  },
  leak(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("leak", 90)) return;
    const now = audioCtx.currentTime;
    subImpact(audioCtx, now, 85, 42, 0.15, 0.16, 180);
    noiseBurst(audioCtx, now, 0.12, 0.08, "bandpass", 450, 0.7);
    buzz(40);
  },
  radioChirp(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("radio", 180)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.035, 0.06, "bandpass", 1400, 1.4);
    noiseBurst(audioCtx, now + 0.05, 0.028, 0.05, "bandpass", 1900, 1.6);
  },
  siren(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("siren", 200)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.16, 0.08, "bandpass", 1600, 0.8);
  },
  horn(): void {
    this.wave();
  },
  wave(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("wave", 120)) return;
    const now = audioCtx.currentTime;
    noiseBurst(audioCtx, now, 0.075, 0.12, "bandpass", 2000, 0.9);
    subImpact(audioCtx, now, 95, 70, 0.06, 0.08, 200);
    noiseBurst(audioCtx, now + 0.09, 0.02, 0.09, "bandpass", 2200, 1.6);
    noiseBurst(audioCtx, now + 0.12, 0.018, 0.08, "bandpass", 2200, 1.6);
  },
  chirp(): void {
    this.ui();
  },
  ability(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("ability", 80)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.06, 0.1, "bandpass", 1500, 1);
  },
  ui(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("ui", 30)) return;
    const now = audioCtx.currentTime;
    const dur = 0.018 + Math.random() * 0.014;
    noiseBurst(audioCtx, now, dur, 0.07, "bandpass", 1800 + Math.random() * 1400, 1.8);
    subImpact(audioCtx, now, 280, 220, 0.012, 0.025, 500);
  },
  whoosh(): void {
    const audioCtx = audio();
    if (!audioCtx || !allow("whoosh", 80)) return;
    noiseBurst(audioCtx, audioCtx.currentTime, 0.1, 0.05, "bandpass", 700, 0.7);
  },
  victory(): void {
    if (!allow("victory", 200)) return;
    playCue("mission_victory.wav");
  },
  defeat(): void {
    if (!allow("defeat", 200)) return;
    playCue("mission_defeat.wav");
  },
  bossWarning(): void {
    if (!allow("boss-warning", 400)) return;
    playCue("boss_warning.wav");
  },
  powerTrigger(): void {
    if (!allow("power-trigger", 120)) return;
    playCue("power_trigger.wav");
  },
};

bindUnlock();
