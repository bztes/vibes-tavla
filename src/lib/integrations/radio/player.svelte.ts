/**
 * The radio of this tablet: the station tuned in. The audio manager plays it, on this tablet or a
 * receiver, so it keeps playing while another view is open. A live stream has no position: pausing
 * stops it, and playing again tunes in anew.
 */
import { stationPlayed } from './radio.remote';
import { audio, type AudioItem, type AudioSource } from '#lib/audio/audio.svelte.js';
import { notifier } from '#lib/notifications.svelte.js';
import { listConnections } from '#lib/remote/connections.remote.js';
import { describe, logoUrl, streamUrl, type Station } from './types';

/** A stream that broke off is tuned in again, this often in a row before giving up. */
const MAX_RETRIES = 3;
const RETRY_MS = 2000;

class RadioPlayer implements AudioSource {
	connection = $state<string | null>(null);
	station = $state<Station | null>(null);
	playing = $derived(audio.has(this) && audio.playing);
	/** tuning in: playing, but no sound yet */
	loading = $derived(audio.has(this) && audio.loading);

	/** the connection it plays from, to name it in toasts */
	get owner() {
		const own = listConnections().current?.find((c) => c.id === this.connection);
		return own ?? { id: 'radio', name: 'Radio', icon: 'radio' };
	}

	#retries = 0;

	/** Whether `station` of `connection` is the one tuned in. */
	isOn(connection: string, station: string) {
		return this.connection === connection && this.station?.id === station;
	}

	play(connection: string, station: Station) {
		if (this.isOn(connection, station.id) && this.playing) return;
		this.connection = connection;
		this.station = station;
		this.#retries = 0;
		audio.play(this, this.#item(connection, station));
		void stationPlayed({ connection, station: station.id }).catch(() => {});
	}

	toggle() {
		if (!this.station || !this.connection) return;
		if (audio.has(this)) audio.toggle();
		else audio.play(this, this.#item(this.connection, this.station));
	}

	stop() {
		audio.stop(this);
		this.station = null;
		this.connection = null;
	}

	#item(connection: string, station: Station): AudioItem {
		const artist = describe(station) || undefined;
		return {
			url: streamUrl(connection, station.id),
			media: {
				connection,
				kind: 'stream',
				item: station.id,
				title: station.name,
				artist,
				cover: station.logo ? { kind: 'logo', item: station.id } : undefined
			},
			live: true,
			artwork: logoUrl(connection, station)
		};
	}

	// ---- told by the audio manager ----

	started() {
		this.#retries = 0;
	}

	/** The stream failed or broke off: tune in again a few times, then give up. */
	failed() {
		if (this.#retries++ < MAX_RETRIES) return audio.retry(RETRY_MS);
		this.#retries = 0;
		audio.pause();
		notifier(this.owner).error(
			`${this.station?.name ?? 'The station'} cannot be played`,
			'The station did not answer or sent nothing to play. Try again later or pick another one.',
			{ key: 'playback', duration: 0, action: { label: 'Retry', run: () => this.toggle() } }
		);
	}
}

export const player = new RadioPlayer();
