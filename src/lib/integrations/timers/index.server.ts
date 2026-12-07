/**
 * Timers and alarms, kept in the connection's state so every tablet shows and rings the same ones.
 * The server only stores them; when something rings is worked out on the tablets (`./types`).
 */
import { randomUUID } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { getSettings } from '#lib/services/settings/settings.server.js';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { publish } from '#lib/server/events.js';
import {
	MAX_ALARMS,
	MAX_DURATION,
	MAX_RECENT,
	MAX_TIMERS,
	DEFAULT_CONFIG,
	type TimersConfig,
	type TimersData,
	type TimersState
} from './types';

const newId = () => randomUUID().slice(0, 8);

export const configOf = async (id: string): Promise<TimersConfig> => ({
	...DEFAULT_CONFIG,
	...(await getSettings<Partial<TimersConfig>>(id, 'timers')).config
});

/** Fills in the lists a new connection's state does not have yet. */
const withLists = (s: Partial<TimersState>) =>
	Object.assign(s, { timers: s.timers ?? [], alarms: s.alarms ?? [], recent: s.recent ?? [] });

export async function timersOf(id: string): Promise<TimersData> {
	const [config, state] = await Promise.all([configOf(id), readState<TimersState>(id)]);
	return { ...withLists(state), ...config, serverNow: Date.now() };
}

/**
 * Changes the state of a timers connection, and tells the tablets; 404 if it is gone or of
 * another integration.
 */
async function change<R>(id: string, edit: (s: TimersState) => R): Promise<R> {
	await getSettings(id, 'timers');
	const result = await updateState<TimersState, R>(id, (s) => edit(withLists(s)));
	publish(id);
	return result;
}

function find<T extends { id: string }>(list: T[], id: string, what: string) {
	const item = list.find((i) => i.id === id);
	if (!item) error(404, `This ${what} no longer exists`);
	return item;
}

export const startTimer = (id: string, label: string, duration: number) =>
	change(id, (s) => {
		if (s.timers.length >= MAX_TIMERS) error(400, `At most ${MAX_TIMERS} timers at a time`);
		s.timers.push({ id: newId(), label, duration, endsAt: Date.now() + duration, left: 0 });
		if (label) {
			s.recent = [
				{ label, duration },
				...s.recent.filter((r) => r.label.toLowerCase() !== label.toLowerCase())
			].slice(0, MAX_RECENT);
		}
	});

type TimerAction = 'pause' | 'resume' | 'restart' | 'cancel' | { add: number };

export const actOnTimer = (id: string, timer: string, action: TimerAction) =>
	change(id, (s) => {
		const t = find(s.timers, timer, 'timer');
		const now = Date.now();
		if (action === 'cancel') s.timers = s.timers.filter((x) => x !== t);
		else if (action === 'restart') Object.assign(t, { endsAt: now + t.duration, left: 0 });
		else if (action === 'pause' && t.endsAt !== null)
			Object.assign(t, { left: Math.max(0, t.endsAt - now), endsAt: null });
		else if (action === 'resume' && t.endsAt === null)
			Object.assign(t, { endsAt: now + t.left, left: 0 });
		else if (typeof action === 'object') {
			// one that has run out starts again from now
			if (t.endsAt === null) t.left = Math.min(MAX_DURATION, t.left + action.add);
			else t.endsAt = Math.min(now + MAX_DURATION, Math.max(t.endsAt, now) + action.add);
		}
	});

export const forgetPreset = (id: string, label: string) =>
	change(id, (s) => {
		s.recent = s.recent.filter((r) => r.label !== label);
	});

interface AlarmInput {
	label: string;
	time: string;
	days: number[];
	enabled: boolean;
}

/**
 * Adds an alarm (no `alarm`) or changes one. Saved switched on, it is armed anew: it rings
 * next at its time, and what rings or is snoozed now stops.
 */
export const saveAlarm = (id: string, alarm: string | undefined, input: AlarmInput) =>
	change(id, (s) => {
		const now = Date.now();
		const days = [...new Set(input.days)].sort();
		const armed = { armedAt: now, doneAt: now, snoozeUntil: null };
		if (alarm) {
			const a = find(s.alarms, alarm, 'alarm');
			Object.assign(a, { ...input, days }, input.enabled ? armed : { snoozeUntil: null });
		} else {
			if (s.alarms.length >= MAX_ALARMS) error(400, `At most ${MAX_ALARMS} alarms`);
			s.alarms.push({ id: newId(), ...input, days, ...armed });
		}
		s.alarms.sort((a, b) => a.time.localeCompare(b.time));
	});

export const deleteAlarm = (id: string, alarm: string) =>
	change(id, (s) => {
		s.alarms = s.alarms.filter((a) => a.id !== alarm);
	});

/** Stops a ringing alarm; a one-off one is then off. */
export const stopAlarm = (id: string, alarm: string) =>
	change(id, (s) => {
		const a = find(s.alarms, alarm, 'alarm');
		a.doneAt = Date.now();
		a.snoozeUntil = null;
		if (!a.days.length) a.enabled = false;
	});

export async function snoozeAlarm(id: string, alarm: string) {
	const { snoozeMinutes } = await configOf(id);
	return change(id, (s) => {
		const a = find(s.alarms, alarm, 'alarm');
		const now = Date.now();
		a.doneAt = now;
		a.snoozeUntil = now + snoozeMinutes * 60_000;
	});
}
