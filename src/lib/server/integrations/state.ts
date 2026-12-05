/**
 * The `state` of an integration: a JSON object each type shapes as it needs. Integrations keep
 * their data here rather than in tables of their own, so the schema stays the same whatever
 * types there are.
 */
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { integration } from '#lib/server/db/schema.js';

/** Changes to one integration's state, one after the other (read, change, write). */
const queues = new Map<string, Promise<unknown>>();

export async function readState<T extends object>(id: string): Promise<Partial<T>> {
	const [row] = await db
		.select({ state: integration.state })
		.from(integration)
		.where(eq(integration.id, id));
	return (row?.state ?? {}) as Partial<T>;
}

/**
 * Hands the current state to `change`, which edits it in place, and saves it; resolves with
 * what `change` returns. Calls for the same integration wait for each other, so none is lost. Keep slow
 * work (requests to the service) outside of `change`.
 */
export function updateState<T extends object, R = void>(
	id: string,
	change: (state: Partial<T>) => R | Promise<R>
): Promise<R> {
	const run = (queues.get(id) ?? Promise.resolve()).then(async () => {
		const state = await readState<T>(id);
		const result = await change(state);
		await db.update(integration).set({ state }).where(eq(integration.id, id));
		return result;
	});
	// the next change waits for this one, failed or not
	const tail: Promise<unknown> = run
		.catch(() => {})
		.finally(() => {
			if (queues.get(id) === tail) queues.delete(id);
		});
	queues.set(id, tail);
	return run;
}

/** A value kept in an integration's state, with the key it was made for and when. */
export interface Cached<T> {
	key: string;
	at: number;
	data: T;
}

/** Fetches under way, so tablets asking at the same time share one. */
const pending = new Map<string, Promise<unknown>>();
/** The last cache of each integration, so fresh hits need not read and parse the state. */
const memory = new Map<string, Cached<unknown>>();

/**
 * The value an integration keeps in `state.cache`: as it is while younger than `fresh` ms and
 * made for `key`, otherwise from `fetch`, saved with whatever else `fetch` puts in `patch`.
 * While fetching fails, a cached value is used for up to `stale` ms.
 */
export async function cachedState<T, S extends { cache: Cached<T> }>(
	id: string,
	key: string,
	{ fresh, stale }: { fresh: number; stale: number },
	fetch: (state: Partial<Omit<S, 'cache'>>) => Promise<{ data: T; patch?: Partial<S> }>
): Promise<T> {
	const slot = `${id}|${key}`;
	const hot = memory.get(id) as Cached<T> | undefined;
	if (hot?.key === key && Date.now() - hot.at < fresh) return hot.data;
	if (pending.has(slot)) return pending.get(slot) as Promise<T>;

	const { cache, ...state } = await readState<S>(id);
	const cached = cache?.key === key ? cache : undefined;
	if (cached) memory.set(id, cached);
	if (cached && Date.now() - cached.at < fresh) return cached.data;
	// another request may have started one while the state was read
	if (pending.has(slot)) return pending.get(slot) as Promise<T>;

	const run = (async () => {
		try {
			const { data, patch } = await fetch(state);
			const fetched = { key, at: Date.now(), data };
			await updateState<S>(id, (s) => {
				Object.assign(s, patch);
				s.cache = fetched;
			});
			memory.set(id, fetched);
			return data;
		} catch (e) {
			if (cached && Date.now() - cached.at < stale) return cached.data;
			throw e;
		}
	})().finally(() => pending.delete(slot));
	pending.set(slot, run);
	return run;
}
