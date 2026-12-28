import * as v from 'valibot';
import { command, query } from '$app/server';
import { immichOf, checkImmichConnection, type ImmichConfig } from './index.server';
import {
	SettingsBase,
	ownSettings,
	setSettings,
	keepSecret
} from '#lib/services/settings/settings.server.js';
import { text, address } from '#lib/server/validation.js';
import { publish } from '#lib/server/events.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';
import { frameOf, markSeen, pin, pinPhoto, sync, unpin, unpinPhoto } from './pins.server';
import { MAX_IN_ROUND, roundOf } from './types';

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

/** Every photo and video of an album, newest first; for showing the new photos. */
export const getAlbumAssets = query(v.object({ connection: id, album: id }), async (p) =>
	service(async () => (await immichOf(p.connection)).allAssets(p.album))
);

/** The pinned albums and photos. Public like the dashboard; pins are shared by all tablets. */
export const getFrame = query(id, (connection) => frameOf(connection));

/** The frame as it is now, for the ambient screen. */
export const getAmbientFrame = command(id, async (connection) => {
	await service(() => sync(connection));
	return frameOf(connection);
});

// the tablets learn of the changes below by an event and ask for the frame anew

/** Changes the pins; the new frame rides along with the response, so the button never shows the old state. */
async function changePins(connection: string, change: () => Promise<void>) {
	await service(change);
	await getFrame(connection).refresh();
}

/** The new photos were looked at: the home tile and the ambient screen stop counting them. */
export const markPhotosSeen = command(id, (connection) => markSeen(connection));

const pinInput = v.object({ connection: id, album: id });

export const pinAlbum = command(pinInput, (p) =>
	changePins(p.connection, () => pin(p.connection, p.album))
);

export const unpinAlbum = command(pinInput, (p) =>
	changePins(p.connection, () => unpin(p.connection, p.album))
);

const photoInput = v.object({ connection: id, photo: id });

/** Pins a single photo, whatever album it is in. */
export const pinSinglePhoto = command(photoInput, (p) =>
	changePins(p.connection, () => pinPhoto(p.connection, p.photo))
);

export const unpinSinglePhoto = command(photoInput, (p) =>
	changePins(p.connection, () => unpinPhoto(p.connection, p.photo))
);

// ---- settings ----

/** The settings for the form; the API key stays here. */
export const getImmichSettings = query(v.string(), async (id) => {
	const { name, icon, config } = await ownSettings<ImmichConfig>(id, 'immich');
	return {
		name,
		icon,
		url: config.url,
		apiKeySet: !!config.apiKey,
		...roundOf(config)
	};
});

/** A number of photos on the frame. */
const photos = (min: number) =>
	v.pipe(
		v.number('Enter a number of photos'),
		v.integer('Enter a whole number of photos'),
		v.minValue(min, `At least ${min}`),
		v.maxValue(MAX_IN_ROUND, `At most ${MAX_IN_ROUND}`)
	);

const Settings = v.object({
	...SettingsBase,
	url: address('server address'),
	/** empty keeps the stored one */
	apiKey: text(500),
	newest: photos(1),
	older: photos(0)
});

async function configOf({ id, url, apiKey, newest, older }: v.InferOutput<typeof Settings>) {
	apiKey = await keepSecret<ImmichConfig>(id, 'immich', 'apiKey', apiKey, 'Enter the API key');
	return { url, apiKey, newest, older } satisfies ImmichConfig;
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
	if (s.id) {
		void getImmichSettings(s.id).refresh();
		// the frames show as many photos as set now
		publish(s.id);
	}
	return id;
});
