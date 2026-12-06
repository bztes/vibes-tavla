/**
 * iCalendar (RFC 5545) to the occurrences of a time span: recurring events expanded, with their
 * moved and cancelled occurrences. ical.js parses and expands; times it cannot place (a TZID
 * without its VTIMEZONE, floating times) are placed here with the time zones the runtime knows.
 */
import ICAL from 'ical.js';
import type { CalendarEvent, Reminder } from './types';

export type ParsedEvent = Omit<CalendarEvent, 'calendar'>;

interface ParsedCalendar {
	/** X-WR-CALNAME or NAME of the calendar */
	name?: string;
	/** its color, #rrggbb */
	color?: string;
	events: ParsedEvent[];
}

const DAY = 86_400_000;
/** a recurrence gives up after this many occurrences (a daily one for over 25 years) */
const MAX_STEPS = 10_000;
/** an occurrence moved further than this from its place in the rule is missed */
const MOVED_MS = 31 * DAY;

const zoneFormats = new Map<string, Intl.DateTimeFormat | null>();
/** A formatter for an IANA time zone, null for one the runtime does not know. */
function zoneFormat(zone: string) {
	let f = zoneFormats.get(zone);
	if (f === undefined) {
		try {
			f = new Intl.DateTimeFormat('en-US', {
				timeZone: zone,
				hourCycle: 'h23',
				year: 'numeric',
				month: 'numeric',
				day: 'numeric',
				hour: 'numeric',
				minute: 'numeric',
				second: 'numeric'
			});
		} catch {
			f = null;
		}
		zoneFormats.set(zone, f);
	}
	return f;
}

export const knownZone = (zone: string | undefined): zone is string => !!zone && !!zoneFormat(zone);

/** How far a zone is ahead of UTC at a time, in ms. */
function offsetAt(f: Intl.DateTimeFormat, t: number) {
	const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, Number(x.value)]));
	return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - (t - (t % 1000));
}

/** A wall clock time in an IANA zone as epoch ms. */
function wallTime(t: ICAL.Time, zone: string) {
	const f = zoneFormat(zone) ?? zoneFormat('UTC')!;
	const guess = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
	const first = guess - offsetAt(f, guess);
	// the offset where it lands can differ around a clock change
	const second = guess - offsetAt(f, first);
	return second === first ? first : Math.min(first, second);
}

/** A time as epoch ms: in its own zone, or with its TZID or the calendar's zone if it has none. */
function epoch(t: ICAL.Time, tzid: string | undefined, zone: string) {
	const own = t.zone?.tzid;
	if (own && own !== 'floating') return t.toUnixTime() * 1000;
	return wallTime(t, knownZone(tzid) ? tzid : zone);
}

/** A date as YYYY-MM-DD. */
const dateKey = (t: ICAL.Time) => t.toString().slice(0, 10);

/** #rgb, #rrggbb or #rrggbbaa as #rrggbb; anything else undefined. */
export function hexColor(value: unknown) {
	if (typeof value !== 'string') return undefined;
	const v = value.trim().toLowerCase();
	if (/^#[0-9a-f]{3}$/.test(v)) return `#${[...v.slice(1)].map((c) => c + c).join('')}`;
	if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v)) return v.slice(0, 7);
	return undefined;
}

const textOf = (c: ICAL.Component, name: string, max: number) => {
	const v = c.getFirstPropertyValue(name);
	const s = typeof v === 'string' ? v.trim() : '';
	return s ? s.slice(0, max) : undefined;
};

const tzidOf = (c: ICAL.Component, name: string) => {
	const v = c.getFirstProperty(name)?.getParameter('tzid');
	return typeof v === 'string' ? v : undefined;
};

/** reminders past this many are left out */
const MAX_REMINDERS = 10;
/** alarms that show or sound something; EMAIL goes elsewhere, NONE is Apple's placeholder */
const REMINDING = new Set(['DISPLAY', 'AUDIO']);

/** The reminders (VALARMs) of an event or occurrence. */
function remindersOf(c: ICAL.Component): Reminder[] | undefined {
	const out: Reminder[] = [];
	const seen = new Set<string>();
	for (const alarm of c.getAllSubcomponents('valarm')) {
		const action = String(alarm.getFirstPropertyValue('action') ?? '').toUpperCase();
		if (!REMINDING.has(action)) continue;
		const trigger = alarm.getFirstProperty('trigger');
		const value = trigger?.getFirstValue();
		let r: Reminder;
		if (value instanceof ICAL.Duration) {
			const fromEnd = String(trigger!.getParameter('related') ?? '').toUpperCase() === 'END';
			r = { offset: value.toSeconds() * 1000, ...(fromEnd && { fromEnd: true as const }) };
		} else if (value instanceof ICAL.Time) {
			// a fixed trigger is in UTC
			r = { at: value.toUnixTime() * 1000 };
		} else continue;
		const key = JSON.stringify(r);
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(r);
		if (out.length >= MAX_REMINDERS) break;
	}
	return out.length ? out : undefined;
}

