// All audio is procedural via Tone.js — no asset files (SPEC-v0.1.md).
// Nothing starts until ensureAudio() is called from a user gesture.

import * as Tone from "tone";

let ready = false;
let built = false;
let muted = false;
let mode = "workshop"; // "workshop" | "focus" | "hyper"
const s = {};

const WORKSHOP_BPM = 78;
const FOCUS_BPM = 114;
const HYPER_BPM = 144;

const MODE_BPM = { workshop: WORKSHOP_BPM, focus: FOCUS_BPM, hyper: HYPER_BPM };

export async function ensureAudio() {
  if (ready) return;
  ready = true;
  try {
    await Tone.start();
    build();
    Tone.getDestination().mute = muted;
    const transport = Tone.getTransport();
    transport.bpm.value = MODE_BPM[mode];
    transport.start();
  } catch {
    // No audio context available — the garage stays silent.
  }
}

export function setMuted(m) {
  muted = m;
  try {
    Tone.getDestination().mute = m;
  } catch {
    // audio not started yet; ensureAudio applies the flag later
  }
}

export function getMuted() {
  return muted;
}

// v0.2.1 — three music modes (§2 + §5 addendum), crossfaded over ~1s.
// All loops run continuously; the mode just decides which gain is open,
// so the crossfade is a set of gain ramps plus a tempo glide.
export function setMusicMode(m) {
  mode = m;
  if (!built) return;
  try {
    s.workshopGain.gain.rampTo(m === "workshop" ? 1 : 0, 1);
    s.focusGain.gain.rampTo(m === "focus" ? 1 : 0, 1);
    s.hyperGain.gain.rampTo(m === "hyper" ? 1 : 0, 1);
    Tone.getTransport().bpm.rampTo(MODE_BPM[m], 1);
  } catch {
    // audio not started yet; ensureAudio applies the mode later
  }
}

export function getMusicMode() {
  return mode;
}

