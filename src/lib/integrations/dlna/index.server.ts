/**
 * Receivers (any DLNA/UPnP media renderer: a TV, radio, speaker…) as a connection: what plays on each, and
 * its controls. A receiver fetches the media itself, through a link of `#lib/services/media/links.server`.
 */
import { getRequestEvent } from '$app/server';
import { openCallback } from '#lib/server/callbacks.js';
import { publish, watchOnDemand } from '#lib/server/events.js';
import { ServiceError } from '#lib/server/integrations/http.js';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { mediaLink } from '#lib/services/media/links.server.js';
import { proxyMedia } from '#lib/services/media/proxy.server.js';
import { getSettings } from '#lib/services/settings/settings.server.js';
import type { OutputMedia, RemoteAction, RemoteStatus } from '#lib/services/output/index.js';
import {
	describe,
	didl,
	dlnaHeaders,
	discover,
	formatTime,
	parseTime,
	renewEvents,
	soap,
	subscribeEvents,
	tag,
	unsubscribeEvents,
	ReceiverRefused,
	type Renderer,
	type Subscription,
	type UpnpService,
	volumeLevel,
	volumePercent
} from './upnp.server';
import { RECEIVER_TOPIC, receiverTopic } from './types';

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

/** What was sent last, by receiver: tells our media apart from what else plays on it. */
const sent = new Map<string, { uri: string; media: OutputMedia }>();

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

/** The receivers of a connection, for the output picker and the view. */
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
async function mimeOf(media: OutputMedia, url: URL) {
	const probe = new Request(url, { headers: { range: 'bytes=0-0' } });
	const res = await proxyMedia(media.connection, media.kind, media.item, url, probe);
	await res.body?.cancel();
	const type = res.headers.get('content-type')?.split(';')[0].trim();
	return type && type !== 'application/octet-stream' ? type : (DEFAULT_MIME[media.kind] ?? type);
}

