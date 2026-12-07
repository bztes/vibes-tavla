/**
 * The cast service: connections that play media of other connections, such as a receiver. An integration
 * registers how it casts; music and photos offer its connections as places to play on (<CastButton>).
 */
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { notifier } from '#lib/notifications.svelte.js';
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

/** How an integration casts to one of its connections (`target`). */
export interface Caster {
	cast(target: string, media: CastMedia): Promise<void>;
	control(target: string, action: CastAction): Promise<void>;
	status(target: string): Promise<CastStatus>;
}

export const castService = new Service<Caster>('cast');

/** The connections that can be cast to. */
export const castTargets = (connections: ConnectionInfo[]) =>
	connections.filter((c) => castService.of(c.integration));

/** The caster of a connection; fails for one that casts nothing. */
export function casterOf(target: ConnectionInfo): Caster {
	const caster = castService.of(target.integration);
	if (!caster) throw new Error(`${target.integration}: no cast`);
	return caster;
}

/** Whether a target's status shows `item` of `connection`, so what was cast from here is still on. */
export const isCasting = (s: CastStatus | undefined, connection: string | null, item: string) =>
	s?.media?.item === item && s.media.connection === connection;

/** Sends a command to a target; a failure shows as one of its notifications. */
export function controlCast(target: ConnectionInfo, action: CastAction) {
	return casterOf(target)
		.control(target.id, action)
		.catch((e) => notifier(target).error('The receiver did not do that', e, { key: 'cast' }));
}
