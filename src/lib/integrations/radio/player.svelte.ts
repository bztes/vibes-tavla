/**
 * The radio of this tablet. One `<audio>` (its Resident, in the dashboard layout) plays it, so the
 * station keeps playing while another view is open. A live stream has no position: pausing stops
 * it, and playing again tunes in anew.
 */
import { stationPlayed } from './radio.remote';
import { notifier } from '#lib/notifications.svelte.js';
import {
	castStatus,
	castTo,
	controlCast,
	isCasting,
	sameTarget,
	type CastAction,
	type CastMedia,
	type CastTarget
} from '#lib/services/cast/index.js';
import { describe, logoUrl, streamUrl, type Station } from './types';

/** where the tablet's volume is kept between visits */
const VOLUME_KEY = 'radio-volume';

function savedVolume() {
	const v = Number(globalThis.localStorage?.getItem(VOLUME_KEY) ?? 100);
	return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 100;
}

class RadioPlayer {
	connection = $state<string | null>(null);
	station = $state<Station | null>(null);
	playing = $state(false);
	/** tuning in: playing, but no sound yet */
	loading = $state(false);
	/** the receiver it plays on; null: this tablet */
	receiver = $state<CastTarget | null>(null);
	/** the tablet's volume, 0–100 */
	tabletVolume = $state(savedVolume());
	/** the receiver's volume, 0–100, as it last told; undefined: it has none or did not tell yet */
	receiverVolume = $state<number | undefined>(undefined);
	/** the volume of where it plays; undefined: a receiver without volume control */
	volume = $derived(this.receiver ? this.receiverVolume : this.tabletVolume);

	/** what the tablet's audio element plays: nothing while paused or a receiver plays */
	src = $derived(
		this.connection && this.station && this.playing && !this.receiver
			? streamUrl(this.connection, this.station.id)
			: undefined
	);
	logo = $derived(
		this.connection && this.station ? logoUrl(this.connection, this.station) : undefined
	);

	/** Whether `station` of `connection` is the one tuned in. */
	isOn(connection: string, station: string) {
		return this.connection === connection && this.station?.id === station;
	}

	play(connection: string, station: Station) {
		if (this.isOn(connection, station.id) && this.playing) return;
		this.connection = connection;
		this.station = station;
		this.playing = true;
		this.loading = !this.receiver;
		this.#heard = false;
		if (this.receiver) void this.#cast();
		void stationPlayed({ connection, station: station.id }).catch(() => {});
	}

	toggle() {
		if (!this.station) return;
		this.playing = !this.playing;
		this.loading = this.playing && !this.receiver;
		if (!this.receiver) return;
		if (this.playing) void this.#cast();
		else this.#control({ do: 'stop' });
	}

	stop() {
		this.#control({ do: 'stop' });
		this.playing = false;
		this.loading = false;
		this.station = null;
		this.connection = null;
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

	// ---- on a receiver ----

	/** the receiver played the station: when it stops now, someone stopped it */
	#heard = false;

	/** Moves the station to a receiver, or back to this tablet (null). */
	playOn(receiver: CastTarget | null) {
		if (sameTarget(this.receiver, receiver)) return;
		this.#control({ do: 'stop' });
		this.receiver = receiver;
		this.receiverVolume = undefined;
		this.#heard = false;
		this.loading = this.playing && !receiver;
		if (receiver && this.playing) void this.#cast();
	}

	#media(): CastMedia | undefined {
		const station = this.station;
		if (!station || !this.connection) return;
		return {
			connection: this.connection,
			kind: 'stream',
			item: station.id,
			title: station.name,
			artist: describe(station) || undefined,
			cover: station.logo ? { kind: 'logo', item: station.id } : undefined
		};
	}

	async #cast() {
		const receiver = this.receiver;
		const media = this.#media();
		if (!receiver || !media) return;
		try {
			await castTo(receiver, media);
		} catch (e) {
			if (this.receiver !== receiver) return;
			this.playing = false;
			notifier(receiver.connection).error(`Could not play on ${receiver.name}`, e, { key: 'cast' });
		}
	}

	#control(action: CastAction) {
		if (this.receiver) void controlCast(this.receiver, action);
	}

	/** Follows the receiver: stops made with its remote, or something else played on it. */
	async sync() {
		const receiver = this.receiver;
		const station = this.station;
		if (!receiver || !station) return;
		const s = await castStatus(receiver).catch(() => undefined);
		// something changed while asking
		if (!s || this.receiver !== receiver || this.station !== station) return;
		this.receiverVolume = s.volume;
		if (!isCasting(s, this.connection, station.id)) {
			if (this.#heard) this.playing = false;
			return;
		}
		if (s.state === 'playing') {
			this.#heard = true;
			this.playing = true;
		} else if ((s.state === 'paused' || s.state === 'stopped') && this.#heard) {
			this.#heard = false;
			this.playing = false;
		}
	}
}

export const player = new RadioPlayer();
