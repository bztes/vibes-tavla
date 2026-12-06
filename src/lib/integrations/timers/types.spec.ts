import { describe, expect, it } from 'vitest';
import {
	alarmOn,
	alarmRinging,
	clockLabel,
	daysLabel,
	durationLabel,
	lastDue,
	nextDue,
	timerLeft,
	timerRinging,
	type Alarm
} from './types';

/** local time on a day of December 2026 (the 7th is a Monday) */
const at = (day: number, h: number, m = 0, s = 0) => new Date(2026, 11, day, h, m, s).getTime();
const MIN = 60_000;
const RING = 10 * MIN;

const alarm = (patch: Partial<Alarm> = {}): Alarm => ({
	id: 'a',
	label: '',
	time: '07:00',
	days: [],
	enabled: true,
	armedAt: at(6, 22),
	doneAt: at(6, 22),
	snoozeUntil: null,
	...patch
});

describe('one-off alarms', () => {
	it('ring at the first time after they were armed', () => {
		const a = alarm();
		expect(nextDue(a, at(6, 23))).toBe(at(7, 7));
		expect(alarmRinging(a, at(7, 6, 59), RING)).toBe(false);
		expect(alarmRinging(a, at(7, 7), RING)).toBe(true);
		expect(alarmRinging(a, at(7, 7, 9), RING)).toBe(true);
		expect(alarmRinging(a, at(7, 7, 10), RING)).toBe(false);
	});

	it('armed after the time of day ring the next day', () => {
		const a = alarm({ armedAt: at(7, 7, 30), doneAt: at(7, 7, 30) });
		expect(lastDue(a, at(7, 8))).toBeNull();
		expect(nextDue(a, at(7, 8))).toBe(at(8, 7));
	});

	it('are off once they rang', () => {
		const a = alarm();
		expect(alarmOn(a, at(7, 6), RING)).toBe(true);
		expect(alarmOn(a, at(7, 7, 5), RING)).toBe(true);
		expect(alarmOn(a, at(7, 7, 30), RING)).toBe(false);
	});

	it('stop ringing once stopped', () => {
		const a = alarm({ doneAt: at(7, 7, 1) });
		expect(alarmRinging(a, at(7, 7, 2), RING)).toBe(false);
	});
});

describe('repeating alarms', () => {
	const weekdays = alarm({ days: [1, 2, 3, 4, 5] });

	it('ring on their days only', () => {
		// Saturday 12th, Sunday 13th: next is Monday 14th
		expect(nextDue(weekdays, at(11, 8))).toBe(at(14, 7));
		expect(alarmRinging(weekdays, at(12, 7, 1), RING)).toBe(false);
		expect(alarmRinging(weekdays, at(14, 7, 1), RING)).toBe(true);
	});

	it('do not ring for a time before they were switched on', () => {
		const a = alarm({ days: [1], armedAt: at(7, 7, 2), doneAt: at(7, 7, 2) });
		expect(alarmRinging(a, at(7, 7, 3), RING)).toBe(false);
		expect(nextDue(a, at(7, 7, 3))).toBe(at(14, 7));
	});

	it('stay on', () => {
		expect(alarmOn(weekdays, at(8, 12), RING)).toBe(true);
	});
});

describe('snoozing', () => {
	it('rings again at the snooze, then is done', () => {
		const a = alarm({ doneAt: at(7, 7, 1), snoozeUntil: at(7, 7, 10) });
		expect(alarmRinging(a, at(7, 7, 5), RING)).toBe(false);
		expect(nextDue(a, at(7, 7, 5))).toBe(at(7, 7, 10));
		expect(alarmOn(a, at(7, 7, 5), RING)).toBe(true);
		expect(alarmRinging(a, at(7, 7, 10), RING)).toBe(true);
	});

	it('a switched off alarm does not ring', () => {
		const a = alarm({ enabled: false });
		expect(alarmRinging(a, at(7, 7), RING)).toBe(false);
		expect(nextDue(a, at(7, 6))).toBeNull();
	});
});

describe('timers', () => {
	const t = { id: 't', label: '', duration: 5 * MIN, endsAt: at(7, 12, 5), left: 0 };

	it('count down and ring', () => {
		expect(timerLeft(t, at(7, 12))).toBe(5 * MIN);
		expect(timerRinging(t, at(7, 12, 4), RING)).toBe(false);
		expect(timerRinging(t, at(7, 12, 5), RING)).toBe(true);
		expect(timerRinging(t, at(7, 12, 15), RING)).toBe(false);
	});

	it('paused keep what is left', () => {
		const p = { ...t, endsAt: null, left: 90_000 };
		expect(timerLeft(p, at(8, 0))).toBe(90_000);
		expect(timerRinging(p, at(8, 0), RING)).toBe(false);
	});
});

describe('labels', () => {
	it('show time left rounded up', () => {
		expect(clockLabel(299_001)).toBe('5:00');
		expect(clockLabel(3_725_000)).toBe('1:02:05');
		expect(clockLabel(-5000)).toBe('0:00');
	});

	it('name durations', () => {
		expect(durationLabel(5 * MIN)).toBe('5 min');
		expect(durationLabel(90 * MIN + 30_000)).toBe('1 h 30 min 30 s');
	});

	it('name days', () => {
		expect(daysLabel([], 1)).toBe('Once');
		expect(daysLabel([1, 2, 3, 4, 5], 1)).toBe('Weekdays');
		expect(daysLabel([0, 6], 1)).toBe('Weekends');
		expect(daysLabel([0, 1, 2, 3, 4, 5, 6], 1)).toBe('Every day');
	});
});
