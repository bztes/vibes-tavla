import * as v from 'valibot';
import { command, query } from '$app/server';
import {
	addFavourite,
	checkRadioConnection,
	favourites,
	played,
	countries,
	pinRegion,
	pinnedRegions,
	popular,
	removeFavourite,
	search
} from './index.server';
import { COUNTRY } from './types';
import { SettingsBase, ownSettings, setSettings } from '#lib/services/settings/settings.server.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';

// Public like the dashboard itself: anyone at a tablet can pick a station or a favourite.

const id = v.pipe(v.string(), v.maxLength(100));

const code = v.pipe(v.string(), v.toUpperCase(), v.regex(COUNTRY));

/** ISO 3166-1 code; '' for the whole world */
const country = v.union([v.literal(''), code]);

export const getPopular = query(v.object({ connection: id, country }), (p) =>
	service(() => popular(p.connection, p.country))
);

/** The countries the directory has stations of. */
export const getCountries = query(id, (connection) => service(() => countries(connection)));

export const searchStations = query(
	v.object({ connection: id, query: v.pipe(v.string(), v.trim(), v.maxLength(100)) }),
	async (p) => (p.query.length < 2 ? [] : service(() => search(p.connection, p.query)))
);

/** The favourites every tablet shares; a change is told to the others by an event. */
export const getFavourites = query(id, (connection) => favourites(connection));

const Pick = v.object({ connection: id, station: id });

export const favourite = command(
	v.object({ ...Pick.entries, on: v.boolean() }),
	async ({ connection, station, on }) => {
		await service(() =>
			on ? addFavourite(connection, station) : removeFavourite(connection, station)
		);
		await getFavourites(connection)
			.refresh()
			.catch(() => {});
	}
);

/** Tells the directory a station was played. */
export const stationPlayed = command(Pick, ({ connection, station }) =>
	played(connection, station)
);

/** The countries pinned for the popular stations, shared by every tablet. */
export const getRegions = query(id, (connection) => pinnedRegions(connection));

export const pin = command(
	v.object({ connection: id, country: code, on: v.boolean() }),
	async ({ connection, country, on }) => {
		await service(() => pinRegion(connection, country, on));
		await getRegions(connection)
			.refresh()
			.catch(() => {});
	}
);

// ---- settings ----

export const getRadioSettings = query(v.string(), async (id) => {
	const { name, icon } = await ownSettings(id, 'radio');
	return { name, icon };
});

const Settings = v.object(SettingsBase);

/** Tries the directory without saving the settings. */
export const checkRadioSettings = command(async () => {
	requireAdmin();
	return service(checkRadioConnection);
});

/** Adds a radio (no id) or changes one; resolves with its id. */
export const saveRadioSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('radio', { ...s, config: {} });
	if (s.id) void getRadioSettings(s.id).refresh();
	return id;
});
