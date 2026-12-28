/**
 * The server's own round: about every minute, each connection whose integration registered with
 * the watch service (`./index.server`) gets looked after, so reminders and new photos reach the
 * tablets even when none of them asks.
 */
import { db } from '#lib/server/db/index.js';
import { connection } from '#lib/server/db/schema.js';
import { watchService } from './index.server';

const EVERY_MS = 60_000;

/** connections whose watch is still running: a slow service is not asked twice at once */
const busy = new Set<string>();
/** the last error of each connection, so a service that stays down is logged once */
const failed = new Map<string, string>();

async function round() {
	const rows = await db
		.select({ id: connection.id, integration: connection.integration })
		.from(connection);
	for (const { id, integration } of rows) {
		const watch = watchService.of(integration);
		if (!watch || busy.has(id)) continue;
		busy.add(id);
		watch(id)
			.then(
				() => failed.delete(id),
				(e: unknown) => {
					const message = e instanceof Error ? e.message : String(e);
					if (failed.get(id) !== message) console.warn(`${integration} ${id}: ${message}`);
					failed.set(id, message);
				}
			)
			.finally(() => busy.delete(id));
	}
}

/** Starts the round, once per server (also when dev loads this module again). */
export function startWatching() {
	const g = globalThis as { tavlaWatching?: boolean };
	if (g.tavlaWatching) return;
	g.tavlaWatching = true;
	const run = () => void round().catch((e) => console.warn('watch:', e));
	run();
	// unref: the timer alone must not keep the server alive when it is told to stop
	setInterval(run, EVERY_MS).unref();
}
