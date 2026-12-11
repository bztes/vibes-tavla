/**
 * Just enough UPnP to play media on a receiver: find renderers on the network (SSDP), read their
 * description, and call their AVTransport and RenderingControl services (SOAP). The XML of these
 * devices is simple and fixed, so a few regular expressions read it.
 */
import { createSocket } from 'node:dgram';
import { ServiceError, fetchService } from '#lib/server/integrations/http.js';

const RENDERER = 'urn:schemas-upnp-org:device:MediaRenderer:1';
const AV_TRANSPORT = 'urn:schemas-upnp-org:service:AVTransport:';
const RENDERING_CONTROL = 'urn:schemas-upnp-org:service:RenderingControl:';

/** The receiver answered, but refused: looking for it again would not help. */
export class ReceiverRefused extends ServiceError {}

// ---- XML ----

export const escapeXml = (s: string) =>
	s.replace(
		/[<>&"']/g,
		(c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!
	);

const unescapeXml = (s: string) =>
	s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e: string) => {
		const named: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
		if (named[e.toLowerCase()]) return named[e.toLowerCase()];
		return String.fromCodePoint(
			e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)
		);
	});

/** The text of the first element called `name` (any namespace prefix), unescaped. */
export function tag(xml: string, name: string): string | undefined {
	const m = new RegExp(
		`<(?:[\\w-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>)`
	).exec(xml);
	return m ? unescapeXml(m[1] ?? '').trim() : undefined;
}

