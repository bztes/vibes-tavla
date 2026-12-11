/**
 * A receiver as an output, through the cast service. A receiver tells only what changes: the position
 * counts on here between its events, and a stop near the end of an item means it played through.
 */
import {
	castPosition,
	castStatus,
	castTo,
	controlCast,
	followCast,
	isCasting,
	stopCast,
	type CastAction,
	type CastMedia,
	type CastStatus,
	type CastTarget
} from '#lib/services/cast/index.js';
import type { AudioItem, Output, OutputEvents } from './types';

/** How close to its end an item stopping on the receiver counts as played through, s. */
const END_SLACK = 10;

/** The cast service, as the output uses it; replaced in tests. */
export interface CastLink {
	cast(target: CastTarget, media: CastMedia): Promise<void>;
	control(target: CastTarget, action: CastAction): Promise<unknown>;
	status(target: CastTarget): Promise<CastStatus>;
	/** calls `fn` now and whenever what plays on `target` changed; returns the unfollow */
	follow(target: CastTarget, fn: () => void): () => void;
	/** stops quietly: for leaving the receiver */
	stop(target: CastTarget): Promise<unknown>;
}

const service: CastLink = {
	cast: castTo,
	control: controlCast,
	status: castStatus,
	follow: followCast,
	stop: stopCast
};

export class CastOutput implements Output {
	readonly #target: CastTarget;
	#events: OutputEvents;
	#link: CastLink;
	#item: AudioItem | undefined;
	/** the item the receiver got last */
	#sent: AudioItem | undefined;
	/** the receiver played the item: when it stops now, it is over or someone stopped it */
	#heard = false;
	/** where to go once the receiver plays, s */
	#resumeAt = 0;
	#time = 0;
	#duration = 0;
	/** what the receiver last said while playing, and when: the position counts on from there */
	#last: { status: CastStatus; at: number } | null = null;
	#unfollow: (() => void) | undefined;
	#ticker: ReturnType<typeof setInterval> | undefined;

	constructor(target: CastTarget, events: OutputEvents, link: CastLink = service) {
		this.#target = target;
		this.#events = events;
		this.#link = link;
	}

	load(item: AudioItem, at: number, play: boolean) {
		this.#release();
		this.#item = item;
		this.#resumeAt = at;
		this.#time = at;
		this.#duration = item.media.duration ?? 0;
		// followed while it has an item: on to the next item without a new follow
		this.#unfollow ??= this.#link.follow(this.#target, () => void this.sync());
		if (play) void this.#cast();
	}

	play() {
		if (!this.#item) return;
		// a receiver that has not got the item yet (moved to while paused), or let go of it
		if (this.#sent !== this.#item) void this.#cast();
		else this.#control({ do: 'play' });
	}

	pause() {
		if (!this.#item) return;
		if (!this.#item.live) return this.#control({ do: 'pause' });
		// a live stream is let go: playing again tunes in anew
		this.#control({ do: 'stop' });
		this.#forget();
	}

	stop() {
		if (this.#item) void this.#link.stop(this.#target);
		this.#release();
		this.#unfollow?.();
		this.#unfollow = undefined;
	}

	seek(seconds: number) {
		if (!this.#item) return;
		this.#control({ do: 'seek', seconds });
		// counted on from there until the receiver tells
		const last = this.#last;
		if (last) this.#setLast({ ...last.status, time: seconds });
		this.#setTime(seconds);
	}

	setVolume(percent: number, commit: boolean) {
		if (commit) this.#control({ do: 'volume', percent });
	}

	position() {
		return this.#time;
	}

	destroy() {
		this.stop();
	}

	/** Follows the receiver: its position, pauses made with its remote, and the end of the item. */
	async sync() {
		const item = this.#item;
		if (!item) return;
		const s = await this.#link.status(this.#target).catch(() => undefined);
		// something changed while asking
		if (!s || this.#item !== item) return;
		this.#events.volume(s.volume);
		if (!isCasting(s, item.media.connection, item.media.item)) {
			// the receiver plays something else now
			if (this.#heard) this.#events.paused();
			this.#forget();
			return;
		}
		this.#setLast(s.state === 'playing' ? s : null);
		if (s.state === 'playing') {
			this.#heard = true;
			this.#events.playing();
			if (s.duration) {
				this.#duration = s.duration;
				this.#events.duration(s.duration);
			}
			if (this.#resumeAt) {
				this.seek(this.#resumeAt);
				this.#resumeAt = 0;
			} else this.#setTime(s.time);
		} else if (s.state === 'paused' && this.#heard) {
			this.#events.paused();
		} else if (s.state === 'stopped' && this.#heard) {
			this.#forget();
			// stopped near its end: played through; earlier, someone stopped it
			const total = this.#duration;
			if (!item.live && (!total || this.#time >= total - END_SLACK)) this.#events.ended();
			else this.#events.paused();
		}
	}

	/** Counts the position on between the receiver's events; each second. */
	#tick() {
		const last = this.#last;
		if (last) this.#setTime(castPosition(last.status, last.at));
	}

	/** What the receiver said while playing: counted on from there each second; null: it does not play. */
	#setLast(status: CastStatus | null) {
		this.#last = status && { status, at: Date.now() };
		// a live stream has no position to count
		if (status && !this.#item?.live) this.#ticker ??= setInterval(() => this.#tick(), 1000);
		else {
			clearInterval(this.#ticker);
			this.#ticker = undefined;
		}
	}

	#setTime(time: number) {
		this.#time = time;
		this.#events.time(time);
	}

	async #cast() {
		const item = this.#item;
		if (!item) return;
		try {
			await this.#link.cast(this.#target, item.media);
			if (this.#item === item) this.#sent = item;
		} catch (e) {
			if (this.#item === item) this.#events.unreachable(e);
		}
	}

	#control(action: CastAction) {
		void this.#link.control(this.#target, action);
	}

	/** The receiver no longer has the item: playing again sends it anew. */
	#forget() {
		this.#sent = undefined;
		this.#heard = false;
	}

	#release() {
		this.#setLast(null);
		this.#item = undefined;
		this.#forget();
		this.#resumeAt = 0;
	}
}
