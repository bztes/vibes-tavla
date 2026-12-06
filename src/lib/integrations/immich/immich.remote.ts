import * as v from 'valibot';
import { command, query } from '$app/server';
import { immichOf, checkImmichConnection, type ImmichConfig } from './index.server';
import {
	SettingsBase,
	ownSettings,
	setSettings,
	keepSecret
} from '#lib/server/integrations/settings.js';
import { text, address } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';
import { frameOf, markSeen, newsSince, pin, sync, unpin } from './pins.server';

const id = v.string();
const page = v.pipe(v.number(), v.integer(), v.minValue(1));

/** Photos per page of the grids. */
const PAGE_SIZE = 120;

export const getPhotoAlbums = query(id, async (connection) =>
	service(async () => (await immichOf(connection)).albums())
);

export const getPhotoAlbum = query(v.object({ connection: id, album: id }), async (p) =>
	service(async () => (await immichOf(p.connection)).album(p.album))
);

export const getAlbumPhotos = query(v.object({ connection: id, album: id, page }), async (p) =>
	service(async () => (await immichOf(p.connection)).albumPage(p.album, p.page, PAGE_SIZE))
);

export const searchPhotos = query(
	v.object({
		connection: id,
		query: v.pipe(v.string(), v.trim(), v.maxLength(200)),
		page
	}),
	async (p) =>
		p.query.length < 2
			? { items: [], next: null }
			: service(async () => (await immichOf(p.connection)).search(p.query, p.page, PAGE_SIZE))
);

/** Every photo and video of an album, newest first; for the photo viewer. */
export const getAlbumAssets = query(v.object({ connection: id, album: id }), async (p) =>
	service(async () => (await immichOf(p.connection)).allAssets(p.album))
);

/** The pinned albums and their photos. Public like the dashboard; pins are shared by all tablets. */
export const getFrame = query(id, (connection) => frameOf(connection));

/** The pinned albums' photos as they are now, for the ambient screen. */
export const getAmbientPhotos = command(id, async (connection) => {
	await service(() => sync(connection));
	return (await frameOf(connection)).photos;
});

/** The new photos were looked at: the home tile and the ambient screen stop counting them. */
export const markPhotosSeen = command(id, async (connection) => {
	await markSeen(connection);
	void getFrame(connection).refresh();
});

const pinInput = v.object({ connection: id, album: id });

export const pinAlbum = command(pinInput, async (p) => {
	await service(() => pin(p.connection, p.album));
	void getFrame(p.connection).refresh();
});

export const unpinAlbum = command(pinInput, async (p) => {
	await unpin(p.connection, p.album);
	void getFrame(p.connection).refresh();
});

/**
 * Looks for new photos in the pinned albums. Tablets call it every minute with the cursor of
 * their last call and get what was added since; without a cursor they only get one. With the
 * `seenAt` of their last call, the frame comes along only when it changed.
 */
export const checkPinned = command(
	v.object({ connection: id, since: v.optional(v.number()), seenAt: v.optional(v.number()) }),
	async (p) => {
		await service(() => sync(p.connection));
		const result = await newsSince(p.connection, p.since);
		// another tablet may have looked at the new photos
		if (result.news.length || result.seenAt !== p.seenAt) void getFrame(p.connection).refresh();
		return result;
	}
);

// ---- settings ----

/** The settings for the form; the API key stays here. */
export const getImmichSettings = query(v.string(), async (id) => {
	const { name, icon, config } = await ownSettings<ImmichConfig>(id, 'immich');
	return { name, icon, url: config.url, apiKeySet: !!config.apiKey };
});

const Settings = v.object({
	...SettingsBase,
	url: address('server address'),
	/** empty keeps the stored one */
	apiKey: text(500)
});

async function configOf({ id, url, apiKey }: v.InferOutput<typeof Settings>) {
	apiKey = await keepSecret<ImmichConfig>(id, 'immich', 'apiKey', apiKey, 'Enter the API key');
	return { url, apiKey } satisfies ImmichConfig;
}

/** Tries the settings without saving them. */
export const checkImmichSettings = command(Settings, async (s) => {
	requireAdmin();
	const config = await configOf(s);
	return service(() => checkImmichConnection(config));
});

/** Adds a photo server (no id) or changes one; resolves with its id. */
export const saveImmichSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('immich', { ...s, config: await configOf(s) });
	if (s.id) void getImmichSettings(s.id).refresh();
	return id;
});
