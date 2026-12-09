/**
 * Tells the open tablets that something changed, through `/events` (Server-Sent Events). An
 * event carries only a topic: the tablets then ask for the data as they would anyway, so one
 * missed while offline loses nothing. See `#lib/server-events.ts` for the tablet side.
 *
 * What changes outside the server (a receiver's playback) is followed by a watcher
 * (`watchOnDemand`), which runs only while a tablet listens to its topic.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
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

// ---- watchers ----

/** What a watcher learns of the tablet that wanted it first. */
export interface WatchContext {
	/** the address that tablet opened the dashboard with, e.g. `http://192.168.1.10:3000` */
	origin: string;
}

/** Starts following a topic; returns how to stop. */
type Watch = (topic: Topic, context: WatchContext) => () => void;

/** A watcher is kept this long after its last tablet left: a tablet that reconnects finds it running. */
const LINGER_MS = 15_000;

const watchers: { prefix: string; watch: Watch }[] = [];

/**
 * Runs a function outside of any request: a watcher outlives the tablet that started it, and must
 * not act as that tablet (`getRequestEvent`).
 */
const outsideRequests = AsyncLocalStorage.snapshot();
const running = new Map<
	Topic,
	{ count: number; stop: () => void; linger?: ReturnType<typeof setTimeout> }
>();

/**
 * Runs `watch` for each topic that starts with `prefix` while a tablet listens to it, so the
 * outside is asked once for all tablets and only while one shows it. `watch` calls `publish`.
 */
export function watchOnDemand(prefix: string, watch: Watch) {
	watchers.push({ prefix, watch });
}

function want(topic: Topic, context: WatchContext) {
	const run = running.get(topic);
	if (run) {
		run.count++;
		clearTimeout(run.linger);
		run.linger = undefined;
		return;
	}
	const watcher = watchers.find((w) => topic.startsWith(w.prefix));
	if (!watcher) return;
	try {
		const stop = outsideRequests(() => watcher.watch(topic, context));
		running.set(topic, { count: 1, stop });
	} catch (e) {
		console.warn(`watch ${topic}:`, e);
	}
}

function release(topic: Topic) {
	const run = running.get(topic);
	if (!run || --run.count > 0) return;
	run.linger = setTimeout(() => {
		running.delete(topic);
		run.stop();
	}, LINGER_MS);
}

/**
 * Calls `listener` for each event of `topics` (all of them: undefined) until the returned function
 * is called, and keeps the watchers of these topics running meanwhile.
 */
export function subscribe(
	listener: Listener,
	topics?: ReadonlySet<Topic>,
	context: WatchContext = { origin: '' }
) {
	const filtered: Listener = topics ? (topic) => topics.has(topic) && listener(topic) : listener;
	listeners.add(filtered);
	for (const topic of topics ?? []) want(topic, context);
	return () => {
		if (!listeners.delete(filtered)) return;
		for (const topic of topics ?? []) release(topic);
	};
}
