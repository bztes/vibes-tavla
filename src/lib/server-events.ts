/**
 * What the server tells the tablets has changed (`/events`, see `#lib/server/events.ts`). One
 * stream serves the whole page, open while anything listens. After the stream was lost, every
 * listener is called once, as an event may have been missed meanwhile.
 *
 * ```ts
 * $effect(() => refreshOn('notifications', () => query));
 * ```
 */

/**
 * What changed: `notifications`, the open notifications; a connection's id, what the connection
 * shares between the tablets (as Immich's pinned albums)
 */
export type Topic = 'notifications' | (string & {});

const listeners = new Map<Topic, Set<() => void>>();
let source: EventSource | null = null;
/** whether the stream was open before: an open after that is a reconnect */
let opened = false;

function callAll(topic?: Topic) {
	for (const [t, set] of listeners) if (!topic || t === topic) for (const fn of set) fn();
}

function connect() {
	if (source && source.readyState !== EventSource.CLOSED) return;
	source?.close();
	source = new EventSource('/events');
	source.onmessage = (e) => callAll(e.data as Topic);
	source.onopen = () => {
		if (opened) callAll();
		opened = true;
	};
}

/** The browser gives up on a stream that was refused (logged out, server away): try again on return. */
function visible() {
	if (document.visibilityState === 'visible' && listeners.size) connect();
}

function disconnect() {
	source?.close();
	source = null;
	opened = false;
	document.removeEventListener('visibilitychange', visible);
}

/** Calls `fn` whenever the server says `topic` changed, until the returned function is called. */
export function onServerEvent(topic: Topic, fn: () => void) {
	if (!listeners.size) document.addEventListener('visibilitychange', visible);
	let set = listeners.get(topic);
	if (!set) listeners.set(topic, (set = new Set()));
	set.add(fn);
	connect();
	return () => {
		set.delete(fn);
		if (!set.size) listeners.delete(topic);
		if (!listeners.size) disconnect();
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
