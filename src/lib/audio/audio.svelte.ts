/**
 * The tablet's audio: one source has the sound at a time (one stops when another starts), and it plays on one output for the whole tablet, this tablet or a target of the output service.
 * Picking another output moves what plays there, on where it was.
 *
 * A source hands over an item with `play` and is told what happens to it (`AudioSource`); everything
 * else (transport, volume, lock screen buttons, the tap the browser wants) is done here.
 */
import { browser } from '$app/env';
import { untrack } from 'svelte';
import { notifier, type ToastHandle } from '#lib/notifications.svelte.js';
import { screen } from '#lib/screen.svelte.js';
import { audioOutput, sameTarget, type OutputTarget } from '#lib/services/output/index.js';
import { LocalOutput } from './local-output';
import { RemoteOutput } from './remote-output';
import type { AudioItem, AudioSource, Output, OutputEvents } from './types';

export type { AudioItem, AudioSource } from './types';

/** where the tablet's volume and output are kept between visits */
const VOLUME_KEY = 'audio-volume';
const OUTPUT_KEY = 'audio-output';
/** where the volume was kept before it was the whole tablet's */
const OLD_VOLUME_KEY = 'music-volume';

export interface AudioDeps {
	storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
	createOutput(target: OutputTarget | null, events: OutputEvents, volume: number): Output;
}

const defaults: AudioDeps = {
	storage: globalThis.localStorage,
	createOutput: (target, events, volume) =>
		target
			? (audioOutput(target, events, volume) ?? new RemoteOutput(target, events))
			: new LocalOutput(events, volume)
};

const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)));

