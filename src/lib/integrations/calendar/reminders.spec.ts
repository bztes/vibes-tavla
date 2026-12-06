import { describe, expect, it } from 'vitest';
import { LATE_MS, dueAt, remindersOf } from './reminders';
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

describe('dueAt', () => {
	const list = remindersOf([timed]);

	it('is due from its time until it is too late, and says when the next one is', () => {
		expect(dueAt(list, T - 16 * MIN)).toEqual({ due: [], next: T - 15 * MIN });
		expect(dueAt(list, T - 15 * MIN).due.map((r) => r.at)).toEqual([T - 15 * MIN]);
		expect(dueAt(list, T - 15 * MIN + LATE_MS).due).toEqual([]);
	});

	it('reminds at the end of an event', () => {
		expect(dueAt(list, T + 60 * MIN).due.map((r) => r.at)).toEqual([T + 60 * MIN]);
		expect(dueAt(list, T + 60 * MIN).next).toBe(Infinity);
	});
});
