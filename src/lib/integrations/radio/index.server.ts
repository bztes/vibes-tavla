/**
 * Internet radio from radio-browser.info, a free directory of stations. The favourites are kept in the
 * connection's state, so every tablet shows the same ones. Streams and logos go through the media
 * route; their addresses are looked up here by the station's id, never taken from a tablet.
 */
import { getSettings } from '#lib/services/settings/settings.server.js';
import { mediaService } from '#lib/services/media/index.server.js';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { ServiceError, fetchService } from '#lib/server/integrations/http.js';
import { publish } from '#lib/server/events.js';
import { error } from '@sveltejs/kit';
import {
	COUNTRY,
	MAX_FAVOURITES,
	MAX_REGIONS,
	regionsTopic,
	type RadioState,
	type Station
} from './types';

/** Every server of the directory, by DNS; any of them answers. */
const API = 'https://all.api.radio-browser.info';
/** The directory asks clients to name themselves. */
const USER_AGENT = 'vibes-tavla';
const PAGE = 60;

type Raw = Record<string, unknown>;

/** A station with where it streams from and its logo: these stay on the server. */
interface Entry {
	station: Station;
	stream: string;
	logo: string;
}

/** The stations the directory told of lately, by id. */
const known = new Map<string, Entry>();
const MAX_KNOWN = 5000;

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const isHttp = (url: string | undefined): url is string => !!url && /^https?:\/\//i.test(url);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A station of the directory; none for one the tablet cannot play (HLS, no address). */
function entry(r: Raw): Entry | undefined {
	const id = str(r.stationuuid);
	const stream = str(r.url_resolved) ?? str(r.url);
	if (!id || !isHttp(stream) || Number(r.hls)) return;
	const logo = str(r.favicon);
	const bitrate = Number(r.bitrate);
	const e: Entry = {
		station: {
			id,
			name: str(r.name) ?? 'Unnamed station',
			country: str(r.countrycode)?.toUpperCase(),
			tags: (str(r.tags) ?? '')
				.split(',')
				.map((t) => t.trim())
				.filter(Boolean)
				.slice(0, 5),
			codec: str(r.codec),
			bitrate: bitrate > 0 ? bitrate : undefined,
			logo: isHttp(logo)
		},
		stream,
		logo: isHttp(logo) ? logo : ''
	};
	known.delete(id);
	known.set(id, e);
	// the oldest first
	if (known.size > MAX_KNOWN) known.delete(known.keys().next().value!);
	return e;
}

async function call(path: string, params: Record<string, string | number | boolean> = {}) {
	const url = new URL(path, API);
	for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
	const res = await fetchService(url.href, { headers: { 'user-agent': USER_AGENT } });
	if (!res.ok) throw new ServiceError(`The radio directory answered ${res.status}`);
	return (await res.json().catch(() => null)) as unknown;
}

async function stations(params: Record<string, string | number | boolean>) {
	const raw = await call('/json/stations/search', {
		hidebroken: true,
		order: 'clickcount',
		reverse: true,
		limit: PAGE,
		...params
	});
	return (Array.isArray(raw) ? (raw as Raw[]) : [])
		.map(entry)
		.filter((e) => e !== undefined)
		.map((e) => e.station);
}

/** A station by its id: as the directory told lately, or asked anew. */
async function lookup(id: string): Promise<Entry | undefined> {
	if (!UUID.test(id)) return;
	const hit = known.get(id);
	if (hit) return hit;
	const raw = await call('/json/stations/byuuid', { uuids: id });
	return Array.isArray(raw) && raw[0] ? entry(raw[0] as Raw) : undefined;
}

/** What the directory told lately, shared by all connections; kept a few hours. */
const remembered = new Map<string, { at: number; data: Promise<unknown> }>();
const FRESH = 6 * 3600_000;

function remember<T>(key: string, fetch: () => Promise<T>): Promise<T> {
	const hit = remembered.get(key);
	if (hit && Date.now() - hit.at < FRESH) return hit.data as Promise<T>;
	// failed: asked anew next time; until the directory answers, the stale one is used
	const data = fetch().catch((e) => {
		if (!hit) {
			remembered.delete(key);
			throw e;
		}
		remembered.set(key, hit);
		return hit.data as Promise<T>;
	});
	remembered.set(key, { at: Date.now(), data });
	return data;
}

/** The stations most listened to now, in `country` ('' for the whole world). */
export async function popular(id: string, country: string) {
	await getSettings(id, 'radio');
	return remember(`popular:${country}`, () => stations(country ? { countrycode: country } : {}));
}

