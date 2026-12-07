/**
 * Receivers (any DLNA/UPnP media renderer: a TV, radio, speaker…) as a connection: what plays on each, and
 * its controls. A receiver fetches the media itself, through a link of `#lib/services/media/links.server`.
 */
import { getRequestEvent } from '$app/server';
import { ServiceError } from '#lib/server/integrations/http.js';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { mediaLink } from '#lib/services/media/links.server.js';
import { proxyMedia } from '#lib/services/media/proxy.server.js';
import { getSettings } from '#lib/services/settings/settings.server.js';
import type { CastAction, CastMedia, CastStatus } from '#lib/services/cast/index.js';
import {
	describe,
	didl,
	discover,
	formatTime,
	parseTime,
	soap,
	tag,
	ReceiverRefused,
	type Renderer
} from './upnp.server';

export interface DlnaReceiver {
	/** its id within the connection */
	id: string;
	name: string;
	/** the address of its description, as found or entered */
	location: string;
	/** its unique id on the network: finds it again when it gets a new address */
	udn: string;
}

export interface DlnaConfig {
	receivers: DlnaReceiver[];
	/** the address the receivers open the dashboard with; empty: the one the tablet uses */
	base: string;
}

interface DlnaState {
	/** where a receiver was last found, by its id, if no longer at its `location` */
	locations: Record<string, string>;
}

/** A receiver of a connection, as the maps below know it. */
const keyOf = (id: string, receiver: string) => `${id}/${receiver}`;

/** Descriptions by receiver, so a command takes one request; calls at the same time share a lookup. */
const renderers = new Map<string, Promise<Renderer>>();

/** Until when a receiver that was not found is not looked for again: polls fail fast. */
const missing = new Map<string, number>();
const MISSING_MS = 30_000;

/** What was cast last, by receiver: tells our media apart from what else plays on it. */
const casts = new Map<string, { uri: string; media: CastMedia }>();

function rendererOf(id: string, receiver: DlnaReceiver): Promise<Renderer> {
	const key = keyOf(id, receiver.id);
	let renderer = renderers.get(key);
	if (!renderer) {
		const lookup = lookUp(id, receiver);
		renderers.set(key, lookup);
		lookup.catch(() => renderers.get(key) === lookup && renderers.delete(key));
		renderer = lookup;
	}
	return renderer;
}

async function lookUp(id: string, receiver: DlnaReceiver): Promise<Renderer> {
	const key = keyOf(id, receiver.id);
	const location = (await readState<DlnaState>(id)).locations?.[receiver.id] || receiver.location;
	try {
		return await describe(location);
	} catch (e) {
		// receivers get a new address or port from time to time: look for it by its id
		if (!receiver.udn || e instanceof ReceiverRefused) throw e;
		const notFound = new ServiceError(`${receiver.name} is off or not on the network`);
		if ((missing.get(key) ?? 0) > Date.now()) throw notFound;
		const found = (await discover()).find((r) => r.udn === receiver.udn);
		if (!found) {
			missing.set(key, Date.now() + MISSING_MS);
			throw notFound;
		}
		missing.delete(key);
		await updateState<DlnaState>(id, (s) => {
			s.locations = { ...s.locations, [receiver.id]: found.location };
		});
		return found;
	}
}

/** A receiver of a connection's settings; a 404 if it is no longer there. */
function receiverIn(config: DlnaConfig, receiver: string): DlnaReceiver {
	const found = config.receivers?.find((r) => r.id === receiver);
	if (!found) throw new ServiceError('This receiver is no longer in the connection', 404);
	return found;
}

/**
 * Runs `run` on a receiver of a connection; once more after looking for it again if it is not reachable.
 * `config`: the connection's, if already read.
 */
async function withReceiver<T>(
	id: string,
	receiverId: string,
	run: (r: Renderer) => Promise<T>,
	config?: DlnaConfig
): Promise<T> {
	config ??= (await getSettings<DlnaConfig>(id, 'dlna')).config;
	const receiver = receiverIn(config, receiverId);
	try {
		return await run(await rendererOf(id, receiver));
	} catch (e) {
		const key = keyOf(id, receiverId);
		if (e instanceof ReceiverRefused || !renderers.has(key)) throw e;
		renderers.delete(key);
		return run(await rendererOf(id, receiver));
	}
}

/** The receivers of a connection, for the cast picker and the view. */
export async function receivers(id: string) {
	const { config } = await getSettings<DlnaConfig>(id, 'dlna');
	return (config.receivers ?? []).map(({ id, name }) => ({ id, name }));
}

const DEFAULT_MIME: Record<string, string> = {
	stream: 'audio/mpeg',
	cover: 'image/jpeg',
	thumb: 'image/jpeg',
	preview: 'image/jpeg',
	video: 'video/mp4'
};

/** The type of an item, from the first byte of it. */
async function mimeOf(media: CastMedia, url: URL) {
	const probe = new Request(url, { headers: { range: 'bytes=0-0' } });
	const res = await proxyMedia(media.connection, media.kind, media.item, url, probe);
	await res.body?.cancel();
	const type = res.headers.get('content-type')?.split(';')[0].trim();
	return type && type !== 'application/octet-stream' ? type : (DEFAULT_MIME[media.kind] ?? type);
}

