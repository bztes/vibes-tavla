/** Talks to an (Open)Subsonic server with the API key extension (vibes-stream, Navidrome …). */
import type {
	Album,
	AlbumDetail,
	Artist,
	ArtistDetail,
	Playlist,
	PlaylistDetail,
	Song
} from './types';
import { ServiceError, baseUrl, fetchService } from '#lib/server/integrations/http.js';
import { register } from '#lib/server/integrations/register.js';
import { getSettings } from '#lib/server/integrations/settings.js';

export interface SubsonicConfig {
	url: string;
	apiKey: string;
}

const CLIENT = 'vibes-tavla';
const VERSION = '1.16.1';

type Raw = Record<string, unknown>;

const str = (v: unknown) =>
	typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;
const num = (v: unknown) => (typeof v === 'number' ? v : v == null ? undefined : Number(v) || 0);

const album = (a: Raw): Album => ({
	id: str(a.id) ?? '',
	name: str(a.name) ?? str(a.title) ?? str(a.album) ?? '',
	artist: str(a.artist),
	artistId: str(a.artistId),
	year: num(a.year),
	coverArt: str(a.coverArt),
	songCount: num(a.songCount)
});

const song = (s: Raw): Song => ({
	id: str(s.id) ?? '',
	title: str(s.title) ?? '',
	artist: str(s.artist),
	album: str(s.album),
	albumId: str(s.albumId),
	artistId: str(s.artistId),
	duration: num(s.duration),
	track: num(s.track),
	coverArt: str(s.coverArt)
});

const artist = (a: Raw): Artist => ({
	id: str(a.id) ?? '',
	name: str(a.name) ?? '',
	albumCount: num(a.albumCount),
	coverArt: str(a.coverArt)
});

const playlist = (p: Raw): Playlist => ({
	id: str(p.id) ?? '',
	name: str(p.name) ?? '',
	songCount: num(p.songCount),
	coverArt: str(p.coverArt)
});

const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : v ? [v as Raw] : []);

type AlbumListType =
	'newest' | 'recent' | 'frequent' | 'random' | 'alphabeticalByName' | 'alphabeticalByArtist';

export class Subsonic {
	constructor(private readonly config: SubsonicConfig) {}

	/** URL of a method with authentication; for media the server streams back. */
	url(method: string, params: Record<string, string | number> = {}) {
		const u = new URL(`${baseUrl(this.config.url)}/rest/${method}`);
		u.searchParams.set('apiKey', this.config.apiKey);
		u.searchParams.set('c', CLIENT);
		u.searchParams.set('v', VERSION);
		u.searchParams.set('f', 'json');
		for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
		return u;
	}

	async call(method: string, params: Record<string, string | number> = {}): Promise<Raw> {
		const res = await fetchService(this.url(method, params).href);
		const body = (await res.json().catch(() => null)) as { 'subsonic-response'?: Raw } | null;
		const r = body?.['subsonic-response'];
		if (!r) throw new ServiceError(`The music server answered ${res.status}, not Subsonic`);
		if (r.status !== 'ok') {
			const err = (r.error ?? {}) as { code?: number; message?: string };
			const auth = err.code === 40 || err.code === 44 || err.code === 42;
			throw new ServiceError(
				auth ? 'The music server refused the app password' : (err.message ?? 'Music server error'),
				auth ? 401 : 502
			);
		}
		return r;
	}

	ping() {
		return this.call('ping');
	}

	async albums(type: AlbumListType, size = 24, offset = 0) {
		const r = await this.call('getAlbumList2', { type, size, offset });
		return list((r.albumList2 as Raw)?.album).map(album);
	}

	async album(id: string): Promise<AlbumDetail> {
		const r = await this.call('getAlbum', { id });
		const a = r.album as Raw;
		return { ...album(a), songs: list(a.song).map(song) };
	}

	/** All artists, grouped by the server's index letters. */
	async artists() {
		const r = await this.call('getArtists');
		return list((r.artists as Raw)?.index).map((i) => ({
			letter: str(i.name) ?? '#',
			artists: list(i.artist).map(artist)
		}));
	}

	async artist(id: string): Promise<ArtistDetail> {
		const r = await this.call('getArtist', { id });
		const a = r.artist as Raw;
		return { ...artist(a), albums: list(a.album).map(album) };
	}

	async playlists() {
		const r = await this.call('getPlaylists');
		return list((r.playlists as Raw)?.playlist).map(playlist);
	}

	async playlist(id: string): Promise<PlaylistDetail> {
		const r = await this.call('getPlaylist', { id });
		const p = r.playlist as Raw;
		return { ...playlist(p), songs: list(p.entry).map(song) };
	}

	async search(query: string) {
		const r = await this.call('search3', {
			query,
			artistCount: 8,
			albumCount: 12,
			songCount: 30
		});
		const s = (r.searchResult3 ?? {}) as Raw;
		return {
			artists: list(s.artist).map(artist),
			albums: list(s.album).map(album),
			songs: list(s.song).map(song)
		};
	}

	scrobble(id: string, submission: boolean) {
		return this.call('scrobble', { id, submission: String(submission) });
	}
}

export const subsonicOf = async (id: string) =>
	new Subsonic((await getSettings<SubsonicConfig>(id, 'subsonic')).config);

/** The settings' "Check connection" button: connects with a configuration that is not saved yet. */
export async function checkSubsonicConnection(config: SubsonicConfig) {
	await new Subsonic(config).ping();
	return 'Connected to the music server';
}

register({
	id: 'subsonic',
	media: (config, kind, item, url) => {
		const s = new Subsonic(config as unknown as SubsonicConfig);
		const isError = (res: Response) => !!res.headers.get('content-type')?.includes('json');
		if (kind === 'stream') return { url: s.url('stream', { id: item }), isError };
		if (kind === 'cover') {
			const size = Math.min(1200, Math.max(32, Number(url.searchParams.get('size')) || 300));
			return {
				url: s.url('getCoverArt', { id: item, size }),
				isError,
				cache: 'public, max-age=86400'
			};
		}
	}
});
