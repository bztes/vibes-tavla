/**
 * What the timers integration keeps on the server and sends to the tablets, and when things ring.
 * Times are epoch ms of the server's clock (the tablets correct for theirs, see `live.svelte.ts`);
 * an alarm's time of day is local to the tablet that shows it.
 */

export interface Timer {
	id: string;
	label: string;
	/** as it was set, ms */
	duration: number;
	/** when it rings; null while paused */
	endsAt: number | null;
	/** ms left while paused */
	left: number;
}

export interface Alarm {
	id: string;
	label: string;
	/** HH:MM */
	time: string;
	/** the weekdays it rings on, 0 = Sunday; none: once, the next time it is `time` */
	days: number[];
	enabled: boolean;
	/** when it was switched on or changed: a one-off alarm rings at the first `time` after this */
	armedAt: number;
	/** when it was last stopped or snoozed: what was due until then rings no more */
	doneAt: number;
	/** when a snoozed alarm rings again */
	snoozeUntil: number | null;
}

/** a timer to start again with one tap */
export interface Preset {
	label: string;
	duration: number;
}

export interface TimersConfig {
	snoozeMinutes: number;
	/** how long something rings before it stops by itself */
	ringMinutes: number;
}

export const DEFAULT_CONFIG: TimersConfig = { snoozeMinutes: 5, ringMinutes: 10 };

/** what the connection's state holds */
export interface TimersState {
	timers: Timer[];
	alarms: Alarm[];
	/** the last timers started with a label, newest first */
	recent: Preset[];
}

export type TimersData = TimersState &
	TimersConfig & {
		/** the server's clock when it answered */
		serverNow: number;
	};

export const MAX_TIMERS = 20;
export const MAX_ALARMS = 30;
export const MAX_RECENT = 6;
/** a day less a second: the longest timer */
export const MAX_DURATION = 24 * 3_600_000 - 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** The time `HH:MM` on the local day `offset` days after that of `t`. */
function on(t: number, offset: number, time: string) {
	const d = new Date(t);
	const [h, m] = time.split(':').map(Number);
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset, h, m).getTime();
}

/** When a one-off alarm rings: the first `time` after it was armed. */
function onceAt(a: Alarm) {
	const t = on(a.armedAt, 0, a.time);
	return t > a.armedAt ? t : on(a.armedAt, 1, a.time);
}

/** The weekly times of a repeating alarm, from the day of `t` on (`dir` 1) or back (`dir` -1). */
function* weekly(a: Alarm, t: number, dir: 1 | -1) {
	for (let i = 0; i <= 7; i++) {
		const at = on(t, i * dir, a.time);
		if (a.days.includes(new Date(at).getDay())) yield at;
	}
}

/** When an alarm was last due at or before `now`: its time or its snooze; null if never. */
export function lastDue(a: Alarm, now: number): number | null {
	if (!a.enabled) return null;
	let due: number | null = null;
	if (!a.days.length) {
		const once = onceAt(a);
		if (once <= now) due = once;
	} else {
		for (const at of weekly(a, now, -1))
			if (at <= now) {
				due = at;
				break;
			}
		// what was due before it was switched on does not count
		if (due !== null && due <= a.armedAt) due = null;
	}
	if (a.snoozeUntil !== null && a.snoozeUntil <= now && (due === null || a.snoozeUntil > due))
		due = a.snoozeUntil;
	return due;
}

/** When an alarm rings next after `now`: its time or its snooze; null if it will not. */
export function nextDue(a: Alarm, now: number): number | null {
	if (!a.enabled) return null;
	let due: number | null = null;
	if (!a.days.length) {
		const once = onceAt(a);
		if (once > now) due = once;
	} else {
		for (const at of weekly(a, now, 1))
			if (at > now) {
				due = at;
				break;
			}
	}
	if (a.snoozeUntil !== null && a.snoozeUntil > now && (due === null || a.snoozeUntil < due))
		due = a.snoozeUntil;
	return due;
}

/** Whether an alarm rings at `now`: it was due less than `ringMs` ago and nobody stopped it. */
export function alarmRinging(a: Alarm, now: number, ringMs: number) {
	const due = lastDue(a, now);
	return due !== null && due > a.doneAt && now - due < ringMs;
}

/** Whether an alarm is on: switched on and still to ring (a one-off alarm that rang is off). */
export const alarmOn = (a: Alarm, now: number, ringMs: number) =>
	a.enabled && (a.days.length > 0 || nextDue(a, now) !== null || alarmRinging(a, now, ringMs));

/** ms until a timer rings; negative once it has. */
export const timerLeft = (t: Timer, now: number) => (t.endsAt === null ? t.left : t.endsAt - now);

/** Whether a timer rings at `now`: it ran out less than `ringMs` ago. */
export const timerRinging = (t: Timer, now: number, ringMs: number) =>
	t.endsAt !== null && t.endsAt <= now && now - t.endsAt < ringMs;

/** e.g. "Tea", "5 min · paused": what a timer is, in a list. */
export const timerCaption = (t: Timer) =>
	`${t.label || durationLabel(t.duration)}${t.endsAt === null ? ' · paused' : ''}`;

/** e.g. "4:59", "1:04:59": what is left, rounded up to the second. */
export function clockLabel(ms: number) {
	const s = Math.ceil(Math.max(0, ms) / 1000);
	const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60];
	return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** e.g. "5 min", "1 h 30 min", "45 s", "2 min 30 s". */
export function durationLabel(ms: number) {
	const s = Math.round(ms / 1000);
	const [h, m, sec] = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60];
	const parts = [h && `${h} h`, m && `${m} min`, sec && `${sec} s`].filter(Boolean);
	return parts.join(' ') || '0 s';
}

/** e.g. "in 7 h 12 min", "in 3 min", "in less than a minute". */
export function untilLabel(ms: number) {
	const min = Math.ceil(ms / 60_000);
	if (min <= 1) return 'in less than a minute';
	const [h, m] = [Math.floor(min / 60), min % 60];
	return `in ${[h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')}`;
}

const weekdayFormat = new Intl.DateTimeFormat([], { weekday: 'short' });

/** The weekdays in the order of the tablet's locale, with their short names. */
export function weekdays(firstDay: number) {
	return Array.from({ length: 7 }, (_, i) => {
		const day = (i + firstDay) % 7;
		// 2023-01-01 was a Sunday
		return { day, label: weekdayFormat.format(new Date(2023, 0, 1 + day)) };
	});
}

/** e.g. "Once", "Every day", "Weekdays", "Weekends", "Mon, Wed, Fri". */
export function daysLabel(days: number[], firstDay: number) {
	const set = new Set(days);
	if (!set.size) return 'Once';
	if (set.size === 7) return 'Every day';
	if (set.size === 5 && !set.has(0) && !set.has(6)) return 'Weekdays';
	if (set.size === 2 && set.has(0) && set.has(6)) return 'Weekends';
	return weekdays(firstDay)
		.filter((d) => set.has(d.day))
		.map((d) => d.label)
		.join(', ');
}