/** A country the directory has stations of. */
export interface Country {
	/** ISO 3166-1 code, e.g. `DE` */
	code: string;
	stations: number;
}

/** The countries of the directory; some are there under several names, so they are merged. */
export async function countries(id: string) {
	await getSettings(id, 'radio');
	return remember('countries', async () => {
		const raw = await call('/json/countries', { hidebroken: true });
		const byCode = new Map<string, number>();
		for (const r of Array.isArray(raw) ? (raw as Raw[]) : []) {
			const code = str(r.iso_3166_1)?.toUpperCase() ?? '';
			const count = Number(r.stationcount) || 0;
			if (COUNTRY.test(code) && count > 0) byCode.set(code, (byCode.get(code) ?? 0) + count);
		}
		return [...byCode].map(([code, stations]): Country => ({ code, stations }));
	});
}

/** Stations by name or genre, of every country: the names first. */
export async function search(id: string, query: string) {
	await getSettings(id, 'radio');
	const [byName, byTag] = await Promise.all([
		stations({ name: query }),
		stations({ tag: query.toLowerCase(), limit: 30 })
	]);
	const seen = new Set(byName.map((s) => s.id));
	return [...byName, ...byTag.filter((s) => !seen.has(s.id))];
}

/** Counts a play with the directory, which ranks its stations by them; failures do not matter. */
export async function played(id: string, station: string) {
	await getSettings(id, 'radio');
	if (UUID.test(station)) await call(`/json/url/${station}`).catch(() => {});
}

// ---- favourites ----

export async function favourites(id: string) {
	await getSettings(id, 'radio');
	return (await readState<RadioState>(id)).favourites ?? [];
}

/** Changes the favourites, and tells the tablets. */
async function changeFavourites(id: string, edit: (list: Station[]) => Station[]) {
	await getSettings(id, 'radio');
	await updateState<RadioState>(id, (s) => {
		s.favourites = edit(s.favourites ?? []);
	});
	publish(id);
}

export async function addFavourite(id: string, station: string) {
	const found = await lookup(station);
	if (!found) error(404, 'This station is no longer in the directory');
	await changeFavourites(id, (list) => {
		if (list.some((s) => s.id === station)) return list;
		if (list.length >= MAX_FAVOURITES) error(400, `At most ${MAX_FAVOURITES} favourites`);
		return [...list, found.station];
	});
}

export const removeFavourite = (id: string, station: string) =>
	changeFavourites(id, (list) => list.filter((s) => s.id !== station));

// ---- pinned regions ----

/** The countries whose popular stations every tablet offers. */
export async function pinnedRegions(id: string) {
	await getSettings(id, 'radio');
	return (await readState<RadioState>(id)).regions ?? [];
}

/** Pins a country or unpins it, and tells the tablets. */
export async function pinRegion(id: string, country: string, on: boolean) {
	await getSettings(id, 'radio');
	await updateState<RadioState>(id, (s) => {
		const list = (s.regions ?? []).filter((c) => c !== country);
		if (on && list.length >= MAX_REGIONS) error(400, `At most ${MAX_REGIONS} regions`);
		s.regions = on ? [...list, country] : list;
	});
	publish(regionsTopic(id));
}

// ---- settings ----

/** The settings' "Check connection" button: whether the directory answers. */
export async function checkRadioConnection() {
	const found = await stations({ limit: 1 });
	if (!found.length) throw new ServiceError('The directory sent no stations');
	return 'Connected to radio-browser.info';
}

/** Logos the tablet shows; SVG could run scripts when opened by itself, so it is left out. */
const PICTURE = /^image\/(png|jpe?g|gif|webp|avif|x-icon|vnd\.microsoft\.icon)\b/i;

mediaService.register('radio', async (_config, kind, item) => {
	const e = await lookup(item);
	if (!e) return;
	if (kind === 'stream')
		return {
			url: new URL(e.stream),
			headers: { 'user-agent': USER_AGENT },
			// a station that is down often answers with a web page
			isError: (res) => !!res.headers.get('content-type')?.includes('html'),
			lenient: true
		};
	if (kind === 'logo' && e.logo)
		return {
			url: new URL(e.logo),
			headers: { 'user-agent': USER_AGENT },
			isError: (res) => !PICTURE.test(res.headers.get('content-type') ?? ''),
			cache: 'public, max-age=86400'
		};
});
