import { timeLabel } from '#lib/clock.svelte.js';

/**
 * What the calendar integration sends to the tablets. Timed events are epoch milliseconds,
 * all-day events local dates (YYYY-MM-DD), so they fall on the same day in every time zone.
 */

export interface CalendarInfo {
	name: string;
	/** #rrggbb */
	color: string;
}

/**
 * When to remind of an event (VALARM): `offset` ms after its start, or its end with `fromEnd`
 * (negative: before), or at a fixed time.
 */
export type Reminder = { offset: number; fromEnd?: true } | { at: number };

interface EventBase {
	/** the calendar, the UID and the occurrence */
	id: string;
	/** index into `CalendarData.calendars` */
	calendar: number;
	title: string;
	location?: string;
	description?: string;
	reminders?: Reminder[];
}

export interface TimedEvent extends EventBase {
	allDay: false;
	start: number;
	end: number;
}

export interface AllDayEvent extends EventBase {
	allDay: true;
	/** first day */
	start: string;
	/** the day after the last one */
	end: string;
}

export type CalendarEvent = TimedEvent | AllDayEvent;

export interface CalendarData {
	calendars: CalendarInfo[];
	/** every occurrence between `from` and `to`, recurring events expanded */
	events: CalendarEvent[];
	/** the time span the events cover, epoch ms */
	from: number;
	to: number;
	/** when the dashboard server got them */
	fetchedAt: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The local date of a time, as YYYY-MM-DD. */
export const dayKey = (t: number | Date) => {
	const d = new Date(t);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Local midnight of a YYYY-MM-DD date. */
export const dayStart = (key: string) => {
	const [y, m, d] = key.split('-').map(Number);
	return new Date(y, m - 1, d).getTime();
};

/** The date `n` days after a YYYY-MM-DD date. */
export const addDays = (key: string, n: number) => {
	const [y, m, d] = key.split('-').map(Number);
	return dayKey(new Date(y, m - 1, d + n));
};

/** The first day of the month `n` months after that of a YYYY-MM-DD date. */
export const addMonths = (key: string, n: number) => {
	const [y, m] = key.split('-').map(Number);
	return dayKey(new Date(y, m - 1 + n, 1));
};

/** The first day of the month of a YYYY-MM-DD date. */
export const monthStart = (key: string) => `${key.slice(0, 7)}-01`;

/** The local days an event falls on, as YYYY-MM-DD. */
export function daysOf(e: CalendarEvent): string[] {
	const first = e.allDay ? e.start : dayKey(e.start);
	// a timed event that ends at midnight does not reach into the next day
	const last = e.allDay ? addDays(e.end, -1) : dayKey(Math.max(e.start, e.end - 1));
	const days = [first];
	for (let d = first; d < last && days.length < 366;) days.push((d = addDays(d, 1)));
	return days;
}

/** Ordered for a day: all-day events first, then by start, longer ones first. */
function compareEvents(a: CalendarEvent, b: CalendarEvent) {
	if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
	if (a.start !== b.start) return a.start < b.start ? -1 : 1;
	if (a.end !== b.end) return a.end > b.end ? -1 : 1;
	return a.title.localeCompare(b.title);
}

/** The events of each local day, ordered. */
export function byDay(events: CalendarEvent[]) {
	const days = new Map<string, CalendarEvent[]>();
	for (const e of events)
		for (const d of daysOf(e)) {
			const list = days.get(d);
			if (list) list.push(e);
			else days.set(d, [e]);
		}
	for (const list of days.values()) list.sort(compareEvents);
	return days;
}

/** Whether an event is not over at a time. */
export const notOver = (e: CalendarEvent, now: number) =>
	e.allDay ? dayStart(e.end) > now : e.end > now;

/** When an event starts and ends, as epoch ms; all-day events at local midnight. */
const spanOf = (e: CalendarEvent) =>
	e.allDay ? { start: dayStart(e.start), end: dayStart(e.end) } : { start: e.start, end: e.end };

/** The times an event reminds of itself, as epoch ms. */
export function reminderTimes(e: CalendarEvent): number[] {
	if (!e.reminders) return [];
	const { start, end } = spanOf(e);
	return e.reminders.map((r) => ('at' in r ? r.at : (r.fromEnd ? end : start) + r.offset));
}

/** Whether a timed event is under way at a time. */
export const isNow = (e: CalendarEvent, now: number) => !e.allDay && e.start <= now && e.end > now;

/** e.g. "09:00 – 10:30", seen from one day: what began before it or ends after it says so. */
export function spanLabel(e: CalendarEvent, day: string) {
	if (e.allDay) {
		const days = daysOf(e);
		return days.length > 1 ? `Day ${days.indexOf(day) + 1} of ${days.length}` : 'All day';
	}
	const starts = dayKey(e.start) === day;
	const ends = dayKey(Math.max(e.start, e.end - 1)) === day;
	if (!starts && !ends) return 'All day';
	if (!starts) return `until ${timeLabel(e.end)}`;
	if (!ends || e.end === e.start) return timeLabel(e.start);
	return `${timeLabel(e.start)} – ${timeLabel(e.end)}`;
}

/** "Today", "Tomorrow", or e.g. "Fri 12 Dec". */
export function relativeDay(day: string, today: string, opts?: Intl.DateTimeFormatOptions) {
	if (day === today) return 'Today';
	if (day === addDays(today, 1)) return 'Tomorrow';
	return new Date(dayStart(day)).toLocaleDateString(
		[],
		opts ?? { weekday: 'short', day: 'numeric', month: 'short' }
	);
}
