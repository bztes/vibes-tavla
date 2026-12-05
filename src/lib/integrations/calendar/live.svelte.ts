import { getCalendar } from '#lib/remote/calendar.remote.js';
import { clock } from '#lib/clock.svelte.js';
import { poll } from '../poll.svelte.js';
import { addDays, byDay, dayKey, notOver, type CalendarData, type CalendarEvent } from './types';

/** The server fetches at most every five minutes; this picks up what it got. */
const POLL_MS = 5 * 60_000;
/** how far ahead the next event is looked for */
const AHEAD_DAYS = 30;

/** The events by day, once per answer: the tile, glance and view share the query's data. */
const daysOf = new WeakMap<CalendarData, Map<string, CalendarEvent[]>>();
function daysIn(data: CalendarData | undefined) {
	if (!data) return new Map<string, CalendarEvent[]>();
	let days = daysOf.get(data);
	if (!days) daysOf.set(data, (days = byDay(data.events)));
	return days;
}

/**
 * The events of an integration, kept fresh, by day, and what is left of today.
 * Call it in a component's script.
 */
export function liveCalendar(integration: () => string) {
	const calendar = $derived(getCalendar(integration()));
	poll(() => calendar, POLL_MS);

	const data = $derived(calendar.current);
	const days = $derived(daysIn(data));
	const now = $derived(clock.now);
	const today = $derived(dayKey(now));
	const todays = $derived(days.get(today) ?? []);
	/** today's events not over yet */
	const rest = $derived(todays.filter((e) => notOver(e, now)));
	/** the first day after today with events, and its first */
	const later = $derived.by(() => {
		for (let i = 1, d = addDays(today, 1); i <= AHEAD_DAYS; i++, d = addDays(d, 1)) {
			const event = days.get(d)?.[0];
			if (event) return { day: d, event };
		}
		return undefined;
	});

	return {
		/** a calendar's color, by its index */
		color: (calendar: number) => data?.calendars[calendar]?.color,
		get query() {
			return calendar;
		},
		get data() {
			return data;
		},
		get days() {
			return days;
		},
		get now() {
			return now;
		},
		get today() {
			return today;
		},
		get todays() {
			return todays;
		},
		get rest() {
			return rest;
		},
		get later() {
			return later;
		}
	};
}