/** Plays an item of another connection on a receiver of the connection `id`. */
export async function cast(id: string, receiver: string, media: CastMedia) {
	const { config } = await getSettings<DlnaConfig>(id, 'dlna');
	const base = config.base || getRequestEvent().url.origin;
	const link = (kind: string, item: string, search = '') =>
		new URL(mediaLink(media.connection, kind, item, search), base).href;
	const uri = link(media.kind, media.item);
	// also checks that the item is one this user may see here
	const mime = (await mimeOf(media, new URL(uri))) ?? 'application/octet-stream';
	const cover = media.cover && link(media.cover.kind, media.cover.item, media.cover.search);
	const metadata = didl({ ...media, url: uri, mime, cover });

	await withReceiver(
		id,
		receiver,
		async (r) => {
			const t = r.avTransport;
			// some receivers refuse a new item while one plays
			await soap(t, 'Stop').catch(() => {});
			await soap(t, 'SetAVTransportURI', {
				CurrentURI: uri,
				CurrentURIMetaData: metadata
			});
			await startPlaying(t);
		},
		config
	);
	casts.set(keyOf(id, receiver), { uri, media });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Plays what was just set, once the receiver has loaded it: receivers still loading refuse Play ("Transition
 * not available") or drop it, and stay on the first picture. Waits a few seconds at most.
 */
async function startPlaying(t: Renderer['avTransport']) {
	for (let i = 0; i < 10; i++) {
		const state = tag(await soap(t, 'GetTransportInfo').catch(() => ''), 'CurrentTransportState');
		if (state !== 'TRANSITIONING' && state !== 'NO_MEDIA_PRESENT') break;
		await sleep(500);
	}
	await play(t);
}

const play = (t: Renderer['avTransport']) => soap(t, 'Play', { Speed: 1 });

export async function control(id: string, receiver: string, action: CastAction): Promise<void> {
	await withReceiver(id, receiver, (r) => {
		const t = r.avTransport;
		switch (action.do) {
			case 'play':
				return play(t);
			case 'pause':
				return soap(t, 'Pause');
			case 'stop':
				casts.delete(keyOf(id, receiver));
				return soap(t, 'Stop');
			case 'seek':
				return soap(t, 'Seek', { Unit: 'REL_TIME', Target: formatTime(action.seconds) });
			case 'volume':
				if (!r.rendering) throw new ServiceError('This receiver has no volume control', 400);
				return soap(r.rendering, 'SetVolume', {
					Channel: 'Master',
					DesiredVolume: Math.round(action.percent)
				});
		}
	});
}

const STATES: Record<string, CastStatus['state']> = {
	PLAYING: 'playing',
	PAUSED_PLAYBACK: 'paused',
	PAUSED_RECORDING: 'paused',
	TRANSITIONING: 'loading',
	STOPPED: 'stopped',
	NO_MEDIA_PRESENT: 'stopped'
};

export function status(id: string, receiver: string): Promise<CastStatus> {
	return withReceiver(id, receiver, async (r) => {
		const [transport, position, volume] = await Promise.all([
			soap(r.avTransport, 'GetTransportInfo'),
			soap(r.avTransport, 'GetPositionInfo'),
			r.rendering ? soap(r.rendering, 'GetVolume', { Channel: 'Master' }).catch(() => '') : ''
		]);
		const uri = tag(position, 'TrackURI') ?? '';
		const cast = casts.get(keyOf(id, receiver));
		// the metadata is a DIDL-Lite document, escaped in the answer
		const meta = tag(position, 'TrackMetaData') ?? '';
		const level = Number(tag(volume, 'CurrentVolume'));
		return {
			state: STATES[tag(transport, 'CurrentTransportState') ?? ''] ?? 'stopped',
			title: tag(meta, 'title') || undefined,
			time: parseTime(tag(position, 'RelTime')),
			duration: parseTime(tag(position, 'TrackDuration')),
			volume: volume && Number.isFinite(level) ? level : undefined,
			// some receivers don't report the URI while stopped: then it is still ours
			media: cast && (!uri || uri === cast.uri) ? cast.media : undefined
		};
	});
}

/** receivers on the network, for the settings form. */
export async function findReceivers() {
	return (await discover()).map(({ name, model, location, udn }) => ({
		name,
		model,
		location,
		udn
	}));
}

/** The settings' "Check connection" button: every receiver has to answer. */
export async function checkReceivers(config: DlnaConfig) {
	const found = await Promise.all(
		config.receivers.map((receiver) =>
			describe(receiver.location).catch((e: unknown) => {
				const why = e instanceof Error ? e.message : String(e);
				throw new ServiceError(`${receiver.name}: ${why}`);
			})
		)
	);
	return `Found ${found.map((r) => r.name).join(', ')}`;
}

/** Forgets where the receivers were found, so the next command starts from the settings (they changed). */
export async function forgetReceivers(id: string) {
	for (const map of [renderers, missing])
		for (const key of map.keys()) if (key.startsWith(`${id}/`)) map.delete(key);
	await updateState<DlnaState>(id, (s) => {
		delete s.locations;
	});
}
