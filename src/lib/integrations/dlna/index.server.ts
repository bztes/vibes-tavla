/**
 * A receiver (any DLNA/UPnP media renderer: a TV, radio, speaker…) as a connection: what plays on it, and its controls. It
 * fetches the media itself, through a link of `#lib/services/media/links.server`.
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

export interface DlnaConfig {
	/** the address of its description, as found or entered */
	location: string;
	/** its unique id: finds it again when it gets a new address */
	udn: string;
	/** the address the receiver opens the dashboard with; empty: the one the tablet uses */
	base: string;
}

interface DlnaState {
	/** where it was last found, if no longer at `config.location` */
	location: string;
}

/** Descriptions by connection, so a command takes one request; calls at the same time share a lookup. */
const renderers = new Map<string, Promise<Renderer>>();

/** Until when a receiver that was not found is not looked for again, by connection: polls fail fast. */
const missing = new Map<string, number>();
const MISSING_MS = 30_000;

/** What was cast last, by connection: tells our media apart from what else plays on the receiver. */
const casts = new Map<string, { uri: string; media: CastMedia }>();

function rendererOf(id: string, config: DlnaConfig): Promise<Renderer> {
	let renderer = renderers.get(id);
	if (!renderer) {
		const lookup = lookUp(id, config);
		renderers.set(id, lookup);
		lookup.catch(() => renderers.get(id) === lookup && renderers.delete(id));
		renderer = lookup;
	}
	return renderer;
}

async function lookUp(id: string, config: DlnaConfig): Promise<Renderer> {
	const location = (await readState<DlnaState>(id)).location || config.location;
	try {
		return await describe(location);
	} catch (e) {
		// receivers get a new address or port from time to time: look for it by its id
		if (!config.udn || e instanceof ReceiverRefused) throw e;
		const notFound = new ServiceError('The receiver is off or not on the network');
		if ((missing.get(id) ?? 0) > Date.now()) throw notFound;
		const found = (await discover()).find((r) => r.udn === config.udn);
		if (!found) {
			missing.set(id, Date.now() + MISSING_MS);
			throw notFound;
		}
		missing.delete(id);
		await updateState<DlnaState>(id, (s) => {
			s.location = found.location;
		});
		return found;
	}
}

/**
 * Runs `run` on the receiver of a connection; once more after looking for it again if it is not reachable.
 * `config`: the connection's, if already read.
 */
async function withReceiver<T>(
	id: string,
	run: (r: Renderer) => Promise<T>,
	config?: DlnaConfig
): Promise<T> {
	config ??= (await getSettings<DlnaConfig>(id, 'dlna')).config;
	try {
		return await run(await rendererOf(id, config));
	} catch (e) {
		if (e instanceof ReceiverRefused || !renderers.has(id)) throw e;
		renderers.delete(id);
		return run(await rendererOf(id, config));
	}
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

/** Plays an item of another connection on the receiver `id`. */
export async function cast(id: string, media: CastMedia) {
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
	casts.set(id, { uri, media });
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

export async function control(id: string, action: CastAction): Promise<void> {
	await withReceiver(id, (r) => {
		const t = r.avTransport;
		switch (action.do) {
			case 'play':
				return play(t);
			case 'pause':
				return soap(t, 'Pause');
			case 'stop':
				casts.delete(id);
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

export function status(id: string): Promise<CastStatus> {
	return withReceiver(id, async (r) => {
		const [transport, position, volume] = await Promise.all([
			soap(r.avTransport, 'GetTransportInfo'),
			soap(r.avTransport, 'GetPositionInfo'),
			r.rendering ? soap(r.rendering, 'GetVolume', { Channel: 'Master' }).catch(() => '') : ''
		]);
		const uri = tag(position, 'TrackURI') ?? '';
		const cast = casts.get(id);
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

/** The settings' "Check connection" button. */
export async function checkReceiver(config: DlnaConfig) {
	const r = await describe(config.location);
	return `Found ${r.name}${r.model && r.model !== r.name ? ` (${r.model})` : ''}`;
}

/** Forgets where the receiver was found, so the next command starts from the settings (they changed). */
export async function forgetReceiver(id: string) {
	renderers.delete(id);
	missing.delete(id);
	await updateState<DlnaState>(id, (s) => {
		delete s.location;
	});
}
