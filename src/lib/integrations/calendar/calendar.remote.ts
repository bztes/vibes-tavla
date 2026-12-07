import * as v from 'valibot';
import { command, query } from '$app/server';
import { calendarOf, checkCalendarConnection, type CalendarConfig } from './index.server';
import { service } from '#lib/server/integrations/http.js';
import {
	SettingsBase,
	ownSettings,
	setSettings,
	keepSecret
} from '#lib/services/settings/settings.server.js';
import { text } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';

/** The events of the months around now; the server fetches them at most every five minutes. */
export const getCalendar = query(v.string(), async (connection) =>
	service(() => calendarOf(connection))
);

// ---- settings ----

/** The settings for the form; the password stays here. */
export const getCalendarSettings = query(v.string(), async (id) => {
	const { name, icon, config } = await ownSettings<CalendarConfig>(id, 'calendar');
	return { name, icon, urls: config.urls, user: config.user, passwordSet: !!config.password };
});

const Settings = v.object({
	...SettingsBase,
	urls: v.pipe(
		v.array(v.pipe(text(2000), v.nonEmpty('Enter the address of a calendar'))),
		v.minLength(1, 'Enter the address of a calendar'),
		v.maxLength(50, 'Up to 50 calendars')
	),
	user: text(200),
	/** empty keeps the stored one */
	password: text(500)
});

async function configOf({ id, urls, user, password }: v.InferOutput<typeof Settings>) {
	return {
		urls,
		user,
		password: await keepSecret<CalendarConfig>(id, 'calendar', 'password', password)
	} satisfies CalendarConfig;
}

/** Tries the settings without saving them. */
export const checkCalendarSettings = command(Settings, async (s) => {
	requireAdmin();
	const config = await configOf(s);
	return service(() => checkCalendarConnection(config));
});

/** Adds a calendar (no id) or changes one; resolves with its id. */
export const saveCalendarSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('calendar', { ...s, config: await configOf(s) });
	if (s.id) void getCalendarSettings(s.id).refresh();
	return id;
});
