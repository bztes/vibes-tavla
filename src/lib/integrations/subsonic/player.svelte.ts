/**
 * The music player of this tablet. One `<audio>` (its Services, in the dashboard layout) plays it,
 * so music keeps going while another view is open.
 */
import { scrobble } from './subsonic.remote';
import { screen } from '#lib/screen.svelte.js';
import { coverUrl, streamUrl, type Song } from './types';

class Player {
	connection = $state<string | null>(null);
	queue = $state<Song[]>([]);
	index = $state(-1);
	playing = $state(false);
	/** s */
	time = $state(0);
	duration = $state(0);
	audio: HTMLAudioElement | null = null;

	current = $derived(this.queue[this.index] as Song | undefined);
	src = $derived(
		this.connection && this.current ? streamUrl(this.connection, this.current.id) : undefined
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
		this.playing = true;
		const song = this.queue[index];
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
		if (this.current) this.playing = !this.playing;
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
		if (this.audio) this.audio.currentTime = seconds;
		this.time = seconds;
	}

	stop() {
		this.playing = false;
		this.queue = [];
		this.index = -1;
		this.connection = null;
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
