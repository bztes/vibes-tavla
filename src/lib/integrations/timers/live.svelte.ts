import { createSubscriber } from 'svelte/reactivity';
import { everySecond } from '#lib/clock.svelte.js';
import { getTimers } from './timers.remote';
import {
	DEFAULT_CONFIG,
	alarmOn,
	alarmRinging,
	lastDue,
	nextDue,
	timerLeft,
	timerRinging,
	type Alarm,
	type Timer,
	type TimersData
} from './types';

/**
 * How far the server's clock is ahead of this tablet's, per answer. Differences under
 * SKEW_MS are the request's own time and ignored, so countdowns do not jump.
 */
const SKEW_MS = 2000;
const offsets = new WeakMap<TimersData, number>();
function offsetOf(data: TimersData | undefined) {
	if (!data) return 0;
	let offset = offsets.get(data);
	if (offset === undefined) {
		offset = data.serverNow - Date.now();
		if (Math.abs(offset) < SKEW_MS) offset = 0;
		offsets.set(data, offset);
	}
	return offset;
}

/** the longest a wake-up for what rings waits, so a changed or sleeping clock catches up */
const MAX_WAKE_MS = 60_000;

export type Ringing =
	{ kind: 'timer'; key: string; timer: Timer } | { kind: 'alarm'; key: string; alarm: Alarm };

/**
 * The timers and alarms of a connection, with the time to the second (on the server's clock)
 * and what rings. Call it in a component's script. The connection's <Services> keeps them fresh.
 */
export function liveTimers(connection: () => string) {
	const query = $derived(getTimers(connection()));
	const data = $derived(query.current);
	const now = $derived.by(() => {
		everySecond();
		return Date.now() + offsetOf(data);
	});
	const ringMs = $derived((data?.ringMinutes ?? DEFAULT_CONFIG.ringMinutes) * 60_000);

	/**
	 * What rings changes only when a timer runs out, an alarm is due or a ring times out, so
	 * `ringing` wakes up then rather than with `now` each second: the <Ringer> reads it always.
	 */
	let wakeAt = Infinity;
	let wake: (() => void) | undefined;
	let wakeTimer: ReturnType<typeof setTimeout> | undefined;
	function schedule() {
		clearTimeout(wakeTimer);
		if (wake && wakeAt < Infinity)
			wakeTimer = setTimeout(wake, Math.min(MAX_WAKE_MS, Math.max(0, wakeAt - Date.now())));
	}
	const woken = createSubscriber((update) => {
		wake = update;
		schedule();
		return () => {
			clearTimeout(wakeTimer);
			wake = undefined;
		};
	});

	/** the timers, the one to ring first first; those that ran out before */
	const timers = $derived(
		[...(data?.timers ?? [])].sort((a, b) => timerLeft(a, now) - timerLeft(b, now))
	);
	const alarms = $derived(
		(data?.alarms ?? []).map((alarm) => ({
			alarm,
			on: alarmOn(alarm, now, ringMs),
			next: nextDue(alarm, now)
		}))
	);
	/** the alarm that rings next */
	const nextAlarm = $derived(
		alarms
			.filter((a) => a.next !== null)
			.sort((a, b) => a.next! - b.next!)
			.at(0)
	);
	const ringing = $derived.by<Ringing[]>(() => {
		woken();
		const at = Date.now() + offsetOf(data);
		const rungTimers: Ringing[] = [];
		const rungAlarms: Ringing[] = [];
		let next = Infinity;
		// the one that ran out first first, as in `timers`
		const byEnd = [...(data?.timers ?? [])].sort((a, b) => (a.endsAt ?? 0) - (b.endsAt ?? 0));
		for (const timer of byEnd) {
			if (timer.endsAt === null) continue;
			if (timerRinging(timer, at, ringMs)) {
				rungTimers.push({ kind: 'timer', key: `t:${timer.id}:${timer.endsAt}`, timer });
				next = Math.min(next, timer.endsAt + ringMs);
			} else if (timer.endsAt > at) next = Math.min(next, timer.endsAt);
		}
		for (const alarm of data?.alarms ?? []) {
			if (alarmRinging(alarm, at, ringMs)) {
				rungAlarms.push({ kind: 'alarm', key: `a:${alarm.id}:${alarm.doneAt}`, alarm });
				next = Math.min(next, lastDue(alarm, at)! + ringMs);
			}
			next = Math.min(next, nextDue(alarm, at) ?? Infinity);
		}
		// back on this tablet's clock
		wakeAt = next - offsetOf(data);
		schedule();
		return [...rungTimers, ...rungAlarms];
	});

	return {
		get query() {
			return query;
		},
		get data() {
			return data;
		},
		get now() {
			return now;
		},
		get timers() {
			return timers;
		},
		get alarms() {
			return alarms;
		},
		get nextAlarm() {
			return nextAlarm;
		},
		get ringing() {
			return ringing;
		}
	};
}