function build() {
  if (built) return;
  built = true;

  // ---- music: two lo-fi loops, A dorian, same palette --------------------
  // workshop = calm and sparse; focus = steadier pulse, more forward motion.
  // Both play continuously into their own gain; setMusicMode crossfades.
  const musicBus = new Tone.Volume(-18).toDestination();
  s.musicBus = musicBus;
  s.workshopGain = new Tone.Gain(mode === "workshop" ? 1 : 0).connect(musicBus);
  s.focusGain = new Tone.Gain(mode === "focus" ? 1 : 0).connect(musicBus);
  s.hyperGain = new Tone.Gain(mode === "hyper" ? 1 : 0).connect(musicBus);

  const leadDelay = new Tone.FeedbackDelay(0.42, 0.25);
  leadDelay.wet.value = 0.2;
  const lead = new Tone.Synth({
    oscillator: { type: "triangle" },
    envelope: { attack: 0.03, decay: 0.4, sustain: 0.15, release: 1.4 },
    volume: -4,
  }).chain(new Tone.Filter(1400, "lowpass"), leadDelay, s.workshopGain);

  const bass = new Tone.Synth({
    oscillator: { type: "square" },
    envelope: { attack: 0.06, decay: 0.5, sustain: 0.4, release: 1.2 },
    volume: -14,
  }).chain(new Tone.Filter(320, "lowpass"), s.workshopGain);

  const leadPart = new Tone.Part(
    (time, n) => lead.triggerAttackRelease(n.note, n.dur, time, 0.6),
    [
      { time: "0:0", note: "E4", dur: "4n" },
      { time: "0:2", note: "G4", dur: "8n" },
      { time: "1:0", note: "A4", dur: "2n" },
      { time: "2:2", note: "C5", dur: "8n" },
      { time: "2:3", note: "B4", dur: "8n" },
      { time: "3:0", note: "A4", dur: "2n" },
      { time: "4:0", note: "G4", dur: "4n" },
      { time: "4:2", note: "E4", dur: "4n" },
      { time: "5:1", note: "D4", dur: "2n" },
      { time: "6:0", note: "F#4", dur: "4n" },
      { time: "6:2", note: "E4", dur: "8n" },
      { time: "7:0", note: "E4", dur: "2n" },
    ]
  );
  leadPart.loop = true;
  leadPart.loopEnd = "8m";
  leadPart.start(0);

  const bassPart = new Tone.Part(
    (time, n) => bass.triggerAttackRelease(n.note, "1m", time, 0.5),
    [
      { time: "0:0", note: "A2" },
      { time: "1:0", note: "A2" },
      { time: "2:0", note: "C3" },
      { time: "3:0", note: "C3" },
      { time: "4:0", note: "G2" },
      { time: "5:0", note: "G2" },
      { time: "6:0", note: "D3" },
      { time: "7:0", note: "E2" },
    ]
  );
  bassPart.loop = true;
  bassPart.loopEnd = "8m";
  bassPart.start(0);

  // ---- focus mode: same instruments, steady pulse, still warm ------------
  const fLeadDelay = new Tone.FeedbackDelay(0.26, 0.2);
  fLeadDelay.wet.value = 0.16;
  const fLead = new Tone.Synth({
    oscillator: { type: "triangle" },
    envelope: { attack: 0.02, decay: 0.25, sustain: 0.12, release: 0.7 },
    volume: -5,
  }).chain(new Tone.Filter(1500, "lowpass"), fLeadDelay, s.focusGain);

  const fBass = new Tone.Synth({
    oscillator: { type: "square" },
    envelope: { attack: 0.015, decay: 0.18, sustain: 0.45, release: 0.25 },
    volume: -14,
  }).chain(new Tone.Filter(340, "lowpass"), s.focusGain);

  // soft off-beat tick for the pulse — closer to a brushed hat than a hi-hat
  const fHat = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.001, decay: 0.035, sustain: 0 },
    volume: -27,
  }).chain(new Tone.Filter(1800, "bandpass"), s.focusGain);

  const fBassNotes = [
    "A2", "A2", "A2", "A2", "A2", "A2", "G2", "A2",
    "C3", "C3", "C3", "C3", "C3", "C3", "D3", "C3",
    "G2", "G2", "G2", "G2", "G2", "G2", "E2", "G2",
    "A2", "A2", "A2", "A2", "D3", "D3", "E3", "E3",
  ];
  const fBassSeq = new Tone.Sequence(
    (time, n) => fBass.triggerAttackRelease(n, "16n", time, 0.4),
    fBassNotes,
    "8n"
  );
  fBassSeq.start(0);

  const fLeadPart = new Tone.Part(
    (time, n) => fLead.triggerAttackRelease(n.note, n.dur, time, 0.55),
    [
      { time: "0:0", note: "A4", dur: "8n" },
      { time: "0:1:2", note: "C5", dur: "8n" },
      { time: "0:2", note: "B4", dur: "8n" },
      { time: "0:3:2", note: "G4", dur: "8n" },
      { time: "1:1", note: "E4", dur: "8n" },
      { time: "1:2:2", note: "G4", dur: "4n" },
      { time: "2:0", note: "A4", dur: "8n" },
      { time: "2:1:2", note: "B4", dur: "8n" },
      { time: "2:2:2", note: "D5", dur: "8n" },
      { time: "2:3:2", note: "C5", dur: "8n" },
      { time: "3:0:2", note: "B4", dur: "8n" },
      { time: "3:2", note: "A4", dur: "4n" },
    ]
  );
  fLeadPart.loop = true;
  fLeadPart.loopEnd = "4m";
  fLeadPart.start(0);

  // a whisper on the beat, an accent on the off-beat
  const fHatSeq = new Tone.Sequence(
    (time, vel) => fHat.triggerAttackRelease("16n", time, vel),
    [0.12, 0.3],
    "8n"
  );
  fHatSeq.start(0);

  // ---- hyper mode: fast, bright, bouncy — Lotl at triple caffeine --------
  const hLead = new Tone.Synth({
    oscillator: { type: "triangle" },
    envelope: { attack: 0.004, decay: 0.12, sustain: 0.08, release: 0.18 },
    volume: -5,
  }).chain(new Tone.Filter(2200, "lowpass"), s.hyperGain);

  const hBass = new Tone.Synth({
    oscillator: { type: "square" },
    envelope: { attack: 0.008, decay: 0.1, sustain: 0.3, release: 0.12 },
    volume: -14,
  }).chain(new Tone.Filter(420, "lowpass"), s.hyperGain);

  const hHat = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.001, decay: 0.028, sustain: 0 },
    volume: -26,
  }).chain(new Tone.Filter(2600, "bandpass"), s.hyperGain);

  // octave-bouncing eighth-note bass, 4 bars of A dorian
  const hBassNotes = [
    "A2", "A3", "A2", "A3", "A2", "A3", "G2", "A3",
    "C3", "C4", "C3", "C4", "C3", "C4", "D3", "C4",
    "G2", "G3", "G2", "G3", "G2", "G3", "F#2", "G3",
    "A2", "A3", "D3", "E3", "A2", "A3", "E3", "E2",
  ];
  const hBassSeq = new Tone.Sequence(
    (time, n) => hBass.triggerAttackRelease(n, "16n", time, 0.45),
    hBassNotes,
    "8n"
  );
  hBassSeq.start(0);

  const hLeadPart = new Tone.Part(
    (time, n) => hLead.triggerAttackRelease(n.note, n.dur, time, 0.55),
    [
      { time: "0:0", note: "E5", dur: "16n" },
      { time: "0:0:2", note: "C5", dur: "16n" },
      { time: "0:1", note: "A4", dur: "16n" },
      { time: "0:1:2", note: "C5", dur: "16n" },
      { time: "0:2", note: "E5", dur: "8n" },
      { time: "0:3", note: "A5", dur: "8n" },
      { time: "1:0", note: "G5", dur: "16n" },
      { time: "1:0:2", note: "E5", dur: "16n" },
      { time: "1:1", note: "C5", dur: "8n" },
      { time: "1:2", note: "D5", dur: "16n" },
      { time: "1:2:2", note: "E5", dur: "16n" },
      { time: "1:3", note: "G5", dur: "8n" },
      { time: "2:0", note: "B4", dur: "16n" },
      { time: "2:0:2", note: "D5", dur: "16n" },
      { time: "2:1", note: "G4", dur: "8n" },
      { time: "2:2", note: "B4", dur: "8n" },
      { time: "2:3", note: "D5", dur: "8n" },
      { time: "3:0", note: "E5", dur: "16n" },
      { time: "3:0:2", note: "C5", dur: "16n" },
      { time: "3:1", note: "A4", dur: "8n" },
      { time: "3:2", note: "B4", dur: "16n" },
      { time: "3:2:2", note: "C5", dur: "16n" },
      { time: "3:3", note: "A4", dur: "8n" },
    ]
  );
  hLeadPart.loop = true;
  hLeadPart.loopEnd = "4m";
  hLeadPart.start(0);

  // driving hat: accents on the beat, motion in between
  const hHatSeq = new Tone.Sequence(
    (time, vel) => hHat.triggerAttackRelease("32n", time, vel),
    [0.32, 0.14, 0.2, 0.14],
    "8n"
  );
  hHatSeq.start(0);

  // ---- sfx ---------------------------------------------------------------
  s.walk = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.001, decay: 0.03, sustain: 0 },
    volume: -34,
  }).chain(new Tone.Filter(500, "lowpass"), Tone.getDestination());

  s.climb = new Tone.MembraneSynth({
    pitchDecay: 0.012,
    octaves: 1.5,
    envelope: { attack: 0.001, decay: 0.09, sustain: 0 },
    volume: -24,
  }).toDestination();

  const flareDelay = new Tone.FeedbackDelay(0.3, 0.2);
  flareDelay.wet.value = 0.25;
  s.flare = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.2, release: 0.8 },
    volume: -16,
  }).chain(flareDelay, Tone.getDestination());

  s.dim = new Tone.Synth({
    oscillator: { type: "sine" },
    envelope: { attack: 0.02, decay: 0.4, sustain: 0, release: 0.25 },
    volume: -18,
  }).toDestination();

  // v0.2 — habitat sounds, all quieter than what exists (SPEC-v0.2.md §6)

  // surface hop: soft short thud, quieter than the climb taps
  s.hop = new Tone.MembraneSynth({
    pitchDecay: 0.008,
    octaves: 1.2,
    envelope: { attack: 0.001, decay: 0.06, sustain: 0 },
    volume: -31,
  }).toDestination();

  // sit on crate: single soft creak/settle
  s.sit = new Tone.NoiseSynth({
    noise: { type: "brown" },
    envelope: { attack: 0.008, decay: 0.13, sustain: 0 },
    volume: -30,
  }).chain(new Tone.Filter(340, "lowpass"), Tone.getDestination());

  // tinker: tiny metallic tick per wrench frame (timing irregularity lives
  // in the creature engine, not here)
  s.tick = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.045, release: 0.01 },
    harmonicity: 5.1,
    modulationIndex: 16,
    octaves: 0.6,
    volume: -34,
  }).toDestination();

  // stretch/yawn: single soft exhale, very quiet
  s.exhale = new Tone.NoiseSynth({
    noise: { type: "pink" },
    envelope: { attack: 0.18, decay: 0.5, sustain: 0 },
    volume: -36,
  }).chain(new Tone.Filter(700, "lowpass"), Tone.getDestination());

  // v0.3.1 — the unlock (SPEC-v0.3.1.md addendum). The clunk-click is the
  // heaviest sound in the app; the sting is the ONE moment Lotl may be loud.
  s.unlockClunk = new Tone.MembraneSynth({
    pitchDecay: 0.02,
    octaves: 1.6,
    envelope: { attack: 0.001, decay: 0.16, sustain: 0 },
    volume: -14,
  }).toDestination();

  s.unlockClick = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.09, release: 0.02 },
    harmonicity: 4.1,
    modulationIndex: 22,
    octaves: 1.1,
    volume: -20,
  }).toDestination();

  const stingDelay = new Tone.FeedbackDelay(0.22, 0.18);
  stingDelay.wet.value = 0.2;
  s.sting = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "triangle" },
    envelope: { attack: 0.01, decay: 0.25, sustain: 0.25, release: 0.9 },
    volume: -10,
  }).chain(stingDelay, Tone.getDestination());

  s.stingBass = new Tone.Synth({
    oscillator: { type: "square" },
    envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 0.6 },
    volume: -16,
  }).chain(new Tone.Filter(400, "lowpass"), Tone.getDestination());

  s.bell = new Tone.FMSynth({
    harmonicity: 8,
    modulationIndex: 6,
    oscillator: { type: "sine" },
    envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.4 },
    modulation: { type: "sine" },
    modulationEnvelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.2 },
    volume: -18,
  }).toDestination();
}

