/**
 * The music player of this tablet. One `<audio>` (its Resident, in the dashboard layout) plays it,
 * so music keeps going while another view is open.
 */
import { scrobble } from './subsonic.remote';
import { screen } from '#lib/screen.svelte.js';
import { notifier } from '#lib/notifications.svelte.js';
import {
	castPosition,
	castStatus,
	castTo,
	controlCast,
	isCasting,
	sameTarget,
	type CastAction,
	type CastMedia,
	type CastStatus,
	type CastTarget
} from '#lib/services/cast/index.js';
import { coverUrl, streamUrl, type Song } from './types';

/** where the tablet's volume is kept between visits */
const VOLUME_KEY = 'music-volume';

function savedVolume() {
	const v = Number(globalThis.localStorage?.getItem(VOLUME_KEY) ?? 100);
	return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 100;
}

/** How close to its end a song stopping on the receiver counts as played through, s. */
const END_SLACK = 10;

class Player {
	connection = $state<string | null>(null);
	queue = $state<Song[]>([]);
	index = $state(-1);
	playing = $state(false);
	/** s */
	time = $state(0);
	duration = $state(0);
	audio: HTMLAudioElement | null = null;
	/** the receiver it plays on; null: this tablet */
	receiver = $state<CastTarget | null>(null);
	/** the tablet's volume, 0–100 */
	tabletVolume = $state(savedVolume());
	/** the receiver's volume, 0–100, as it last told; undefined: it has none or did not tell yet */
	receiverVolume = $state<number | undefined>(undefined);
	/** the volume of where it plays; undefined: a receiver without volume control */
	volume = $derived(this.receiver ? this.receiverVolume : this.tabletVolume);
	/** where the song goes on after moving between tablet and receiver, s; 0: from the start */
	resumeAt = 0;

	current = $derived(this.queue[this.index] as Song | undefined);
	/** what the tablet's audio element plays: nothing while a receiver plays */
	src = $derived(
		this.connection && this.current && !this.receiver
			? streamUrl(this.connection, this.current.id)
			: undefined
	);
	cover = $derived(
		this.connection ? coverUrl(this.connection, this.current?.coverArt, 600) : undefined
	);

	/** songs heard to the half were submitted to the server's history */
	#submitted = new Set<string>();

	play(connection: string, songs: Song[], start = 0) {
		if (!songs.length) return;
		this.connection = connection;
		this.queue = songs;
		this.go(start);
	}

	go(index: number) {
		if (index < 0 || index >= this.queue.length) {
			this.playing = false;
			return;
		}
		this.index = index;
		this.time = 0;
		this.resumeAt = 0;
		this.playing = true;
		this.#heard = false;
		const song = this.queue[index];
		if (this.receiver) void this.#cast();
		if (this.connection)
			void scrobble({ connection: this.connection, song: song.id, submission: false }).catch(
				() => {}
			);
	}

	/** Takes a song out of the queue; the one playing stays. */
	remove(index: number) {
		if (index === this.index || index < 0 || index >= this.queue.length) return;
		this.queue.splice(index, 1);
		if (index < this.index) this.index--;
	}