/** Every element called `name`, as XML. */
const all = (xml: string, name: string) =>
	[
		...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${name}\\b[\\s\\S]*?</(?:[\\w-]+:)?${name}>`, 'g'))
	].map((m) => m[0]);

// ---- description ----

export interface Renderer {
	/** the device's unique id, the same after it gets a new address */
	udn: string;
	name: string;
	model: string;
	/** where its description was read */
	location: string;
	avTransport: UpnpService;
	rendering?: UpnpService;
	/** the levels its volume takes, read from the rendering service's description in the background */
	volume?: Promise<VolumeRange | undefined>;
}

export interface UpnpService {
	type: string;
	/** where its actions are called */
	control: string;
	/** where its events are subscribed to, if it has any */
	events?: string;
	/** where its actions and state are described (SCPD) */
	description?: string;
}

/** The lowest and highest level of a receiver's volume: 0–100 on most, 0–30 or 0–60 on some. */
export interface VolumeRange {
	min: number;
	max: number;
}

/** Reads a renderer from its description; undefined for devices that play nothing. */
export function parseDescription(xml: string, location: string): Renderer | undefined {
	const base = tag(xml, 'URLBase') || location;
	const services = all(xml, 'service').map((s): UpnpService => {
		const events = tag(s, 'eventSubURL');
		const description = tag(s, 'SCPDURL');
		return {
			type: tag(s, 'serviceType') ?? '',
			control: new URL(tag(s, 'controlURL') ?? '', base).href,
			events: events ? new URL(events, base).href : undefined,
			description: description ? new URL(description, base).href : undefined
		};
	});
	const avTransport = services.find((s) => s.type.startsWith(AV_TRANSPORT));
	if (!avTransport) return undefined;
	const model = [tag(xml, 'manufacturer'), tag(xml, 'modelName')].filter(Boolean).join(' ');
	return {
		udn: tag(xml, 'UDN') ?? location,
		name: tag(xml, 'friendlyName') || model || new URL(location).host,
		model,
		location,
		avTransport,
		rendering: services.find((s) => s.type.startsWith(RENDERING_CONTROL))
	};
}

/** The range of the `Volume` state variable in a RenderingControl description (SCPD). */
export function parseVolumeRange(scpd: string): VolumeRange | undefined {
	const variable = all(scpd, 'stateVariable').find((v) => tag(v, 'name') === 'Volume');
	const range = variable && tag(variable, 'allowedValueRange');
	if (!range) return undefined;
	const min = Number(tag(range, 'minimum'));
	const max = Number(tag(range, 'maximum'));
	return Number.isFinite(min) && Number.isFinite(max) && max > min ? { min, max } : undefined;
}

/** A receiver's volume level as a percent of its range. */
export function volumePercent(level: number, range: VolumeRange = { min: 0, max: 100 }): number {
	const percent = ((level - range.min) / (range.max - range.min)) * 100;
	return Math.round(Math.min(100, Math.max(0, percent)));
}

/** A percent as one of the receiver's volume levels. */
export function volumeLevel(percent: number, range: VolumeRange = { min: 0, max: 100 }): number {
	const p = Math.min(100, Math.max(0, percent));
	return Math.round(range.min + (p / 100) * (range.max - range.min));
}

/** The renderer described at `location`. */
export async function describe(location: string): Promise<Renderer> {
	const res = await fetchService(location);
	if (!res.ok) throw new ServiceError(`The receiver answered ${res.status}`);
	const renderer = parseDescription(await res.text(), location);
	if (!renderer)
		throw new ReceiverRefused('This device cannot play media (no AVTransport service)', 400);
	// not awaited: only a volume command or status needs it, and it must not hold up the rest
	renderer.volume = readVolumeRange(renderer.rendering);
	return renderer;
}

/** Without a description, the volume is taken to go from 0 to 100. */
async function readVolumeRange(rendering: UpnpService | undefined) {
	if (!rendering?.description) return undefined;
	try {
		const res = await fetchService(rendering.description);
		if (res.ok) return parseVolumeRange(await res.text());
		await res.body?.cancel();
	} catch {
		// no range: 0–100
	}
}

// ---- discovery ----

/**
 * The renderers that answer a search on the local network within `ms`. Only finds receivers when the
 * server is on their network: in Docker, with `network_mode: host`.
 */
export async function discover(ms = 3000): Promise<Renderer[]> {
	const locations = new Set<string>();
	await new Promise<void>((done, fail) => {
		const socket = createSocket({ type: 'udp4', reuseAddr: true });
		const search = Buffer.from(
			[
				'M-SEARCH * HTTP/1.1',
				'HOST: 239.255.255.250:1900',
				'MAN: "ssdp:discover"',
				'MX: 2',
				`ST: ${RENDERER}`,
				'',
				''
			].join('\r\n')
		);
		socket.on('message', (msg) => {
			const location = /^location:\s*(\S+)/im.exec(msg.toString())?.[1];
			if (location) locations.add(location);
		});
		socket.on('error', (e) => {
			socket.close();
			fail(new ServiceError(`Could not search the network: ${e.message}`));
		});
		socket.bind(() => {
			// twice: UDP gets lost
			socket.send(search, 1900, '239.255.255.250');
			setTimeout(() => socket.send(search, 1900, '239.255.255.250'), 500);
			setTimeout(() => {
				socket.close();
				done();
			}, ms);
		});
	});
	const found = await Promise.all([...locations].map((l) => describe(l).catch(() => undefined)));
	// a device can answer on several addresses
	const byUdn = new Map(found.filter((r) => r !== undefined).map((r) => [r.udn, r]));
	return [...byUdn.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ---- control ----

/** Calls a SOAP action (on instance 0, as all receivers have one); resolves with the response's body. */
export async function soap(
	service: UpnpService,
	action: string,
	args: Record<string, string | number> = {}
): Promise<string> {
	const body =
		'<?xml version="1.0" encoding="utf-8"?>' +
		'<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
		`<s:Body><u:${action} xmlns:u="${service.type}">` +
		Object.entries({ InstanceID: 0, ...args })
			.map(([k, v]) => `<${k}>${escapeXml(String(v))}</${k}>`)
			.join('') +
		`</u:${action}></s:Body></s:Envelope>`;
	const res = await fetchService(service.control, {
		method: 'POST',
		headers: {
			'content-type': 'text/xml; charset="utf-8"',
			soapaction: `"${service.type}#${action}"`
		},
		body
	});
	const text = await res.text();
	if (!res.ok) {
		const reason =
			tag(text, 'errorDescription') ?? tag(text, 'faultstring') ?? `error ${res.status}`;
		throw new ReceiverRefused(`The receiver refused ${action}: ${reason}`);
	}
	return text;
}

// ---- events (GENA) ----

/** A subscription to a service's events: its id, and for how long it holds unless renewed. */
export interface Subscription {
	sid: string;
	/** s */
	timeout: number;
}

const ASK_TIMEOUT_S = 1800;

async function subscription(res: Response, what: string): Promise<Subscription> {
	await res.body?.cancel();
	const sid = res.headers.get('sid');
	if (!res.ok || !sid) throw new ReceiverRefused(`The receiver refused ${what} (${res.status})`);
	const timeout = Number(/second-(\d+)/i.exec(res.headers.get('timeout') ?? '')?.[1]);
	return { sid, timeout: timeout > 0 ? timeout : ASK_TIMEOUT_S };
}

/** Asks `service` to send its events to `callback` (NOTIFY requests). */
export async function subscribeEvents(service: UpnpService, callback: string) {
	if (!service.events) throw new ReceiverRefused('This receiver sends no events', 400);
	const res = await fetchService(service.events, {
		method: 'SUBSCRIBE',
		headers: { callback: `<${callback}>`, nt: 'upnp:event', timeout: `Second-${ASK_TIMEOUT_S}` }
	});
	return subscription(res, 'to send events');
}

/** Keeps a subscription; fails if the receiver forgot it (restarted). */
export async function renewEvents(service: UpnpService, sid: string) {
	const res = await fetchService(service.events!, {
		method: 'SUBSCRIBE',
		headers: { sid, timeout: `Second-${ASK_TIMEOUT_S}` }
	});
	return subscription(res, 'to keep sending events');
}

/** Ends a subscription; quietly, as the receiver may be gone. */
export async function unsubscribeEvents(service: UpnpService, sid: string) {
	await fetchService(service.events!, { method: 'UNSUBSCRIBE', headers: { sid } })
		.then((res) => res.body?.cancel())
		.catch(() => {});
}

/** "H:MM:SS(.fff)" to seconds; 0 for what receivers send when they don't know ("NOT_IMPLEMENTED"). */
export function parseTime(t: string | undefined): number {
	const m = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(t?.trim() ?? '');
	return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0;
}

/** Seconds to "H:MM:SS". */
export function formatTime(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	const two = (n: number) => String(n).padStart(2, '0');
	return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}

interface DidlItem {
	url: string;
	mime: string;
	title: string;
	artist?: string;
	album?: string;
	cover?: string;
	/** s */
	duration?: number;
}

/** DLNA.ORG_OP=01: seeking by bytes works; the flags: streaming, background transfer, DLNA 1.5. */
export const DLNA_FEATURES =
	'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000';

/** The headers a receiver fetching media wants: what it may do with it, and how it is sent. */
export function dlnaHeaders(request: Request): Record<string, string> {
	return {
		// receivers ask what they may do with it (seek by bytes) and refuse to play without an answer
		...(request.headers.has('getcontentfeatures.dlna.org') && {
			'contentFeatures.dlna.org': DLNA_FEATURES
		}),
		'transferMode.dlna.org': request.headers.get('transfermode.dlna.org') ?? 'Streaming'
	};
}

const UPNP_CLASSES: Record<string, string> = {
	audio: 'object.item.audioItem.musicTrack',
	image: 'object.item.imageItem.photo'
};

/** What the receiver is told about an item: its title, cover and kind (DIDL-Lite). */
export function didl(item: DidlItem): string {
	const upnpClass = UPNP_CLASSES[item.mime.split('/')[0]] ?? 'object.item.videoItem';
	const el = (name: string, value: string | undefined) =>
		value ? `<${name}>${escapeXml(value)}</${name}>` : '';
	const duration = item.duration ? ` duration="${formatTime(item.duration)}.000"` : '';
	return (
		'<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">' +
		'<item id="0" parentID="-1" restricted="1">' +
		el('dc:title', item.title) +
		el('upnp:artist', item.artist) +
		el('dc:creator', item.artist) +
		el('upnp:album', item.album) +
		el('upnp:albumArtURI', item.cover) +
		`<upnp:class>${upnpClass}</upnp:class>` +
		`<res protocolInfo="http-get:*:${escapeXml(item.mime)}:${DLNA_FEATURES}"${duration}>${escapeXml(item.url)}</res>` +
		'</item></DIDL-Lite>'
	);
}
