import { describe, expect, it } from 'vitest';
import { expandIcs, hexColor } from './ical.server';

const BERLIN = `BEGIN:VTIMEZONE
TZID:Custom/Berlin
BEGIN:STANDARD
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
END:DAYLIGHT
END:VTIMEZONE`;

const ics = (body: string, head = '') =>
	`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:test\r\n${head}${BERLIN}\n${body}\nEND:VCALENDAR\r\n`;

const range = { from: Date.UTC(2026, 10, 1), to: Date.UTC(2027, 1, 1) };
const iso = (t: number | string) => (typeof t === 'number' ? new Date(t).toISOString() : t);

describe('expandIcs', () => {
	it('reads name, color and a timed event in a VTIMEZONE', () => {
		const cal = expandIcs(
			ics(
				`BEGIN:VEVENT
UID:a
DTSTART;TZID=Custom/Berlin:20261201T100000
DTEND;TZID=Custom/Berlin:20261201T113000
SUMMARY:Dentist
LOCATION:Main St 1
END:VEVENT`,
				'X-WR-CALNAME:Family\nX-APPLE-CALENDAR-COLOR:#FF2968FF\n'
			),
			range,
			'UTC'
		);
		expect(cal.name).toBe('Family');
		expect(cal.color).toBe('#ff2968');
		expect(cal.events).toHaveLength(1);
		const [e] = cal.events;
		expect(e).toMatchObject({ title: 'Dentist', location: 'Main St 1', allDay: false });
		expect(iso(e.start)).toBe('2026-12-01T09:00:00.000Z');
		expect(iso(e.end)).toBe('2026-12-01T10:30:00.000Z');
	});

	it('places an IANA TZID without VTIMEZONE, and floating times in the calendar zone', () => {
		const cal = expandIcs(
			ics(
				`BEGIN:VEVENT
UID:a
DTSTART;TZID=America/New_York:20261201T100000
DTEND;TZID=America/New_York:20261201T110000
SUMMARY:NY
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART:20260701T100000
DTEND:20260701T110000
SUMMARY:Floating summer
END:VEVENT`,
				'X-WR-TIMEZONE:Europe/Berlin\n'
			),
			{ from: Date.UTC(2026, 5, 1), to: Date.UTC(2027, 0, 1) },
			'UTC'
		);
		const by = Object.fromEntries(cal.events.map((e) => [e.title, iso(e.start)]));
		expect(by.NY).toBe('2026-12-01T15:00:00.000Z');
		expect(by['Floating summer']).toBe('2026-07-01T08:00:00.000Z');
	});

	it('expands a rule with an excluded, a moved and a cancelled occurrence', () => {
		const cal = expandIcs(
			ics(`BEGIN:VEVENT
UID:w
DTSTART;TZID=Custom/Berlin:20261201T100000
DURATION:PT1H
RRULE:FREQ=WEEKLY;COUNT=5
EXDATE;TZID=Custom/Berlin:20261208T100000
SUMMARY:Weekly
END:VEVENT
BEGIN:VEVENT
UID:w
RECURRENCE-ID;TZID=Custom/Berlin:20261215T100000
DTSTART;TZID=Custom/Berlin:20261215T150000
DTEND;TZID=Custom/Berlin:20261215T160000
SUMMARY:Weekly moved
END:VEVENT
BEGIN:VEVENT
UID:w
RECURRENCE-ID;TZID=Custom/Berlin:20261222T100000
DTSTART;TZID=Custom/Berlin:20261222T100000
DTEND;TZID=Custom/Berlin:20261222T110000
STATUS:CANCELLED
SUMMARY:Weekly
END:VEVENT`),
			range,
			'UTC'
		);
		expect(cal.events.map((e) => [e.title, iso(e.start)])).toEqual([
			['Weekly', '2026-12-01T09:00:00.000Z'],
			['Weekly moved', '2026-12-15T14:00:00.000Z'],
			['Weekly', '2026-12-29T09:00:00.000Z']
		]);
		expect(new Set(cal.events.map((e) => e.id)).size).toBe(3);
	});

	it('keeps all-day events as dates, one day long without an end', () => {
		const cal = expandIcs(
			ics(`BEGIN:VEVENT
UID:x
DTSTART;VALUE=DATE:20261224
DTEND;VALUE=DATE:20261227
SUMMARY:Holidays
END:VEVENT
BEGIN:VEVENT
UID:y
DTSTART;VALUE=DATE:20261231
SUMMARY:New Year's Eve
END:VEVENT
BEGIN:VEVENT
UID:z
DTSTART;VALUE=DATE:19900105
RRULE:FREQ=YEARLY
SUMMARY:Birthday
END:VEVENT`),
			range,
			'UTC'
		);
		expect(cal.events.map((e) => [e.title, e.allDay, e.start, e.end])).toEqual([
			['Holidays', true, '2026-12-24', '2026-12-27'],
			["New Year's Eve", true, '2026-12-31', '2027-01-01'],
			['Birthday', true, '2027-01-05', '2027-01-06']
		]);
	});

	it('leaves out what is outside the span', () => {
		const cal = expandIcs(
			ics(`BEGIN:VEVENT
UID:old
DTSTART:20250101T100000Z
DTEND:20250101T110000Z
SUMMARY:Old
END:VEVENT
BEGIN:VEVENT
UID:d
DTSTART:20200101T080000Z
DTEND:20200101T083000Z
RRULE:FREQ=DAILY;UNTIL=20261103T000000Z
SUMMARY:Daily
END:VEVENT`),
			range,
			'UTC'
		);
		expect(cal.events.map((e) => [e.title, iso(e.start)])).toEqual([
			['Daily', '2026-11-01T08:00:00.000Z'],
			['Daily', '2026-11-02T08:00:00.000Z']
		]);
	});

	it('throws on what is not iCalendar', () => {
		expect(() => expandIcs('<html></html>', range, 'UTC')).toThrow();
	});
});

