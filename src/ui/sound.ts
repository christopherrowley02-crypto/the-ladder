/**
 * Synthesised move sounds via WebAudio (no audio assets to license or download).
 */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function blip(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function playMoveSound(info: { capture: boolean; check: boolean }): void {
  if (info.check) {
    blip(880, 0.09, 'triangle', 0.18);
    blip(660, 0.12, 'triangle', 0.14, 0.07);
  } else if (info.capture) {
    blip(220, 0.12, 'square', 0.12);
    blip(140, 0.1, 'sine', 0.2, 0.01);
  } else {
    blip(330, 0.07, 'sine', 0.22);
  }
}

export function playEndSound(win: boolean | null): void {
  if (win === null) {
    blip(440, 0.25, 'sine', 0.15);
  } else if (win) {
    blip(523, 0.12, 'triangle', 0.18);
    blip(659, 0.12, 'triangle', 0.18, 0.12);
    blip(784, 0.22, 'triangle', 0.18, 0.24);
  } else {
    blip(392, 0.18, 'sine', 0.18);
    blip(311, 0.3, 'sine', 0.18, 0.16);
  }
}