/** The VCALENDARs of a document (usually one). */
function calendarsIn(text: string) {
	const jcal = ICAL.parse(text) as unknown[];
	const list = (typeof jcal[0] === 'string' ? [jcal] : jcal) as unknown[][];
	return list.map((j) => new ICAL.Component(j as never)).filter((c) => c.name === 'vcalendar');
}

/**
 * The events of an iCalendar document that overlap `from` to `to` (epoch ms). `zone` places
 * times without a zone of their own, unless the calendar names one. Throws on what is not
 * iCalendar.
 */
export function expandIcs(
	text: string,
	range: { from: number; to: number },
	zone: string
): ParsedCalendar {
	const out: ParsedCalendar = { events: [] };
	for (const cal of calendarsIn(text)) {
		out.name ??= textOf(cal, 'x-wr-calname', 80) ?? textOf(cal, 'name', 80);
		out.color ??=
			hexColor(cal.getFirstPropertyValue('x-apple-calendar-color')) ??
			hexColor(cal.getFirstPropertyValue('color'));
		const calZone = textOf(cal, 'x-wr-timezone', 80);
		expandCalendar(cal, range, knownZone(calZone) ? calZone : zone, out.events);
	}
	return out;
}

function expandCalendar(
	cal: ICAL.Component,
	{ from, to }: { from: number; to: number },
	zone: string,
	out: ParsedEvent[]
) {
	// the calendar's own zones, only while it is read: everything below is synchronous
	const registered: string[] = [];
	for (const vtz of cal.getAllSubcomponents('vtimezone')) {
		const tzid = vtz.getFirstPropertyValue('tzid');
		if (typeof tzid !== 'string' || ICAL.TimezoneService.has(tzid)) continue;
		ICAL.TimezoneService.register(new ICAL.Timezone(vtz));
		registered.push(tzid);
	}
	try {
		const masters = new Map<string, ICAL.Component>();
		const exceptions = new Map<string, ICAL.Component[]>();
		for (const ve of cal.getAllSubcomponents('vevent')) {
			const uid = String(ve.getFirstPropertyValue('uid') ?? '');
			if (ve.hasProperty('recurrence-id')) {
				const list = exceptions.get(uid);
				if (list) list.push(ve);
				else exceptions.set(uid, [ve]);
			} else masters.set(uid || `#${masters.size}`, ve);
		}

		const emit = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time, key: string) => {
			const c = item.component;
			if (String(c.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return;
			const base = {
				id: `${item.uid}|${key}`,
				title: textOf(c, 'summary', 200) ?? '(No title)',
				location: textOf(c, 'location', 200),
				description: textOf(c, 'description', 1000),
				reminders: remindersOf(c)
			};
			if (start.isDate) {
				let last = end;
				if (!end.isDate || end.compare(start) <= 0) {
					last = start.clone();
					last.adjust(1, 0, 0, 0);
				}
				const [s, e] = [dateKey(start), dateKey(last)];
				// all-day dates are compared as UTC midnights, the span has a day of margin
				if (Date.parse(e) > from - DAY && Date.parse(s) < to + DAY)
					out.push({ ...base, allDay: true, start: s, end: e });
				return;
			}
			const tzid = tzidOf(c, 'dtstart');
			const s = epoch(start, tzid, zone);
			const e = Math.max(s, epoch(end, tzidOf(c, 'dtend') ?? tzid, zone));
			if (e > from && s < to) out.push({ ...base, allDay: false, start: s, end: e });
		};

		for (const [uid, master] of masters) {
			const event = new ICAL.Event(master);
			for (const ex of exceptions.get(uid) ?? []) event.relateException(ex);
			exceptions.delete(uid);
			if (!event.isRecurring()) {
				emit(event, event.startDate, event.endDate, event.startDate.toString());
				continue;
			}
			const it = event.iterator();
			for (let step = 0, next = it.next(); next && step < MAX_STEPS; next = it.next(), step++) {
				// the wall time as if UTC: its zone is far inside the margin
				const at = Date.UTC(
					next.year,
					next.month - 1,
					next.day,
					next.hour,
					next.minute,
					next.second
				);
				if (at > to + MOVED_MS) break;
				if (at < from - MOVED_MS) continue;
				const o = event.getOccurrenceDetails(next);
				emit(o.item, o.startDate, o.endDate, next.toString());
			}
		}
		// moved occurrences whose event is not there (a server can send them alone)
		for (const list of exceptions.values())
			for (const ex of list) {
				const event = new ICAL.Event(ex);
				emit(event, event.startDate, event.endDate, event.recurrenceId.toString());
			}
	} finally {
		for (const tzid of registered) ICAL.TimezoneService.remove(tzid);
	}
}
