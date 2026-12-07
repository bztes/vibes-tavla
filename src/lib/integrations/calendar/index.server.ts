/**
 * Calendars from ICS feeds (an address that answers with an iCalendar file) and CalDAV servers
 * (Nextcloud, Radicale, Baïkal, iCloud, Fastmail …). One connection can merge several addresses.
 * A CalDAV address can be a calendar, a collection of calendars, or the server, whose calendars
 * are then found through the user's principal. Occurrences are cached in the connection's
 * state, so all tablets together cause one round of requests per FRESH_MS.
 */
import { createHash } from 'node:crypto';
import type { CalendarData, CalendarEvent, CalendarInfo } from './types';
import { ServiceError, fetchService } from '#lib/server/integrations/http.js';
import { expandIcs, hexColor, knownZone, type ParsedEvent } from './ical.server';
import { cachedState, type Cached } from '#lib/server/integrations/state.js';
import { getSettings } from '#lib/services/settings/settings.server.js';
import { watchService } from '#lib/services/watch/index.server.js';
import { watchReminders } from './reminders.server';

export interface CalendarConfig {
	/** ICS feeds and CalDAV addresses, shown together */
	urls: string[];
	user: string;
	password: string;
}

type Source =
	{ kind: 'ics'; url: string } | { kind: 'caldav'; url: string; name: string; color?: string };

interface CalendarState {
	sources: Cached<Source[]>;
	cache: Cached<CalendarData>;
}

const DAY = 86_400_000;
/** Events are fetched again after this long. */
const FRESH_MS = 5 * 60_000;
/** While a server is unreachable, cached events are shown for this long. */
const STALE_MS = 24 * 60 * 60_000;
/** Which calendars an address has is looked up again after this long. */
const SOURCES_MS = 6 * 60 * 60_000;
/** More events than this (of a busy shared calendar) are cut off. */
const MAX_EVENTS = 3000;

/** colors for calendars that do not bring their own */
const PALETTE = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'];

/** Floating times (no zone of their own) are taken to be in the server's zone. */
const SERVER_ZONE = (() => {
	const tz = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
	return knownZone(tz) ? tz : 'UTC';
})();

/** The addresses of a configuration, webcal:// as https://. */
const addressesOf = (config: CalendarConfig) =>
	config.urls.map((u) => u.replace(/^webcals?:\/\//i, 'https://'));

type Span = { from: number; to: number };

/** From the first of last month to the end of the month three months on, with a week to spare. */
function spanAt(now: number): Span {
	const d = new Date(now);
	const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
	return { from: Date.UTC(y, m - 1, 1) - 8 * DAY, to: Date.UTC(y, m + 4, 1) + 8 * DAY };
}

const host = (url: string) => new URL(url).host;

/** A request with the configuration's login; throws when the server refuses it. */
async function request(
	config: CalendarConfig,
	url: string,
	init: Omit<RequestInit, 'headers'> & { headers: Record<string, string> }
) {
	const headers: Record<string, string> = { 'user-agent': 'vibes-tavla', ...init.headers };
	if (config.user || config.password)
		headers.authorization = `Basic ${Buffer.from(`${config.user}:${config.password}`).toString('base64')}`;
	const res = await fetchService(url, { ...init, headers });
	if (res.status === 401 || res.status === 403)
		throw new ServiceError(`${host(url)} refused the user name or password`, 400);
	return res;
}

// ---- a few elements of WebDAV answers, whatever namespace prefix the server uses ----

const elements = new Map<string, RegExp>();
/** A global pattern, for matchAll only (which leaves its lastIndex alone). */
const element = (name: string) => {
	let re = elements.get(name);
	if (!re)
		elements.set(
			name,
			(re = new RegExp(
				`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>)`,
				'gi'
			))
		);
	return re;
};
const all = (xml: string, name: string) => [...xml.matchAll(element(name))].map((m) => m[1] ?? '');
const first = (xml: string, name: string) => all(xml, name)[0];

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
/** The text of an element: CDATA as is, entities decoded. */
const textOf = (inner = '') =>
	inner
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, s: string) => s.replace(/&/g, '&amp;'))
		.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e: string) =>
			e[0] === '#'
				? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1))
				: (ENTITIES[e.toLowerCase()] ?? m)
		)
		.trim();

