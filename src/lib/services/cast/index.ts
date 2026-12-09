/**
 * The cast service: connections with receivers that play media of other connections, such as a TV. An
 * integration registers how it casts; music and photos offer the receivers of its connections as places to
 * play on (<CastButton>).
 */
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { notifier } from '#lib/notifications.svelte.js';
import { onServerEvent } from '#lib/server-events.js';
import { Service } from '../service';

/** An item of another connection to play, as its `/media` route serves it. */
export interface CastMedia {
	connection: string;
	/** e.g. `stream`, `preview`, `video` */
	kind: string;
	item: string;
	title: string;
	artist?: string;
	album?: string;
	/** s, if known */
	duration?: number;
	/** the picture shown with it (a song's cover) */
	cover?: { kind: string; item: string; search?: string };
}

export type CastAction =
	| { do: 'play' | 'pause' | 'stop' }
	| { do: 'seek'; seconds: number }
	| { do: 'volume'; percent: number };

export interface CastStatus {
	state: 'playing' | 'paused' | 'loading' | 'stopped';
	title?: string;
	/** s */
	time: number;
	/** s; 0 if unknown */
	duration: number;
	/** 0–100, if known */
	volume?: number;
	/** what was cast last, while it is still there */
	media?: CastMedia;
}

/** A receiver of a connection that casts: one place to play on. */
export interface CastTarget {
	connection: ConnectionInfo;
	/** the receiver's id within its connection */
	receiver: string;
	name: string;
}

/** How an integration casts to the receivers of one of its connections. */
export interface Caster {
	receivers(connection: string): Promise<{ id: string; name: string }[]>;
	cast(connection: string, receiver: string, media: CastMedia): Promise<void>;
	control(connection: string, receiver: string, action: CastAction): Promise<void>;
	status(connection: string, receiver: string): Promise<CastStatus>;
	/** the server-event topic that tells what plays on a receiver changed (`#lib/server-events`) */
	topic(connection: string, receiver: string): string;
}

export const castService = new Service<Caster>('cast');

/** The caster of a connection; fails for one that casts nothing. */
function casterOf(connection: ConnectionInfo): Caster {
	const caster = castService.of(connection.integration);
	if (!caster) throw new Error(`${connection.integration}: no cast`);
	return caster;
}

/** The receivers of the connections that cast, in their order. */
export async function castTargets(connections: ConnectionInfo[]): Promise<CastTarget[]> {
	const lists = await Promise.all(
		connections
			.filter((c) => castService.of(c.integration))
			.map(async (c) => {
				const receivers = await casterOf(c)
					.receivers(c.id)
					.catch(() => []);
				return receivers.map((r) => ({ connection: c, receiver: r.id, name: r.name }));
			})
	);
	return lists.flat();
}

/** Whether two targets are the same receiver (null: this tablet). */
export const sameTarget = (a: CastTarget | null | undefined, b: CastTarget | null | undefined) =>
	a?.connection.id === b?.connection.id && a?.receiver === b?.receiver;

export const castTo = (t: CastTarget, media: CastMedia) =>
	casterOf(t.connection).cast(t.connection.id, t.receiver, media);

export const castStatus = (t: CastTarget) =>
	casterOf(t.connection).status(t.connection.id, t.receiver);

/**
 * Calls `fn` now and whenever what plays on `target` changed, until the returned function is
 * called: for `castStatus` in it.
 */
export function followCast(target: CastTarget, fn: () => void) {
	const stop = onServerEvent(
		casterOf(target.connection).topic(target.connection.id, target.receiver),
		fn
	);
	let stopped = false;
	// not right away: called in an effect, it would ask for the status as part of that effect
	queueMicrotask(() => stopped || fn());
	return () => {
		stopped = true;
		stop();
	};
}

/**
 * Where a status's item is now, in s: its position counted on from `heardAt` (epoch ms) while it
 * plays, as the receivers tell only when something changes.
 */
export function castPosition(s: CastStatus, heardAt: number, now = Date.now()) {
	if (s.state !== 'playing') return s.time;
	const time = s.time + Math.max(0, now - heardAt) / 1000;
	return s.duration ? Math.min(time, s.duration) : time;
}

/** Whether a target's status shows `item` of `connection`, so what was cast from here is still on. */
export const isCasting = (s: CastStatus | undefined, connection: string | null, item: string) =>
	s?.media?.item === item && s.media.connection === connection;

/** Sends a command to a target; a failure shows as one of its notifications. */
export function controlCast(target: CastTarget, action: CastAction) {
	return casterOf(target.connection)
		.control(target.connection.id, target.receiver, action)
		.catch((e) =>
			notifier(target.connection).error(`${target.name} did not do that`, e, { key: 'cast' })
		);
}

/** Stops a target, quietly: for leaving it, where a failure is of no interest. */
export function stopCast(target: CastTarget) {
	return casterOf(target.connection)
		.control(target.connection.id, target.receiver, { do: 'stop' })
		.catch(() => {});
}
