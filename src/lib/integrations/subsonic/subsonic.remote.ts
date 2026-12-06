import * as v from 'valibot';
import { command, query } from '$app/server';
import { subsonicOf, checkSubsonicConnection, type SubsonicConfig } from './index.server';
import {
	SettingsBase,
	getSettings,
	setSettings,
	keepSecret
} from '#lib/server/integrations/settings.js';
import { text, address } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';

const id = v.string();

/** The start page of the music view. */
export const getMusicHome = query(id, async (connection) =>
	service(async () => {
		const s = await subsonicOf(connection);
		const [recent, newest, playlists] = await Promise.all([
			s.albums('recent', 18),
			s.albums('newest', 18),
			s.playlists()
		]);
		return { recent, newest, playlists };
	})
);

/** One page of the whole album library. */
export const getAlbumPage = query(
	v.object({
		connection: id,
		sort: v.picklist(['alphabeticalByName', 'alphabeticalByArtist', 'newest']),
		offset: v.pipe(v.number(), v.integer(), v.minValue(0)),
		size: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(500))
	}),
	async (p) =>
		service(async () => (await subsonicOf(p.connection)).albums(p.sort, p.size, p.offset))
);

export const getArtists = query(id, async (connection) =>
	service(async () => (await subsonicOf(connection)).artists())
);

export const getArtist = query(v.object({ connection: id, artist: id }), async (p) =>
	service(async () => (await subsonicOf(p.connection)).artist(p.artist))
);

export const getAlbum = query(v.object({ connection: id, album: id }), async (p) =>
	service(async () => (await subsonicOf(p.connection)).album(p.album))
);

export const getPlaylist = query(v.object({ connection: id, playlist: id }), async (p) =>
	service(async () => (await subsonicOf(p.connection)).playlist(p.playlist))
);

export const searchMusic = query(
	v.object({ connection: id, query: v.pipe(v.string(), v.trim(), v.maxLength(100)) }),
	async (p) =>
		p.query.length < 2
			? { artists: [], albums: [], songs: [] }
			: service(async () => (await subsonicOf(p.connection)).search(p.query))
);

/** Tells the server what is playing (now playing) and what was listened to (history). */
export const scrobble = command(
	v.object({ connection: id, song: id, submission: v.boolean() }),
	async (p) => {
		await service(async () => (await subsonicOf(p.connection)).scrobble(p.song, p.submission));
	}
);

// ---- settings ----

/** The settings for the form; the app password stays here. */
export const getSubsonicSettings = query(v.string(), async (id) => {
	requireAdmin();
	const { name, icon, config } = await getSettings<SubsonicConfig>(id, 'subsonic');
	return { name, icon, url: config.url, apiKeySet: !!config.apiKey };
});

const Settings = v.object({
	...SettingsBase,
	url: address('server address'),
	/** empty keeps the stored one */
	apiKey: text(500)
});

async function configOf({ id, url, apiKey }: v.InferOutput<typeof Settings>) {
	apiKey = await keepSecret<SubsonicConfig>(
		id,
		'subsonic',
		'apiKey',
		apiKey,
		'Enter the app password'
	);
	return { url, apiKey } satisfies SubsonicConfig;
}

/** Tries the settings without saving them. */
export const checkSubsonicSettings = command(Settings, async (s) => {
	requireAdmin();
	const config = await configOf(s);
	return service(() => checkSubsonicConnection(config));
});

/** Adds a music server (no id) or changes one; resolves with its id. */
export const saveSubsonicSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('subsonic', { ...s, config: await configOf(s) });
	if (s.id) void getSubsonicSettings(s.id).refresh();
	return id;
});
