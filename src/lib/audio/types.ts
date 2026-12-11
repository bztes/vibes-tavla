/**
 * What the audio manager plays and where. A source hands it items; an output (this tablet or a
 * target of the output service) plays them.
 */
import type { ToastSource } from '#lib/notifications.svelte.js';
import type { OutputMedia } from '#lib/services/output/index.js';

/** One thing to play: a song, a station. */
export interface AudioItem {
	/** where this tablet streams it from */
	url: string;
	/** what a target gets; its title, artist, album and duration also go to the lock screen */
	media: OutputMedia;
	/** a live stream: no position, pausing lets go of it, playing again tunes in anew */
	live?: boolean;
	/** a picture for the lock screen */
	artwork?: string;
}

/** Something that plays through the audio manager. Only one has the sound at a time. */
export interface AudioSource {
	/** who plays: its toasts name it */
	readonly owner: ToastSource;
	/** the item played through; never for a live stream, which fails instead */
	ended?(): void;
	/**
	 * The item could not be played, or a live stream broke off. Still counted as playing: the source
	 * goes on to another item, tries again (`audio.retry`) or gives up (`audio.pause`).
	 */
	failed(): void;
	/** the item makes sound (again) */
	started?(): void;
	/** where the item is, s; also while the screen is off */
	progress?(time: number): void;
	/** it lost the sound (another source took it, or it was stopped), at `time` s of its item */
	released?(time: number): void;
	/** lock screen and headset buttons; without them the buttons are not offered */
	next?(): void;
	previous?(): void;
}

/** What an output tells the manager. */
export interface OutputEvents {
	/** it makes sound */
	playing(): void;
	/** it paused by itself or with its own remote */
	paused(): void;
	/** it waits for data */
	waiting(): void;
	time(seconds: number): void;
	duration(seconds: number): void;
	/** the receiver's volume, as it told; undefined: it has none */
	volume(percent: number | undefined): void;
	ended(): void;
	failed(): void;
	/** the browser does not let it start without a tap */
	blocked(): void;
	/** the receiver did not take the item */
	unreachable(error: unknown): void;
}

/** Where items play: this tablet or a target. */
export interface Output {
	/** Takes `item`, from `at` s on; starts it if `play`. */
	load(item: AudioItem, at: number, play: boolean): void;
	play(): void;
	pause(): void;
	/** Lets go of the item. */
	stop(): void;
	seek(seconds: number): void;
	/** 0–100; `commit`: let go of the slider, so a receiver is told now */
	setVolume(percent: number, commit: boolean): void;
	/** where the item is now, s */
	position(): number;
	/** Lets go of everything; the output is not used again. */
	destroy(): void;
}
