/**
 * Tells the open tablets that something changed, through `/events` (Server-Sent Events). An
 * event carries only a topic: the tablets then ask for the data as they would anyway, so one
 * missed while offline loses nothing. See `#lib/server-events.ts` for the tablet side.
 */
import type { Topic } from '#lib/server-events.js';

type Listener = (topic: Topic) => void;

/** changes close together are told once: several notifications opened in a row, one request */
const GATHER_MS = 50;

const listeners = new Set<Listener>();
const due = new Set<Topic>();

function flush() {
	for (const topic of due) for (const listener of listeners) listener(topic);
	due.clear();
}

/** Tells every open tablet, after the changes made right after this one. */
export function publish(topic: Topic) {
	if (!due.size) setTimeout(flush, GATHER_MS);
	due.add(topic);
}

/** Calls `listener` for each event until the returned function is called. */
export function subscribe(listener: Listener) {
	listeners.add(listener);
	return () => void listeners.delete(listener);
}