const live = () => ready && built && !muted;

export const sfx = {
  walk() {
    if (!live()) return;
    try {
      s.walk.triggerAttackRelease("32n");
    } catch {}
  },
  climb() {
    if (!live()) return;
    try {
      s.climb.triggerAttackRelease("G3", "32n");
    } catch {}
  },
  flare() {
    if (!live()) return;
    try {
      const now = Tone.now();
      s.flare.triggerAttackRelease("A4", "8n", now, 0.5);
      s.flare.triggerAttackRelease("E5", "8n", now + 0.1, 0.5);
      s.flare.triggerAttackRelease("A5", "4n", now + 0.2, 0.45);
    } catch {}
  },
  dim() {
    if (!live()) return;
    try {
      s.dim.triggerAttackRelease(110, "4n");
      s.dim.frequency.rampTo(80, 0.25);
    } catch {}
  },
  bell() {
    if (!live()) return;
    try {
      s.bell.triggerAttackRelease("A5", "16n");
    } catch {}
  },
  hop() {
    if (!live()) return;
    try {
      s.hop.triggerAttackRelease("E3", "32n");
    } catch {}
  },
  sit() {
    if (!live()) return;
    try {
      s.sit.triggerAttackRelease("16n");
    } catch {}
  },
  tick() {
    if (!live()) return;
    try {
      s.tick.triggerAttackRelease("C6", "64n");
    } catch {}
  },
  exhale() {
    if (!live()) return;
    try {
      s.exhale.triggerAttackRelease("4n");
    } catch {}
  },
  // metallic unlock: weight, then release
  unlock() {
    if (!live()) return;
    try {
      const now = Tone.now();
      s.unlockClunk.triggerAttackRelease("A1", "16n", now);
      s.unlockClick.triggerAttackRelease("E6", "32n", now + 0.13, 0.8);
    } catch {}
  },
  // bright major-key sting, ~2.5s, ducking the background music
  sting() {
    if (!live()) return;
    try {
      const now = Tone.now();
      s.musicBus.volume.rampTo(-32, 0.15);
      const notes = [
        ["A3", 0], ["C#4", 0.12], ["E4", 0.24], ["A4", 0.36],
        ["C#5", 0.5], ["E5", 0.66], ["A5", 0.92],
      ];
      for (const [n, t] of notes) s.sting.triggerAttackRelease(n, "8n", now + t, 0.55);
      s.sting.triggerAttackRelease(["A4", "C#5", "E5"], "2n", now + 1.3, 0.5);
      s.stingBass.triggerAttackRelease("A2", "2n", now, 0.5);
      s.stingBass.triggerAttackRelease("A2", "2n", now + 1.3, 0.4);
      s.musicBus.volume.rampTo(-18, 1.2, now + 2.4); // crossfade the room back in
    } catch {}
  },
};