/** The address in an href-valued property, resolved against the request's. */
const hrefIn = (xml: string, prop: string, base: string) => {
	const href = textOf(first(first(xml, prop) ?? '', 'href'));
	return href ? new URL(href, base).href : undefined;
};

const PROPFIND = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
	<d:prop>
		<d:resourcetype/><d:displayname/><a:calendar-color/><c:supported-calendar-component-set/>
		<d:current-user-principal/><c:calendar-home-set/>
	</d:prop>
</d:propfind>`;

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
const calendarQuery = ({
	from,
	to
}: {
	from: number;
	to: number;
}) => `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
	<d:prop><c:calendar-data/></d:prop>
	<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">
		<c:time-range start="${stamp(from)}" end="${stamp(to)}"/>
	</c:comp-filter></c:comp-filter></c:filter>
</c:calendar-query>`;

/** A WebDAV request; the <response>s of its multistatus, or null if it answers no WebDAV. */
async function dav(
	config: CalendarConfig,
	method: 'PROPFIND' | 'REPORT',
	url: string,
	depth: 0 | 1,
	body: string
) {
	const res = await request(config, url, {
		method,
		headers: { depth: String(depth), 'content-type': 'application/xml; charset=utf-8' },
		body
	});
	if (res.status !== 207) return null;
	return all(await res.text(), 'response').map((r) => ({
		href: new URL(textOf(first(r, 'href')) || url, url).href,
		xml: r
	}));
}

const isCalendar = (xml: string) => {
	if (first(first(xml, 'resourcetype') ?? '', 'calendar') === undefined) return false;
	// calendars of tasks or journals only have no events
	const comps = first(xml, 'supported-calendar-component-set');
	return !comps?.includes('name=') || /name\s*=\s*["']VEVENT["']/i.test(comps);
};

const calendarSource = (r: { href: string; xml: string }): Source => ({
	kind: 'caldav',
	url: r.href,
	name: textOf(first(r.xml, 'displayname')) || decodeURIComponent(r.href.split('/').at(-2) ?? ''),
	color: hexColor(textOf(first(r.xml, 'calendar-color')))
});

/** The event calendars at a CalDAV address, or null if it is not one. */
async function findCalendars(config: CalendarConfig, url: string): Promise<Source[] | null> {
	const [self] = (await dav(config, 'PROPFIND', url, 0, PROPFIND)) ?? [];
	if (!self) {
		// the root of a server: CalDAV is often only announced at its well-known address
		if (new URL(url).pathname === '/') {
			const wellKnown = new URL('/.well-known/caldav', url).href;
			if ((await dav(config, 'PROPFIND', wellKnown, 0, PROPFIND))?.length)
				return findCalendars(config, wellKnown);
		}
		return null;
	}
	if (isCalendar(self.xml)) return [calendarSource(self)];

	let home = hrefIn(self.xml, 'calendar-home-set', self.href);
	const principal = hrefIn(self.xml, 'current-user-principal', self.href);
	if (!home && principal) {
		const [p] = (await dav(config, 'PROPFIND', principal, 0, PROPFIND)) ?? [];
		if (p) home = hrefIn(p.xml, 'calendar-home-set', p.href);
	}
	const children = (await dav(config, 'PROPFIND', home ?? self.href, 1, PROPFIND)) ?? [];
	const found = children.filter((r) => isCalendar(r.xml)).map(calendarSource);
	if (!found.length)
		throw new ServiceError(`${host(url)} is a CalDAV server, but has no calendars there`, 404);
	return found;
}

/** What the addresses of a configuration are: ICS feeds or CalDAV calendars. */
async function findSources(config: CalendarConfig): Promise<Source[]> {
	const lists = await Promise.all(
		addressesOf(config).map(async (url): Promise<Source[]> => {
			const { pathname, search } = new URL(url);
			if (/\.ics(?:$|\?)/i.test(pathname + search)) return [{ kind: 'ics', url }];
			return (await findCalendars(config, url)) ?? [{ kind: 'ics', url }];
		})
	);
	return lists.flat();
}

async function fetchIcs(config: CalendarConfig, url: string, span: Span) {
	const res = await request(config, url, { headers: { accept: 'text/calendar, */*;q=0.5' } });
	if (!res.ok) throw new ServiceError(`${host(url)} answered ${res.status}`);
	const text = (await res.text()).replace(/^\uFEFF/, '');
	if (!/^\s*BEGIN:VCALENDAR/i.test(text))
		throw new ServiceError(`${host(url)} did not answer with a calendar (ICS) or CalDAV`, 400);
	try {
		return expandIcs(text, span, SERVER_ZONE);
	} catch {
		throw new ServiceError(`The calendar from ${host(url)} could not be read`);
	}
}

async function fetchCalDav(config: CalendarConfig, url: string, span: Span) {
	const responses = await dav(config, 'REPORT', url, 1, calendarQuery(span));
	if (!responses) throw new ServiceError(`${host(url)} did not answer the calendar query`);
	const events: ParsedEvent[] = [];
	for (const r of responses) {
		const data = textOf(first(r.xml, 'calendar-data'));
		if (!data) continue;
		try {
			events.push(...expandIcs(data, span, SERVER_ZONE).events);
		} catch {
			// one broken event does not hide the others
		}
	}
	return events;
}

/** The events of all sources between `from` and `to`. */
async function fetchCalendars(config: CalendarConfig, sources: Source[], span: Span) {
	const parts = await Promise.all(
		sources.map(async (s, i) => {
			const fallback = PALETTE[i % PALETTE.length];
			if (s.kind === 'caldav')
				return {
					info: { name: s.name, color: s.color ?? fallback },
					events: await fetchCalDav(config, s.url, span)
				};
			const cal = await fetchIcs(config, s.url, span);
			return {
				info: { name: cal.name ?? host(s.url), color: cal.color ?? fallback },
				events: cal.events
			};
		})
	);
	const calendars: CalendarInfo[] = parts.map((p) => p.info);
	const events: CalendarEvent[] = parts
		.flatMap((p, calendar) =>
			p.events.map((e) => ({ ...e, id: `${calendar}|${e.id}`, calendar }) as CalendarEvent)
		)
		.sort((a, b) => sortKey(a) - sortKey(b))
		.slice(0, MAX_EVENTS);
	return { calendars, events, ...span, fetchedAt: Date.now() } satisfies CalendarData;
}

const sortKey = (e: CalendarEvent) => (e.allDay ? Date.parse(e.start) : e.start);

/** Changes whenever the configuration does, so its cache is not used for another. */
const configKey = (config: CalendarConfig) =>
	createHash('sha256')
		.update(JSON.stringify([config.urls, config.user, config.password]))
		.digest('hex');

/** The events of a connection, from the cache while it is fresh. */
function calendarFor(id: string, config: CalendarConfig): Promise<CalendarData> {
	const now = Date.now();
	const span = spanAt(now);
	const sourcesKey = configKey(config);
	return cachedState<CalendarData, CalendarState>(
		id,
		`v3|${sourcesKey}|${span.from}`,
		{ fresh: FRESH_MS, stale: STALE_MS },
		async (state) => {
			const known = state.sources;
			if (known?.key === sourcesKey && now - known.at < SOURCES_MS) {
				try {
					return { data: await fetchCalendars(config, known.data, span) };
				} catch {
					// a calendar may have gone: look again which there are
				}
			}
			const sources = await findSources(config);
			return {
				data: await fetchCalendars(config, sources, span),
				patch: { sources: { key: sourcesKey, at: Date.now(), data: sources } }
			};
		}
	);
}

/** The settings' "Check connection" button: finds the calendars and reads them, without caching. */
export async function checkCalendarConnection(config: CalendarConfig) {
	const addresses = addressesOf(config);
	if (!addresses.length) throw new ServiceError('Enter the address of a calendar', 400);
	for (const a of addresses)
		if (!/^https?:\/\/[^\s/]+/i.test(a))
			throw new ServiceError(`“${a}” has to start with https://, http:// or webcal://`, 400);
	const now = Date.now();
	const data = await fetchCalendars(config, await findSources(config), spanAt(now));
	const soon = data.events.filter((e) =>
		e.allDay
			? Date.parse(e.end) > now && Date.parse(e.start) < now + 30 * DAY
			: e.end > now && e.start < now + 30 * DAY
	).length;
	const names = data.calendars.map((c) => c.name).join(', ');
	return `Found ${names}: ${soon} event${soon === 1 ? '' : 's'} in the next 30 days`;
}

export const calendarOf = async (id: string) =>
	calendarFor(id, (await getSettings<CalendarConfig>(id, 'calendar')).config);

// a function, as reminders.server imports this module back
watchService.register('calendar', (id) => watchReminders(id));