describe('reminders', () => {
	it('reads display and audio alarms, relative to start or end, and fixed ones', () => {
		const cal = expandIcs(
			ics(`BEGIN:VEVENT
UID:a
DTSTART:20261201T100000Z
DTEND:20261201T110000Z
SUMMARY:Dentist
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT15M
END:VALARM
BEGIN:VALARM
ACTION:AUDIO
TRIGGER;RELATED=END:PT0S
END:VALARM
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER;VALUE=DATE-TIME:20261130T180000Z
END:VALARM
BEGIN:VALARM
ACTION:EMAIL
TRIGGER:-P1D
END:VALARM
BEGIN:VALARM
ACTION:NONE
TRIGGER;VALUE=DATE-TIME:19760401T005545Z
END:VALARM
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT15M
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART:20261202T100000Z
SUMMARY:No alarm
END:VEVENT`),
			range,
			'UTC'
		);
		const by = Object.fromEntries(cal.events.map((e) => [e.title, e]));
		expect(by.Dentist.reminders).toEqual([
			{ offset: -15 * 60_000 },
			{ offset: 0, fromEnd: true },
			{ at: Date.UTC(2026, 10, 30, 18) }
		]);
		expect(by['No alarm'].reminders).toBeUndefined();
	});

	it('gives each occurrence the alarms of its own event', () => {
		const cal = expandIcs(
			ics(`BEGIN:VEVENT
UID:r
DTSTART:20261201T100000Z
DTEND:20261201T110000Z
RRULE:FREQ=DAILY;COUNT=2
SUMMARY:Daily
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT10M
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:r
RECURRENCE-ID:20261202T100000Z
DTSTART:20261202T120000Z
DTEND:20261202T130000Z
SUMMARY:Daily
BEGIN:VALARM
ACTION:DISPLAY
TRIGGER:-PT1H
END:VALARM
END:VEVENT`),
			range,
			'UTC'
		);
		expect(cal.events.map((e) => e.reminders)).toEqual([
			[{ offset: -10 * 60_000 }],
			[{ offset: -60 * 60_000 }]
		]);
	});
});

describe('hexColor', () => {
	it('normalizes hex colors and refuses the rest', () => {
		expect(hexColor('#ABC')).toBe('#aabbcc');
		expect(hexColor('#123456')).toBe('#123456');
		expect(hexColor('#12345678')).toBe('#123456');
		expect(hexColor('red')).toBeUndefined();
		expect(hexColor('url(x)')).toBeUndefined();
	});
});
