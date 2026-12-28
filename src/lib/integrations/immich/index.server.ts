/** Talks to an Immich server with an API key. */
import { ALL_PHOTOS, type Photo, type PhotoAlbum, type PhotoPage } from './types';
import { ServiceError, baseUrl, fetchService } from '#lib/server/integrations/http.js';
import { mediaService } from '#lib/services/media/index.server.js';
import { watchService } from '#lib/services/watch/index.server.js';
import { getSettings } from '#lib/services/settings/settings.server.js';
import { sync } from './pins.server';

export interface ImmichConfig {
	url: string;
	apiKey: string;
	/** photos in each round of the picture frame (see `ROUND`); missing in older settings */
	newest?: number;
	older?: number;
}

type Raw = Record<string, unknown>;

const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

const album = (a: Raw): PhotoAlbum => ({
	id: str(a.id) ?? '',
	name: str(a.albumName) ?? '',
	description: str(a.description),
	assetCount: typeof a.assetCount === 'number' ? a.assetCount : 0,
	thumbnail: str(a.albumThumbnailAssetId),
	startDate: str(a.startDate),
	endDate: str(a.endDate),
	shared: a.shared === true,
	owner: str((a.owner as Raw | undefined)?.name)
});

const photo = (a: Raw): Photo => ({
	id: str(a.id) ?? '',
	video: a.type === 'VIDEO',
	takenAt: str(a.localDateTime) ?? str(a.fileCreatedAt),
	name: str(a.originalFileName),
	duration: a.type === 'VIDEO' ? str(a.duration) : undefined,
	favorite: a.isFavorite === true,
	uploadedAt: Date.parse(str(a.createdAt) ?? '') || undefined
});

/** Assets per request when all of an album are needed. */
const ALL_PAGE = 1000;

const ALL_PHOTOS_NAME = 'All photos';
/** With all photos pinned, at most this many are on the frame, the newest: a library can be huge. */
const ALL_PHOTOS_MAX = 2000;
/** The newest photos tell whether some came or went; older ones are looked at this often. */
const ALL_PHOTOS_PEEK = 100;
const ALL_PHOTOS_EVERY_MS = 10 * 60_000;

export class Immich {
	constructor(private readonly config: ImmichConfig) {}

	/** URL of an API path; media requests add the key header themselves (see `headers`). */
	url(path: string, params: Record<string, string> = {}) {
		const u = new URL(`${baseUrl(this.config.url)}/api${path}`);
		for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
		return u;
	}

	get headers() {
		return { 'x-api-key': this.config.apiKey };
	}