export class AudioManager {
	/** the source that has the sound */
	source = $state.raw<AudioSource | null>(null);
	/** what it plays */
	item = $state.raw<AudioItem | null>(null);
	/** where it plays; null: this tablet */
	output = $state.raw<OutputTarget | null>(null);
	playing = $state(false);
	/** waiting for sound since it was told to play */
	#waiting = $state(false);
	/** playing on this tablet, but no sound yet */
	loading = $derived(this.playing && !this.output && this.#waiting);
	/** s */
	duration = $state(0);
	/** the tablet's volume, 0–100 */
	tabletVolume = $state(100);
	/** the target's volume, 0–100, as it last told; undefined: it has none or did not tell yet */
	targetVolume = $state<number | undefined>(undefined);
	/** the volume of where it plays; undefined: a target without volume control */
	volume = $derived(this.output ? this.targetVolume : this.tabletVolume);

	#time = $state(0);
	/** where the item is, s; stands still while the screen is off */
	#shownTime = $derived.by(() => (screen.off ? untrack(() => this.#time) : this.#time));
	get time() {
		return this.#shownTime;
	}

	#deps: AudioDeps;
	#out: Output | undefined;
	#hint: ToastHandle | undefined;
	#retry: ReturnType<typeof setTimeout> | undefined;

	constructor(deps: AudioDeps = defaults) {
		this.#deps = deps;
		const s = deps.storage;
		const v = Number(s?.getItem(VOLUME_KEY) ?? s?.getItem(OLD_VOLUME_KEY) ?? 100);
		this.tabletVolume = Number.isFinite(v) ? clamp(v) : 100;
		try {
			const t = JSON.parse(s?.getItem(OUTPUT_KEY) ?? 'null') as OutputTarget | null;
			// one kept before targets had an id: back to this tablet
			this.output = t?.id ? t : null;
		} catch {
			this.output = null;
		}
	}

	/** Whether `source` has the sound (playing or paused). */
	has(source: AudioSource) {
		return this.source === source;
	}

	/** Plays `item` of `source` from `at` s on; the source that had the sound lets go of it. */
	play(source: AudioSource, item: AudioItem, at = 0) {
		// the output takes the new item in place of the old one: no stop in between
		if (this.source && this.source !== source) this.#drop(this.#position(), false);
		this.source = source;
		this.item = item;
		this.duration = item.media.duration ?? 0;
		this.#time = at;
		this.playing = true;
		this.#waiting = true;
		clearTimeout(this.#retry);
		this.#hint?.dismiss();
		this.#current().load(item, at, true);
		this.#session();
	}

	/** Plays the item again from the start, e.g. after it failed. */
	reload() {
		if (this.source && this.item) this.play(this.source, this.item);
	}

	/** Plays the item again from the start after `ms`, if it is still meant to play: a stream that broke off. */
	retry(ms: number) {
		const item = this.item;
		clearTimeout(this.#retry);
		this.#waiting = true;
		this.#retry = setTimeout(() => {
			if (this.item === item && this.playing) this.reload();
		}, ms);
	}

	resume() {
		if (!this.item) return;
		this.playing = true;
		this.#waiting = true;
		this.#current().play();
	}

	pause() {
		if (!this.item) return;
		this.playing = false;
		this.#current().pause();
	}

	toggle() {
		if (this.playing) this.pause();
		else this.resume();
	}

	/** Stops and lets go of the item; with `source`, only if that one has the sound. */
	stop(source?: AudioSource) {
		if (source && source !== this.source) return;
		const at = this.#position();
		this.#out?.stop();
		this.#drop(at);
	}

	seek(seconds: number) {
		if (!this.item || this.item.live) return;
		this.#time = seconds;
		this.#current().seek(seconds);
	}

	/** Sets the volume of where it plays; `commit`: let go, so a target is told now. */
	setVolume(percent: number, commit = true) {
		const v = clamp(percent);
		if (this.output) this.targetVolume = v;
		else {
			this.tabletVolume = v;
			if (commit) this.#deps.storage?.setItem(VOLUME_KEY, String(v));
		}
		this.#out?.setVolume(v, commit);
	}

	/** Moves the sound to a target, or back to this tablet (null), on where it was. */
	playOn(target: OutputTarget | null) {
		if (sameTarget(this.output, target)) return;
		const item = this.item;
		const at = this.#position();
		this.#out?.destroy();
		this.#out = undefined;
		this.output = target;
		this.targetVolume = undefined;
		if (target) this.#deps.storage?.setItem(OUTPUT_KEY, JSON.stringify(target));
		else this.#deps.storage?.removeItem(OUTPUT_KEY);
		if (!item) return;
		this.#time = at;
		this.#waiting = true;
		this.#current().load(item, at, this.playing);
	}

	#position() {
		return this.item?.live ? 0 : (this.#out?.position() ?? this.#time);
	}

	/** Lets go of the item; its source is told where it was. `session`: clear the lock screen. */
	#drop(at: number, session = true) {
		const source = this.source;
		clearTimeout(this.#retry);
		this.source = null;
		this.item = null;
		this.playing = false;
		this.#time = 0;
		this.duration = 0;
		this.#hint?.dismiss();
		if (session) this.#session();
		source?.released?.(at);
	}

	#current() {
		if (this.#out) return this.#out;
		const out = this.#deps.createOutput(
			this.output,
			this.#events(() => out),
			this.tabletVolume
		);
		return (this.#out = out);
	}

	/** What `out` tells, while it is still the output. */
	#events(out: () => Output): OutputEvents {
		const on =
			<A extends unknown[]>(fn: (...args: A) => void) =>
			(...args: A) => {
				if (this.#out === out()) fn(...args);
			};
		const halt = () => (this.playing = false);
		return {
			playing: on(() => {
				this.playing = true;
				this.#waiting = false;
				this.#hint?.dismiss();
				this.source?.started?.();
			}),
			paused: on(halt),
			waiting: on(() => (this.#waiting = true)),
			time: on((t: number) => {
				this.#time = t;
				this.source?.progress?.(t);
			}),
			duration: on((d: number) => (this.duration = d)),
			volume: on((v: number | undefined) => (this.targetVolume = v)),
			ended: on(() => {
				halt();
				this.source?.ended?.();
			}),
			// the source goes on, tries again or pauses
			failed: on(() => {
				this.#waiting = false;
				this.source?.failed();
			}),
			blocked: on(() => {
				halt();
				const owner = this.source?.owner;
				if (!owner) return;
				this.#hint = notifier(owner).info('Tap to keep playing', this.item?.media.title, {
					key: 'autoplay',
					duration: 0,
					action: { label: 'Play', run: () => this.resume() }
				});
			}),
			unreachable: on((e: unknown) => {
				halt();
				const target = this.output;
				if (!target) return;
				notifier(target.connection).error(`Could not play on ${target.name}`, e, {
					key: 'output',
					action: {
						label: 'Play here',
						run: () => {
							this.playOn(null);
							this.resume();
						}
					}
				});
			})
		};
	}

	/** Lock screen and headset buttons for what plays. */
	#session() {
		if (!browser || !('mediaSession' in navigator)) return;
		const session = navigator.mediaSession;
		const item = this.item;
		const source = this.source;
		session.metadata = item
			? new MediaMetadata({
					title: item.media.title,
					artist: item.media.artist ?? '',
					album: item.media.album ?? '',
					artwork: item.artwork ? [{ src: item.artwork }] : []
				})
			: null;
		const handlers: [MediaSessionAction, (() => void) | undefined][] = [
			['play', item ? () => this.resume() : undefined],
			['pause', item ? () => this.pause() : undefined],
			['stop', item ? () => this.stop() : undefined],
			['nexttrack', source?.next && (() => source.next?.())],
			['previoustrack', source?.previous && (() => source.previous?.())]
		];
		for (const [action, run] of handlers) {
			try {
				session.setActionHandler(action, run ?? null);
			} catch {
				// an action this browser does not know
			}
		}
	}
}

export const audio = new AudioManager();
