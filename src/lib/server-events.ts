/**
 * What the server tells the tablets has changed (`/events`, see `#lib/server/events.ts`). One
 * stream serves the whole page, open while anything listens, and names the topics listened to: the
 * server runs their watchers meanwhile. After the stream was lost, every listener is called once,
 * as an event may have been missed meanwhile; so no listener needs to poll.
 *
 * ```ts
 * $effect(() => refreshOn('notifications', () => query));
 * ```
 */

/**
 * What changed: `notifications`, the open notifications; a connection's id, what the connection
 * shares between the tablets (as Immich's pinned albums); an integration's own topics, which it
 * starts with its id
 */
export type Topic = 'notifications' | (string & {});

/** The server sends a ping every 25 s: none for this long, the stream is dead without knowing it. */
const SILENT_MS = 60_000;
/** topics asked for together are one new stream: a page that opens, one request */
const GATHER_MS = 50;

const listeners = new Map<Topic, Set<() => void>>();
let source: EventSource | null = null;
/** the topics `source` was opened for */
let sourceTopics: Topic[] = [];
/** when `source` was last heard of */
let heardAt = 0;
let watchdog: ReturnType<typeof setInterval> | undefined;
let pending: ReturnType<typeof setTimeout> | undefined;

function call(topics?: Topic[]) {
	for (const [t, set] of listeners) if (!topics || topics.includes(t)) for (const fn of set) fn();
}

/**
 * Opens a stream for the topics listened to now, unless the open one has them already. `missed`:
 * the topics whose events may have been missed meanwhile, told once the new stream is open.
 */
function connect(missed: Topic[] = []) {
	clearTimeout(pending);
	pending = undefined;
	const topics = [...listeners.keys()].sort();
	const same = topics.join('\n') === sourceTopics.join('\n');
	if (source && source.readyState !== EventSource.CLOSED && same) return;
	if (source) missed = [...missed, ...sourceTopics];
	source?.close();

	const s = new EventSource(`/events?${new URLSearchParams(topics.map((t) => ['t', t]))}`);
	let opened = false;
	const heard = () => (heardAt = Date.now());
	s.onmessage = (e) => {
		heard();
		call([e.data as Topic]);
	};
	s.addEventListener('ping', heard);
	s.onopen = () => {
		heard();
		// a reconnect of the browser's own: anything may have been missed
		call(opened ? undefined : missed);
		opened = true;
	};
	source = s;
	sourceTopics = topics;
	heardAt = Date.now();
	watchdog ??= setInterval(() => {
		if (Date.now() - heardAt > SILENT_MS) reconnect();
	}, SILENT_MS / 4);
}

/** Opens a new stream in place of a lost one: every listener is told, as events may be missed. */
function reconnect() {
	source?.close();
	source = null;
	sourceTopics = [];
	connect([...listeners.keys()]);
}

function connectSoon() {
	pending ??= setTimeout(connect, GATHER_MS);
}

/** The browser gives up on a stream that was refused (logged out, server away): try again on return. */
function visible() {
	if (document.visibilityState === 'visible' && source?.readyState === EventSource.CLOSED)
		reconnect();
}

function disconnect() {
	clearTimeout(pending);
	clearInterval(watchdog);
	pending = watchdog = undefined;
	source?.close();
	source = null;
	sourceTopics = [];
	document.removeEventListener('visibilitychange', visible);
}

/** Calls `fn` whenever the server says `topic` changed, until the returned function is called. */
export function onServerEvent(topic: Topic, fn: () => void) {
	if (!listeners.size) document.addEventListener('visibilitychange', visible);
	let set = listeners.get(topic);
	if (!set) {
		listeners.set(topic, (set = new Set()));
		connectSoon();
	}
	set.add(fn);
	return () => {
		set.delete(fn);
		if (set.size) return;
		listeners.delete(topic);
		if (!listeners.size) disconnect();
		else connectSoon();
	};
}

/** the queries being asked for anew, by key: one event, one request however many show it */
const refreshing = new Set<string>();

/**
 * Asks for `query` anew whenever the server says `topic` changed, until the returned function is
 * called. `key` names the query, so the components that show the same one ask once.
 */
export function refreshOn(
	topic: Topic,
	query: () => { refresh(): Promise<unknown> },
	key: string = topic
) {
	return onServerEvent(topic, () => {
		if (refreshing.has(key)) return;
		refreshing.add(key);
		void query()
			.refresh()
			.catch(() => {})
			.finally(() => refreshing.delete(key));
	});
}
