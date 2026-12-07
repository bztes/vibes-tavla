import * as v from 'valibot';
import { command, query } from '$app/server';
import {
	actOnTimer,
	configOf,
	deleteAlarm,
	forgetPreset,
	saveAlarm,
	snoozeAlarm,
	startTimer,
	stopAlarm,
	timersOf
} from './index.server';
import { MAX_DURATION, type TimersConfig } from './types';
import { SettingsBase, ownSettings, setSettings } from '#lib/services/settings/settings.server.js';
import { text } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';
import { publish } from '#lib/server/events.js';

// Public like the dashboard itself: anyone at a tablet can set a timer.

/** The timers and alarms, with the server's clock. */
export const getTimers = query(v.string(), (id) => timersOf(id));

/**
 * Every change answers with the fresh state (single-flight), so the tablet that made it sees it
 * at once; the others learn of it by an event (see `change`).
 */
const refreshed = (id: string) =>
	getTimers(id)
		.refresh()
		.catch(() => {});

const label = text(40);
const duration = v.pipe(v.number(), v.integer(), v.minValue(1000), v.maxValue(MAX_DURATION));

export const addTimer = command(
	v.object({ id: v.string(), label, duration }),
	async ({ id, label, duration }) => {
		await startTimer(id, label, duration);
		await refreshed(id);
	}
);

export const timerAct = command(
	v.object({
		id: v.string(),
		timer: v.string(),
		action: v.union([
			v.picklist(['pause', 'resume', 'restart', 'cancel']),
			v.object({ add: duration })
		])
	}),
	async ({ id, timer, action }) => {
		await actOnTimer(id, timer, action);
		await refreshed(id);
	}
);

export const removePreset = command(
	v.object({ id: v.string(), label: v.string() }),
	async ({ id, label }) => {
		await forgetPreset(id, label);
		await refreshed(id);
	}
);

export const putAlarm = command(
	v.object({
		id: v.string(),
		alarm: v.optional(v.string()),
		label,
		time: v.pipe(v.string(), v.regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time')),
		days: v.pipe(
			v.array(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(6))),
			v.maxLength(7)
		),
		enabled: v.boolean()
	}),
	async ({ id, alarm, ...input }) => {
		await saveAlarm(id, alarm, input);
		await refreshed(id);
	}
);

export const alarmAct = command(
	v.object({ id: v.string(), alarm: v.string(), action: v.picklist(['stop', 'snooze', 'delete']) }),
	async ({ id, alarm, action }) => {
		await { stop: stopAlarm, snooze: snoozeAlarm, delete: deleteAlarm }[action](id, alarm);
		await refreshed(id);
	}
);

// ---- settings ----

export const getTimersSettings = query(v.string(), async (id) => {
	const { name, icon } = await ownSettings(id, 'timers');
	return { name, icon, ...(await configOf(id)) };
});

const minutes = (max: number) => v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(max));

const Settings = v.object({
	...SettingsBase,
	snoozeMinutes: minutes(60),
	ringMinutes: minutes(60)
});

/** Adds a timers connection (no id) or changes one; resolves with its id. */
export const saveTimersSettings = command(
	Settings,
	async ({ snoozeMinutes, ringMinutes, ...s }) => {
		requireAdmin();
		const config: TimersConfig = { snoozeMinutes, ringMinutes };
		const id = await setSettings('timers', { ...s, config });
		if (s.id) {
			void getTimersSettings(s.id).refresh();
			// the ring and snooze minutes are in the timers the tablets have
			publish(s.id);
		}
		return id;
	}
);
