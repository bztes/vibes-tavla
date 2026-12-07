import { describe, expect, it } from 'vitest';
import { LATE_MS, dueBetween, remindersOf } from './reminders';
import type { CalendarEvent } from './types';

const MIN = 60_000;
const T = Date.UTC(2026, 11, 1, 10);

const timed: CalendarEvent = {
	id: '0|a|1',
	calendar: 0,
	title: 'Dentist',
	allDay: false,
	start: T,
	end: T + 60 * MIN,
	reminders: [{ offset: -15 * MIN }, { offset: 0, fromEnd: true }, { at: T - 15 * MIN }]
};

describe('remindersOf', () => {
	it('places reminders by start, end or a fixed time, once each, by time', () => {
		const list = remindersOf([timed]);
		expect(list.map((r) => r.at)).toEqual([T - 15 * MIN, T + 60 * MIN]);
		expect(list[0].key).toBe(`0|a|1|${T - 15 * MIN}`);
	});

	it('places all-day reminders from local midnight', () => {
		const [r] = remindersOf([
			{
				id: 'd',
				calendar: 0,
				title: 'Birthday',
				allDay: true,
				start: '2026-12-01',
				end: '2026-12-02',
				reminders: [{ offset: -6 * 60 * MIN }]
			}
		]);
		expect(r.at).toBe(new Date(2026, 11, 1).getTime() - 6 * 60 * MIN);
	});
});

describe('dueBetween', () => {
	const list = remindersOf([timed]);
	const due = (since: number, now: number) => dueBetween(list, since, now).map((r) => r.at);

	it('is due once its time came since the last look', () => {
		expect(due(T - 20 * MIN, T - 16 * MIN)).toEqual([]);
		expect(due(T - 16 * MIN, T - 15 * MIN)).toEqual([T - 15 * MIN]);
		// the next look does not bring it again
		expect(due(T - 15 * MIN, T - 14 * MIN)).toEqual([]);
	});

	it('catches up on what was missed, unless it is too late', () => {
		expect(due(T - 60 * MIN, T - 15 * MIN + LATE_MS - 1)).toEqual([T - 15 * MIN]);
		expect(due(T - 60 * MIN, T - 15 * MIN + LATE_MS)).toEqual([]);
	});

	it('reminds at the end of an event', () => {
		expect(due(T + 59 * MIN, T + 60 * MIN)).toEqual([T + 60 * MIN]);
	});
});