/** Plays an item of another connection on a receiver of the connection `id`. */
export async function send(id: string, receiver: string, media: OutputMedia) {
	const { config } = await getSettings<DlnaConfig>(id, 'dlna');
	const base = config.base || getRequestEvent().url.origin;
	const link = (kind: string, item: string, search = '') =>
		new URL(mediaLink(media.connection, kind, item, search, dlnaHeaders), base).href;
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
	sent.set(keyOf(id, receiver), { uri, media });
	changed(id, receiver);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Asks `ready` every `ms` until it holds, `tries` times at most. */
async function until(ready: () => Promise<boolean>, tries: number, ms: number) {
	for (let i = 0; i < tries; i++) {
		if (await ready()) return;
		await sleep(ms);
	}
}

/**
 * Plays what was just set, once the receiver has loaded it: receivers still loading refuse Play ("Transition
 * not available") or drop it, and stay on the first picture. Waits a few seconds at most.
 */
async function startPlaying(t: Renderer['avTransport']) {
	await until(
		async () => {
			const info = await soap(t, 'GetTransportInfo').catch(() => '');
			const state = tag(info, 'CurrentTransportState');
			return state !== 'TRANSITIONING' && state !== 'NO_MEDIA_PRESENT';
		},
		10,
		500
	);
	await play(t);
}

const play = (t: Renderer['avTransport']) => soap(t, 'Play', { Speed: 1 });

export function control(id: string, receiver: string, action: RemoteAction): Promise<void> {
	const done = withReceiver(id, receiver, async (r) => {
		const t = r.avTransport;
		switch (action.do) {
			case 'play':
				return play(t);
			case 'pause':
				return soap(t, 'Pause');
			case 'stop':
				sent.delete(keyOf(id, receiver));
				return soap(t, 'Stop');
			case 'seek':
				return seek(t, action.seconds);
			case 'volume':
				if (!r.rendering) throw new ServiceError('This receiver has no volume control', 400);
				return soap(r.rendering, 'SetVolume', {
					Channel: 'Master',
					DesiredVolume: volumeLevel(action.percent, await r.volume)
				});
		}
	}).then(() => changed(id, receiver));
	if (action.do === 'seek') settling(keyOf(id, receiver), done);
	return done;
}

/** Seeks a receiver has not settled yet: a status asked meanwhile waits for them. */
const seeking = new Map<string, Promise<void>>();

/** Holds the statuses of `key` back until `seek` is done, and the tablets were told. */
function settling(key: string, seek: Promise<void>) {
	const settled = seek.catch(() => {});
	seeking.set(key, settled);
	// before the statuses waiting: they find it gone
	void settled.then(() => seeking.get(key) === settled && seeking.delete(key));
}

/**
 * Seeks, and waits until the receiver tells a position near `seconds`: right after a seek many
 * still tell the old one, or 0. Waits a few seconds at most.
 */
async function seek(t: Renderer['avTransport'], seconds: number) {
	await soap(t, 'Seek', { Unit: 'REL_TIME', Target: formatTime(seconds) });
	const at = Date.now();
	await until(
		async () => {
			const position = await soap(t, 'GetPositionInfo').catch(() => '');
			return near(parseTime(tag(position, 'RelTime')), seconds + (Date.now() - at) / 1000);
		},
		12,
		250
	);
}

/** Whether a position told is near the one counted on, in s: a few seconds off are no news. */
const near = (told: number, expected: number) => Math.abs(told - expected) <= 3;

const STATES: Record<string, RemoteStatus['state']> = {
	PLAYING: 'playing',
	PAUSED_PLAYBACK: 'paused',
	PAUSED_RECORDING: 'paused',
	TRANSITIONING: 'loading',
	STOPPED: 'stopped',
	NO_MEDIA_PRESENT: 'stopped'
};

/** How long an answer of a receiver is shared: the tablets that ask after one event ask it once. */
const STATUS_MS = 1000;
const statuses = new Map<string, { at: number; status: Promise<RemoteStatus> }>();

/** What a receiver plays changed (a command, an event): asked anew, and the tablets are told. */
function changed(id: string, receiver: string) {
	statuses.delete(keyOf(id, receiver));
	publish(receiverTopic(id, receiver));
}

export function status(id: string, receiver: string): Promise<RemoteStatus> {
	const key = keyOf(id, receiver);
	const settled = seeking.get(key);
	if (settled) return settled.then(() => status(id, receiver));
	const known = statuses.get(key);
	if (known && Date.now() - known.at < STATUS_MS) return known.status;
	const asked = { at: Date.now(), status: askStatus(id, receiver) };
	statuses.set(key, asked);
	asked.status.catch(() => statuses.get(key) === asked && statuses.delete(key));
	return asked.status;
}

function askStatus(id: string, receiver: string): Promise<RemoteStatus> {
	return withReceiver(id, receiver, async (r) => {
		const [transport, position, volume, range] = await Promise.all([
			soap(r.avTransport, 'GetTransportInfo'),
			soap(r.avTransport, 'GetPositionInfo'),
			r.rendering ? soap(r.rendering, 'GetVolume', { Channel: 'Master' }).catch(() => '') : '',
			r.volume
		]);
		const uri = tag(position, 'TrackURI') ?? '';
		const last = sent.get(keyOf(id, receiver));
		// the metadata is a DIDL-Lite document, escaped in the answer
		const meta = tag(position, 'TrackMetaData') ?? '';
		const level = Number(tag(volume, 'CurrentVolume'));
		return {
			state: STATES[tag(transport, 'CurrentTransportState') ?? ''] ?? 'stopped',
			title: tag(meta, 'title') || undefined,
			time: parseTime(tag(position, 'RelTime')),
			duration: parseTime(tag(position, 'TrackDuration')),
			volume: volume && Number.isFinite(level) ? volumePercent(level, range) : undefined,
			// some receivers don't report the URI while stopped: then it is still ours
			media: last && (!uri || uri === last.uri) ? last.media : undefined
		};
	});
}

// ---- following a receiver ----

/** How often a receiver that sends no events is asked what it plays. */
const POLL_MS = 2000;
/** How long a receiver is asked before trying its events again. */
const POLL_FOR_MS = 60_000;
/** A receiver sends its state right after a subscription: without it, its events don't reach us. */
const FIRST_EVENT_MS = 5000;

/** Resolves after `ms`, or at once when `signal` aborts. */
function wait(ms: number, signal: AbortSignal) {
	return new Promise<void>((resolve) => {
		const id = setTimeout(done, ms);
		signal.addEventListener('abort', done, { once: true });
		function done() {
			clearTimeout(id);
			signal.removeEventListener('abort', done);
			resolve();
		}
	});
}

/** the receivers whose events did not reach the server, so that is logged once */
const unheard = new Set<string>();

/**
 * Follows a receiver through its events until they stop (it restarted, went away) or `signal`
 * aborts. Throws if it sends none.
 */
async function followEvents(id: string, receiverId: string, origin: string, signal: AbortSignal) {
	const { config } = await getSettings<DlnaConfig>(id, 'dlna');
	const renderer = await withReceiver(id, receiverId, (r) => Promise.resolve(r), config);
	const base = (config.base || origin).replace(/\/+$/, '');
	const key = keyOf(id, receiverId);

	let first: () => void = () => {};
	const firstEvent = new Promise<void>((resolve) => (first = resolve));
	// where the receiver sends its events (NOTIFY requests)
	const callback = openCallback(async (request) => {
		if (request.method !== 'NOTIFY') return new Response(null, { status: 405 });
		// read, not cancelled: cancelling closes the connection before the answer goes out
		await request.arrayBuffer();
		first();
		changed(id, receiverId);
		return new Response();
	});
	const subscriptions: { service: UpnpService; subscription: Subscription }[] = [];
	try {
		const services = [renderer.avTransport, renderer.rendering];
		for (const [i, service] of services.entries()) {
			if (!service?.events) continue;
			const subscription = await subscribeEvents(service, base + callback.path).catch((e) => {
				// the volume's events are a bonus; without the playback's, there is nothing to follow
				if (i === 0) throw e;
			});
			if (subscription) subscriptions.push({ service, subscription });
		}
		if (!subscriptions.length) throw new ServiceError('No events');

		const timedOut = await Promise.race([
			firstEvent.then(() => false),
			wait(FIRST_EVENT_MS, signal).then(() => true)
		]);
		if (signal.aborted) return;
		if (timedOut) {
			if (!unheard.has(key))
				console.warn(
					`dlna: the events of receiver ${receiverId} do not reach ${base}; asking it every ${POLL_MS / 1000} s instead`
				);
			unheard.add(key);
			throw new ServiceError('No events reach us');
		}
		unheard.delete(key);

		while (!signal.aborted) {
			const shortest = Math.min(...subscriptions.map((s) => s.subscription.timeout));
			await wait((shortest * 1000) / 2, signal);
			if (signal.aborted) return;
			for (const s of subscriptions)
				s.subscription = await renewEvents(s.service, s.subscription.sid);
		}
	} finally {
		callback.close();
		for (const s of subscriptions) void unsubscribeEvents(s.service, s.subscription.sid);
	}
}

/** What a poll of a receiver saw: its status, or why it did not answer; and when. */
interface Seen {
	status?: RemoteStatus;
	error?: string;
	at: number;
}

/** Whether the tablets would show `now` differently from `before`, the position counted on. */
function differs(before: Seen | undefined, now: Seen) {
	if (!before || before.error !== now.error) return true;
	if (!before.status || !now.status) return before.status !== now.status;
	const { time: was, ...rest } = before.status;
	const { time: is, ...restNow } = now.status;
	if (JSON.stringify(rest) !== JSON.stringify(restNow)) return true;
	const expected = before.status.state === 'playing' ? was + (now.at - before.at) / 1000 : was;
	// the tablets count the position on themselves: a seek is news, the seconds passing aren't
	return !near(is, expected);
}

/** Follows a receiver by asking it every POLL_MS, for `ms`. */
async function poll(
	id: string,
	receiverId: string,
	ms: number,
	last: { seen?: Seen },
	signal: AbortSignal
) {
	const until = Date.now() + ms;
	while (!signal.aborted && Date.now() < until) {
		statuses.delete(keyOf(id, receiverId));
		const now: Seen = await status(id, receiverId).then(
			(status) => ({ status, at: Date.now() }),
			(e: unknown) => ({ error: e instanceof Error ? e.message : String(e), at: Date.now() })
		);
		if (differs(last.seen, now)) {
			publish(receiverTopic(id, receiverId));
			last.seen = now;
		}
		await wait(POLL_MS, signal);
	}
}

/** Follows a receiver while a tablet shows it: by its events, else by asking it. */
async function follow(topic: string, origin: string, signal: AbortSignal) {
	const [id, receiverId] = topic.slice(RECEIVER_TOPIC.length).split('/');
	const last: { seen?: Seen } = {};
	while (!signal.aborted) {
		try {
			await followEvents(id, receiverId, origin, signal);
		} catch (e) {
			// a receiver taken out of the connection, or a connection deleted: nothing to follow
			if ((e as { status?: number }).status === 404) return;
			if (!(e instanceof ServiceError)) console.warn(`dlna ${topic}:`, e);
		}
		// the receiver forgot us or never answered: something may have changed meanwhile
		if (!signal.aborted) publish(topic);
		await poll(id, receiverId, POLL_FOR_MS, last, signal);
	}
}

watchOnDemand(RECEIVER_TOPIC, (topic, { origin }) => {
	const stop = new AbortController();
	void follow(topic, origin, stop.signal);
	return () => stop.abort();
});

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
