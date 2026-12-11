/**
 * A target that fetches the media itself and is told what to do (a `Remote`, such as a TV) as an
 * output. It tells only what changes: the position counts on here between its events, and a stop
 * near the end of an item means it played through. The tablet's audio on a target whose provider
 * makes no audio output of its own.
 */
import {
	remote,
	type OutputTarget,
	type RemoteAction,
	type RemoteStatus
} from '#lib/services/output/index.js';
import type { AudioItem, Output, OutputEvents } from './types';

/** How close to its end an item stopping on the target counts as played through, s. */
const END_SLACK = 10;

/** The remote calls the output makes; replaced in tests. */
export type RemoteLink = Pick<typeof remote, 'send' | 'control' | 'status' | 'follow' | 'stop'>;

export class RemoteOutput implements Output {
	readonly #target: OutputTarget;
	#events: OutputEvents;
	#link: RemoteLink;
	#item: AudioItem | undefined;
	/** the item the target got last */
	#sent: AudioItem | undefined;
	/** the target played the item: when it stops now, it is over or someone stopped it */
	#heard = false;
	/** where to go once the target plays, s */
	#resumeAt = 0;
	#time = 0;
	#duration = 0;
	/** what the target last said while playing, and when: the position counts on from there */
	#last: { status: RemoteStatus; at: number } | null = null;
	#unfollow: (() => void) | undefined;
	#ticker: ReturnType<typeof setInterval> | undefined;

	constructor(target: OutputTarget, events: OutputEvents, link: RemoteLink = remote) {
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
		if (play) void this.#send();
	}

	play() {
		if (!this.#item) return;
		// a target that has not got the item yet (moved to while paused), or let go of it
		if (this.#sent !== this.#item) void this.#send();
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
		// counted on from there until the target tells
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

	/** Follows the target: its position, pauses made with its remote, and the end of the item. */
	async sync() {
		const item = this.#item;
		if (!item) return;
		const s = await this.#link.status(this.#target).catch(() => undefined);
		// something changed while asking
		if (!s || this.#item !== item) return;
		this.#events.volume(s.volume);
		if (!remote.has(s, item.media.connection, item.media.item)) {
			// the target plays something else now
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

	/** Counts the position on between the target's events; each second. */
	#tick() {
		const last = this.#last;
		if (last) this.#setTime(remote.position(last.status, last.at));
	}

	/** What the target said while playing: counted on from there each second; null: it does not play. */
	#setLast(status: RemoteStatus | null) {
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

	async #send() {
		const item = this.#item;
		if (!item) return;
		try {
			await this.#link.send(this.#target, item.media);
			if (this.#item === item) this.#sent = item;
		} catch (e) {
			if (this.#item === item) this.#events.unreachable(e);
		}
	}

	#control(action: RemoteAction) {
		void this.#link.control(this.#target, action);
	}

	/** The target no longer has the item: playing again sends it anew. */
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
