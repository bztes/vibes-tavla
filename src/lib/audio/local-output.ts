/**
 * This tablet as an output: one audio element, not in the page, so it plays on whatever view is open.
 */
import type { AudioItem, Output, OutputEvents } from './types';

export class LocalOutput implements Output {
	#audio: HTMLAudioElement;
	#events: OutputEvents;
	#item: AudioItem | undefined;
	/** where to go once the item's data is there, s */
	#resumeAt = 0;
	/** a pause made here, not by the system */
	#pausing = false;

	constructor(events: OutputEvents, volume: number) {
		this.#events = events;
		const a = (this.#audio = new Audio());
		a.preload = 'auto';
		a.volume = volume / 100;
		// a live stream has no position
		a.addEventListener('timeupdate', () => {
			if (this.#item && !this.#item.live) events.time(a.currentTime);
		});
		a.addEventListener('durationchange', () => {
			if (this.#item && Number.isFinite(a.duration)) events.duration(a.duration);
		});
		a.addEventListener('loadedmetadata', () => {
			if (this.#resumeAt) a.currentTime = this.#resumeAt;
			this.#resumeAt = 0;
		});
		a.addEventListener('playing', () => this.#item && events.playing());
		a.addEventListener('waiting', () => this.#item && events.waiting());
		a.addEventListener('pause', () => {
			const ours = this.#pausing;
			this.#pausing = false;
			if (!ours && !a.ended && this.#item) events.paused();
		});
		// a live stream does not end: it broke off
		a.addEventListener(
			'ended',
			() => this.#item && (this.#item.live ? events.failed() : events.ended())
		);
		a.addEventListener('error', () => this.#item && a.getAttribute('src') && events.failed());
	}

	load(item: AudioItem, at: number, play: boolean) {
		this.#item = item;
		this.#resumeAt = at;
		if (item.live && !play) return this.#unload();
		this.#audio.preload = item.live ? 'none' : 'auto';
		// a new src pauses the element first
		if (!this.#audio.paused) this.#pausing = true;
		this.#audio.src = item.url;
		if (play) this.#start();
	}

	play() {
		if (!this.#item) return;
		// a live stream was let go: tune in anew
		if (!this.#audio.getAttribute('src')) this.#audio.src = this.#item.url;
		this.#start();
	}

	pause() {
		if (this.#item?.live) return this.#unload();
		if (this.#audio.paused) return;
		this.#pausing = true;
		this.#audio.pause();
	}

	stop() {
		this.#item = undefined;
		this.#resumeAt = 0;
		this.#unload();
	}

	seek(seconds: number) {
		this.#audio.currentTime = seconds;
	}

	setVolume(percent: number) {
		this.#audio.volume = percent / 100;
	}

	position() {
		return this.#audio.currentTime;
	}

	destroy() {
		this.stop();
	}

	#start() {
		this.#audio.play().catch((e: unknown) => {
			// a newer play() or pause() took over: not an error
			if (e instanceof DOMException && e.name === 'AbortError') return;
			// browsers only start audio after a tap, e.g. after the tablet reloaded
			if (e instanceof DOMException && e.name === 'NotAllowedError') this.#events.blocked();
			else this.#events.failed();
		});
	}

	#unload() {
		if (!this.#audio.paused) this.#pausing = true;
		this.#audio.pause();
		this.#audio.removeAttribute('src');
		this.#audio.load();
	}
}
