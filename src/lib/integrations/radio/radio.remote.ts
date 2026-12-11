import * as v from 'valibot';
import { command, query } from '$app/server';
import {
	addFavourite,
	checkRadioConnection,
	favourites,
	played,
	popular,
	removeFavourite,
	search
} from './index.server';
import type { RadioConfig } from './types';
import { SettingsBase, ownSettings, setSettings } from '#lib/services/settings/settings.server.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';

// Public like the dashboard itself: anyone at a tablet can pick a station or a favourite.

const id = v.pipe(v.string(), v.maxLength(100));

export const getPopular = query(id, (connection) => service(() => popular(connection)));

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

// ---- settings ----

export const getRadioSettings = query(v.string(), async (id) => {
	const { name, icon, config } = await ownSettings<Partial<RadioConfig>>(id, 'radio');
	return { name, icon, country: config.country ?? '' };
});

const Settings = v.object({
	...SettingsBase,
	country: v.pipe(
		v.string(),
		v.trim(),
		v.toUpperCase(),
		v.regex(/^([A-Z]{2})?$/, 'A country is a code of two letters, e.g. DE or US')
	)
});

const configOf = ({ country }: v.InferOutput<typeof Settings>): RadioConfig => ({ country });

/** Tries the settings without saving them. */
export const checkRadioSettings = command(Settings, async (s) => {
	requireAdmin();
	return service(() => checkRadioConnection(configOf(s)));
});

/** Adds a radio (no id) or changes one; resolves with its id. */
export const saveRadioSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('radio', { ...s, config: configOf(s) });
	if (s.id) {
		void getRadioSettings(s.id).refresh();
		void getPopular(s.id).refresh();
	}
	return id;
});
