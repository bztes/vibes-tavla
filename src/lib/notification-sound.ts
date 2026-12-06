/**
 * Short chimes for toasts, synthesized with Web Audio so no sound files are needed.
 * Browsers only allow audio after a user gesture; the context is unlocked on the first touch.
 */
import type { ToastTone } from './notifications.svelte.js';

export type Note = [freq: number, at: number, length: number];

const chimes: Record<Exclude<ToastTone, 'loading'>, { notes: Note[]; wave: OscillatorType }> = {
	success: {
		wave: 'sine',
		notes: [
			[660, 0, 0.18],
			[990, 0.09, 0.3]
		]
	},
	info: { wave: 'sine', notes: [[880, 0, 0.25]] },
	warning: {
		wave: 'triangle',
		notes: [
			[740, 0, 0.16],
			[740, 0.18, 0.22]
		]
	},
	error: {
		wave: 'triangle',
		notes: [
			[520, 0, 0.18],
			[390, 0.12, 0.35]
		]
	}
};

const VOLUME = 0.15;
/** Several toasts at once (e.g. a hub going offline) ring once. */
const MIN_GAP_MS = 250;

let ctx: AudioContext | undefined;
let last = 0;

function context() {
	if (ctx) return ctx;
	if (typeof window === 'undefined' || !('AudioContext' in window)) return;
	ctx = new AudioContext();
	const unlock = () => void ctx?.resume();
	for (const ev of ['pointerdown', 'keydown'] as const)
		window.addEventListener(ev, unlock, { capture: true, passive: true });
	return ctx;
}

if (typeof window !== 'undefined') context();

export function playToastSound(tone: ToastTone) {
	if (tone === 'loading') return;
	const now = performance.now();
	if (now - last < MIN_GAP_MS) return;
	if (playNotes(chimes[tone].notes, chimes[tone].wave, VOLUME)) last = now;
}

/**
 * Plays notes (frequency, start and length in seconds) right away, e.g. an alarm's beeps.
 * False while the browser does not allow sound yet (nobody touched the page since it loaded).
 */
export function playNotes(notes: Note[], wave: OscillatorType, volume: number): boolean {
	const ac = context();
	if (!ac || ac.state !== 'running') return false;
	const t0 = ac.currentTime;
	for (const [freq, at, length] of notes) {
		const osc = ac.createOscillator();
		const gain = ac.createGain();
		osc.type = wave;
		osc.frequency.value = freq;
		gain.gain.setValueAtTime(0, t0 + at);
		gain.gain.linearRampToValueAtTime(volume, t0 + at + 0.01);
		gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + length);
		osc.connect(gain).connect(ac.destination);
		osc.start(t0 + at);
		osc.stop(t0 + at + length + 0.05);
	}
	return true;
}