	toggle() {
		if (!this.current) return;
		this.playing = !this.playing;
		// a receiver that has not got the song yet (moved to while paused)
		if (this.receiver && this.playing && this.#sent !== this.current) void this.#cast();
		else this.#control({ do: this.playing ? 'play' : 'pause' });
	}

	next() {
		this.go(this.index + 1);
	}

	previous() {
		// like every player: back to the start first
		if ((this.audio?.currentTime ?? this.time) > 3 || this.index === 0) this.seek(0);
		else this.go(this.index - 1);
	}

	seek(seconds: number) {
		if (this.receiver) {
			this.#control({ do: 'seek', seconds });
			// counted on from there until the receiver tells
			const last = this.#lastStatus;
			if (last) this.#lastStatus = { status: { ...last.status, time: seconds }, at: Date.now() };
		} else if (this.audio) this.audio.currentTime = seconds;
		this.time = seconds;
	}

	/** Sets the volume of where it plays; `commit`: let go, so a receiver is told now. */
	setVolume(percent: number, commit = true) {
		const v = Math.round(Math.min(100, Math.max(0, percent)));
		if (this.receiver) {
			this.receiverVolume = v;
			if (commit) this.#control({ do: 'volume', percent: v });
			return;
		}
		this.tabletVolume = v;
		if (commit) globalThis.localStorage?.setItem(VOLUME_KEY, String(v));
	}

	stop() {
		this.#control({ do: 'stop' });
		this.playing = false;
		this.queue = [];
		this.index = -1;
		this.connection = null;
	}

	// ---- on a receiver ----

	/** the receiver played the current song: when it stops now, the song is over */
	#heard = false;
	/** the song the receiver got last */
	#sent: Song | undefined;

	/** Moves the music to a receiver, or back to this tablet (null), where it was. */
	playOn(receiver: CastTarget | null) {
		const from = this.receiver;
		if (sameTarget(from, receiver)) return;
		this.#control({ do: 'stop' });
		this.receiver = receiver;
		this.receiverVolume = undefined;
		this.#heard = false;
		this.#sent = undefined;
		if (!this.current) return;
		// the time the audio element or the receiver last reported
		this.resumeAt = from ? this.time : (this.audio?.currentTime ?? this.time);
		if (receiver && this.playing) void this.#cast();
		else if (receiver) this.playing = false;
	}

	/** The current song for the receiver. */
	#media(): CastMedia | undefined {
		const song = this.current;
		if (!song || !this.connection) return;
		return {
			connection: this.connection,
			kind: 'stream',
			item: song.id,
			title: song.title,
			artist: song.artist,
			album: song.album,
			duration: song.duration,
			cover: song.coverArt ? { kind: 'cover', item: song.coverArt, search: '?size=600' } : undefined
		};
	}

	async #cast() {
		const receiver = this.receiver;
		const media = this.#media();
		if (!receiver || !media) return;
		const song = this.current;
		try {
			await castTo(receiver, media);
			this.#sent = song;
		} catch (e) {
			if (this.receiver !== receiver) return;
			this.playing = false;
			notifier(receiver.connection).error(`Could not play on ${receiver.name}`, e, { key: 'cast' });
		}
	}

	/** Sends a command to the receiver the music plays on, if any. */
	#control(action: CastAction) {
		if (this.receiver) void controlCast(this.receiver, action);
	}

	/** Follows the receiver: its position, pauses made with its remote, and the end of the song. */
	async sync() {
		const receiver = this.receiver;
		const song = this.current;
		if (!receiver || !song) return;
		const s = await castStatus(receiver).catch(() => undefined);
		// something changed while asking
		if (!s || this.receiver !== receiver || this.current !== song) return;
		this.receiverVolume = s.volume;
		if (!isCasting(s, this.connection, song.id)) {
			// the receiver plays something else now
			if (this.#heard) this.playing = false;
			return;
		}
		this.#lastStatus = s.state === 'playing' ? { status: s, at: Date.now() } : null;
		if (s.state === 'playing') {
			this.#heard = true;
			this.playing = true;
			if (this.resumeAt) {
				this.seek(this.resumeAt);
				this.resumeAt = 0;
			} else this.progress(s.time);
			if (s.duration) this.duration = s.duration;
		} else if (s.state === 'paused') {
			this.playing = false;
		} else if (s.state === 'stopped' && this.#heard) {
			this.#heard = false;
			const total = this.duration || song.duration || 0;
			// stopped near its end: on to the next; earlier, someone stopped it
			if (!total || this.time >= total - END_SLACK) this.next();
			else this.playing = false;
		}
	}

	/** what the receiver last said while playing, and when: the position counts on from there */
	#lastStatus: { status: CastStatus; at: number } | null = null;

	/** Counts the position on between the receiver's events; each second while it plays. */
	tick() {
		const last = this.#lastStatus;
		if (this.receiver && last && this.playing) this.progress(castPosition(last.status, last.at));
	}

	/** from the audio element; the shown time stands still while the screen is off */
	progress(time: number) {
		if (!screen.off) this.time = time;
		const song = this.current;
		const total = this.duration || song?.duration || 0;
		const key = `${this.index}:${song?.id}`;
		if (song && this.connection && total && time > total / 2 && !this.#submitted.has(key)) {
			this.#submitted.add(key);
			void scrobble({ connection: this.connection, song: song.id, submission: true }).catch(
				() => {}
			);
		}
	}
}

export const player = new Player();

export const clock = (seconds: number | undefined) => {
	const s = Math.max(0, Math.floor(seconds ?? 0));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