	async call<T = Raw>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
		const res = await fetchService(this.url(path).href, {
			method: init.method ?? 'GET',
			headers: {
				...this.headers,
				accept: 'application/json',
				...(init.body ? { 'content-type': 'application/json' } : {})
			},
			body: init.body ? JSON.stringify(init.body) : undefined
		});
		const body = (await res.json().catch(() => null)) as T | null;
		if (res.ok && body !== null) return body;
		const message = (body as { message?: unknown } | null)?.message;
		if (res.status === 401) throw new ServiceError('Immich refused the API key', 401);
		if (res.status === 403)
			throw new ServiceError(
				`The API key lacks a permission${typeof message === 'string' ? `: ${message}` : ''}`,
				403
			);
		if (res.status === 404 || res.status === 400)
			throw new ServiceError('Not found on the Immich server', 404);
		throw new ServiceError(
			body === null
				? `The photo server answered ${res.status}, not Immich`
				: typeof message === 'string'
					? message
					: `Immich error ${res.status}`
		);
	}

	/**
	 * All albums the key's user owns or has been shared, ordered like Immich's default view:
	 * most recent photo first, empty albums last.
	 */
	async albums() {
		// Without `shared` Immich lists only owned albums; `shared=true` adds those shared with the
		// user (and owned ones that are shared), so ask for both and drop the duplicates.
		const [owned, shared] = await Promise.all([
			this.call<Raw[]>('/albums'),
			this.call<Raw[]>('/albums?shared=true')
		]);
		const raw = [...new Map([...owned, ...shared].map((a) => [a.id, a])).values()];
		const newest = (a: PhotoAlbum) => (a.endDate ? Date.parse(a.endDate) : NaN);
		return raw.map(album).sort((a, b) => {
			const x = newest(a);
			const y = newest(b);
			if (Number.isNaN(x) || Number.isNaN(y)) {
				if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1;
			} else if (x !== y) return y - x;
			return a.name.localeCompare(b.name);
		});
	}

	/** An album without its assets. */
	async album(id: string): Promise<PhotoAlbum> {
		if (id !== ALL_PHOTOS) return album(await this.rawAlbum(id));
		const { items } = await this.albumPage(ALL_PHOTOS, 1, 1);
		return { id, name: ALL_PHOTOS_NAME, thumbnail: items[0]?.id, shared: false };
	}

	/**
	 * An album's name, and a stamp that changes whenever assets come or go. Immich keeps no date of
	 * the last change of all photos and counts them only with another permission of the key, so
	 * their stamp is made of the newest and the time.
	 */
	async albumVersion(id: string): Promise<{ name: string; stamp: string }> {
		if (id === ALL_PHOTOS) {
			const { items } = await this.albumPage(ALL_PHOTOS, 1, ALL_PHOTOS_PEEK);
			const time = Math.floor(Date.now() / ALL_PHOTOS_EVERY_MS);
			return { name: ALL_PHOTOS_NAME, stamp: [time, ...items.map((p) => p.id)].join('|') };
		}
		const a = await this.rawAlbum(id);
		return {
			name: album(a).name,
			stamp: [a.updatedAt, a.lastModifiedAssetTimestamp, a.assetCount].join('|')
		};
	}

	private rawAlbum(id: string) {
		return this.call(`/albums/${encodeURIComponent(id)}?withoutAssets=true`);
	}

	/** A photo or video. */
	async asset(id: string) {
		return photo(await this.call(`/assets/${encodeURIComponent(id)}`));
	}

	/** One page of an album, newest first. */
	async albumPage(id: string, page: number, size: number): Promise<PhotoPage> {
		// of all photos the archived ones stay out, as in Immich's timeline
		const filter = id === ALL_PHOTOS ? { visibility: 'timeline' } : { albumIds: [id] };
		return this.searchPage('/search/metadata', { ...filter, order: 'desc' }, page, size);
	}

	/** Smart search (needs machine learning on the server). */
	async search(query: string, page: number, size: number): Promise<PhotoPage> {
		return this.searchPage('/search/smart', { query }, page, size);
	}

	private async searchPage(path: string, body: Raw, page: number, size: number) {
		const r = await this.call<{ assets?: { items?: Raw[]; nextPage?: string | null } }>(path, {
			method: 'POST',
			body: { ...body, page, size }
		});
		const next = Number(r.assets?.nextPage);
		return {
			items: (r.assets?.items ?? []).map(photo),
			next: Number.isFinite(next) && next > 0 ? next : null
		};
	}

	/** Every asset of an album (of all photos: the newest); for the picture frame. */
	async allAssets(id: string): Promise<Photo[]> {
		const out: Photo[] = [];
		for (let page: number | null = 1; page;) {
			const r: PhotoPage = await this.albumPage(id, page, ALL_PAGE);
			out.push(...r.items);
			page = r.items.length ? r.next : null;
			if (id === ALL_PHOTOS && out.length >= ALL_PHOTOS_MAX) break;
		}
		return out;
	}
}

export const immichOf = async (id: string) =>
	new Immich((await getSettings<ImmichConfig>(id, 'immich')).config);

/** The settings' "Check connection" button: connects with a configuration that is not saved yet. */
export async function checkImmichConnection(config: ImmichConfig) {
	const albums = await new Immich(config).albums();
	return `Connected: ${albums.length} album${albums.length === 1 ? '' : 's'}`;
}

// a function, as pins.server imports this module back
watchService.register('immich', (id) => sync(id));
mediaService.register('immich', (config, kind, item) => {
	const im = new Immich(config as unknown as ImmichConfig);
	const asset = `/assets/${encodeURIComponent(item)}`;
	const headers = im.headers;
	// thumbnails of an asset never change; private: they are someone's photos
	const cache = 'private, max-age=604800';
	if (kind === 'thumb' || kind === 'preview')
		return {
			url: im.url(`${asset}/thumbnail`, { size: kind === 'thumb' ? 'thumbnail' : 'preview' }),
			headers,
			cache
		};
	if (kind === 'video') return { url: im.url(`${asset}/video/playback`), headers };
});
