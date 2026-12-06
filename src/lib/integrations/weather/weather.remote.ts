import * as v from 'valibot';
import { command, query } from '$app/server';
import { checkWeatherConnection, weatherOf, type WeatherConfig } from './index.server';
import { SettingsBase, getSettings, setSettings } from '#lib/server/integrations/settings.js';
import { text } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';

/** Current weather and forecast; the server fetches it at most once an hour. */
export const getWeather = query(v.string(), async (connection) =>
	service(() => weatherOf(connection))
);

// ---- settings ----

/** The settings for the form. */
export const getWeatherSettings = query(v.string(), async (id) => {
	requireAdmin();
	const { name, icon, config } = await getSettings<WeatherConfig>(id, 'weather');
	return { name, icon, location: config.location, units: config.units };
});

const Settings = v.object({
	...SettingsBase,
	location: v.pipe(text(200), v.nonEmpty('Enter a place')),
	units: v.picklist(['metric', 'imperial'], 'Pick the units')
});

const configOf = ({ location, units }: v.InferOutput<typeof Settings>): WeatherConfig => ({
	location,
	units
});

/** Tries the settings without saving them. */
export const checkWeatherSettings = command(Settings, async (s) => {
	requireAdmin();
	return service(() => checkWeatherConnection(configOf(s)));
});

/** Adds a place (no id) or changes one; resolves with its id. */
export const saveWeatherSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('weather', { ...s, config: configOf(s) });
	if (s.id) void getWeatherSettings(s.id).refresh();
	return id;
});
