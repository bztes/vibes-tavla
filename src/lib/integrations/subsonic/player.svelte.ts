/**
 * The music player of this tablet: its queue. The audio manager plays the songs, on this tablet or a
 * receiver, so music keeps going while another view is open.
 */
import { scrobble } from './subsonic.remote';
import { audio, type AudioItem, type AudioSource } from '#lib/audio/audio.svelte.js';
import { notifier } from '#lib/notifications.svelte.js';
import { listConnections } from '#lib/remote/connections.remote.js';
import { coverUrl, streamUrl, type Song } from './types';

/** After this many songs in a row failed, the server is likely gone: stop instead of skipping on. */
const MAX_FAILURES = 3;

class Player implements AudioSource {
	connection = $state<string | null>(null);
	queue = $state<Song[]>([]);
	index = $state(-1);

	current = $derived(this.queue[this.index] as Song | undefined);

	/** where the song was when another player took the sound, s */
	#heldAt = $state(0);
	playing = $derived(audio.has(this) && audio.playing);
	/** s */
	time = $derived(audio.has(this) ? audio.time : this.#heldAt);
	/** s; 0 if unknown */
	duration = $derived((audio.has(this) && audio.duration) || this.current?.duration || 0);

	/** the server it plays from, to name it in toasts */
	get owner() {
		const own = listConnections().current?.find((c) => c.id === this.connection);
		return own ?? { id: 'music', name: 'Music', icon: 'music' };
	}

	/** songs heard to the half were submitted to the server's history */
	#submitted = new Set<string>();
	#failures = 0;

	play(connection: string, songs: Song[], start = 0) {
		if (!songs.length) return;
		this.connection = connection;
		this.queue = songs;
		this.go(start);
	}

	go(index: number) {
		if (index < 0 || index >= this.queue.length) {
			if (audio.has(this)) audio.pause();
			return;
		}
		this.index = index;
		this.#heldAt = 0;
		const song = this.queue[index];
		audio.play(this, this.#item(song));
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
		if (audio.has(this)) audio.toggle();
		else audio.play(this, this.#item(this.current), this.#heldAt);
	}

	next() {
		this.go(this.index + 1);
	}

	previous() {
		// like every player: back to the start first
		if (this.time > 3 || this.index === 0) this.seek(0);
		else this.go(this.index - 1);
	}

	seek(seconds: number) {
		if (audio.has(this)) audio.seek(seconds);
		else this.#heldAt = seconds;
	}

	stop() {
		audio.stop(this);
		this.queue = [];
		this.index = -1;
		this.connection = null;
	}

	#item(song: Song): AudioItem {
		const connection = this.connection ?? '';
		return {
			url: streamUrl(connection, song.id),
			media: {
				connection,
				kind: 'stream',
				item: song.id,
				title: song.title,
				artist: song.artist,
				album: song.album,
				duration: song.duration,
				cover: song.coverArt
					? { kind: 'cover', item: song.coverArt, search: '?size=600' }
					: undefined
			},
			artwork: coverUrl(connection, song.coverArt, 600)
		};
	}

	// ---- told by the audio manager ----

	ended() {
		this.next();
	}

	started() {
		this.#failures = 0;
	}

	released(time: number) {
		this.#heldAt = time;
	}

	failed() {
		const notify = notifier(this.owner);
		if (++this.#failures < MAX_FAILURES) {
			notify.error('Could not play this song', this.current?.title, { key: 'playback' });
			this.next();
			return;
		}
		this.#failures = 0;
		audio.pause();
		notify.error(
			'Music stopped',
			`${MAX_FAILURES} songs in a row could not be played. Is the music server reachable?`,
			{ key: 'playback', duration: 0, action: { label: 'Retry', run: () => audio.reload() } }
		);
	}

	/** Submits a song heard to the half to the server's history. */
	progress(time: number) {
		const total = this.duration;
		if (!total || time <= total / 2) return;
		const song = this.current;
		const key = `${this.index}:${song?.id}`;
		if (song && this.connection && !this.#submitted.has(key)) {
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
