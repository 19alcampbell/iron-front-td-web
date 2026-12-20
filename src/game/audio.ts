let ctx: AudioContext | null = null;
let enabled = true;
let master = 0.8;

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function setAudioEnabled(on: boolean): void {
  enabled = on;
}

export function setMasterVolume(v: number): void {
  master = Math.max(0, Math.min(1, v));
}

function envGain(audio: AudioContext, duration: number, peak: number): GainNode {
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(peak * master, audio.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
  g.connect(audio.destination);
  return g;
}

function tone(freq: number, duration: number, type: OscillatorType, peak: number, slide = 0): void {
  const audio = ac();
  if (!audio) return;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audio.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + duration);
  osc.connect(envGain(audio, duration, peak));
  osc.start();
  osc.stop(audio.currentTime + duration + 0.02);
}

function noise(duration: number, peak: number, hp = 400): void {
  const audio = ac();
  if (!audio) return;
  const buffer = audio.createBuffer(1, Math.floor(audio.sampleRate * duration), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = hp;
  src.connect(filter);
  filter.connect(envGain(audio, duration, peak));
  src.start();
}

export const sfx = {
  unlock(): void {
    ac();
  },
  gun(): void {
    noise(0.05, 0.18, 900);
    tone(180, 0.05, "square", 0.05, -80);
  },
  sniper(): void {
    noise(0.08, 0.22, 600);
    tone(420, 0.09, "sawtooth", 0.06, -260);
  },
  rocket(): void {
    noise(0.12, 0.16, 300);
    tone(140, 0.14, "sawtooth", 0.05, 80);
  },
  explosion(): void {
    noise(0.28, 0.28, 80);
    tone(90, 0.25, "triangle", 0.12, -50);
  },
  flak(): void {
    noise(0.07, 0.16, 1200);
    tone(640, 0.06, "square", 0.04, -200);
  },
  cash(): void {
    tone(880, 0.08, "sine", 0.08);
    tone(1320, 0.12, "sine", 0.06);
  },
  place(): void {
    tone(240, 0.08, "triangle", 0.08, 80);
  },
  deny(): void {
    tone(140, 0.12, "square", 0.07, -40);
  },
  leak(): void {
    tone(180, 0.18, "sawtooth", 0.08, -80);
  },
  siren(): void {
    tone(520, 0.45, "sawtooth", 0.08, 180);
    tone(390, 0.45, "sawtooth", 0.06, -80);
  },
  ability(): void {
    tone(300, 0.16, "triangle", 0.08, 220);
  },
  ui(): void {
    tone(520, 0.05, "sine", 0.05);
  },
  victory(): void {
    tone(392, 0.18, "triangle", 0.08);
    setTimeout(() => tone(523, 0.18, "triangle", 0.08), 140);
    setTimeout(() => tone(659, 0.28, "triangle", 0.09), 280);
  },
  defeat(): void {
    tone(220, 0.3, "sawtooth", 0.08, -80);
  },
};
