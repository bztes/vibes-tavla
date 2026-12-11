/**
 * The output service: places other than this tablet where media plays, such as a TV or a speaker. An
 * integration registers a provider: the targets of its connections, what they can play, and how. The
 * tablet's audio plays on a target of the `audio` kind (`#lib/audio`); photos and videos are shown on
 * one of the `image` or `video` kind through its remote. Which protocol a target speaks is the
 * provider's business.
 */
import type { ConnectionInfo } from '#lib/integrations/types.js';
import type { Output, OutputEvents } from '#lib/audio/types.js';
import { notifier } from '#lib/notifications.svelte.js';
import { onServerEvent } from '#lib/server-events.js';
import { Service } from '../service';

/** What a target can play: the tablet's audio, photos, videos. */
export type OutputKind = 'audio' | 'image' | 'video';

/** An item of another connection to play, as its `/media` route serves it. */
export interface OutputMedia {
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

export type RemoteAction =
	| { do: 'play' | 'pause' | 'stop' }
	| { do: 'seek'; seconds: number }
	| { do: 'volume'; percent: number };

export interface RemoteStatus {
	state: 'playing' | 'paused' | 'loading' | 'stopped';
	title?: string;
	/** s */
	time: number;
	/** s; 0 if unknown */
	duration: number;
	/** 0–100, if known */
	volume?: number;
	/** what was sent last, while it is still there */
	media?: OutputMedia;
}

/** A target of a connection: one place to play on. */
export interface OutputTarget {
	connection: ConnectionInfo;
	/** the target's id within its connection */
	id: string;
	name: string;
}

/**
 * A target that fetches the media itself and is told what to do, such as a TV: given by connection
 * and target id.
 */
export interface Remote {
	send(connection: string, target: string, media: OutputMedia): Promise<void>;
	control(connection: string, target: string, action: RemoteAction): Promise<void>;
	status(connection: string, target: string): Promise<RemoteStatus>;
	/** the server-event topic that tells what plays on a target changed (`#lib/server-events`) */
	topic(connection: string, target: string): string;
}

/** How an integration plays on the targets of its connections. */
export interface OutputProvider {
	/** what its targets can play */
	kinds: readonly OutputKind[];
	targets(connection: string): Promise<{ id: string; name: string }[]>;
	/** for `audio`: plays the tablet's audio on a target; without it, through `remote` */
	audio?: (target: OutputTarget, events: OutputEvents, volume: number) => Output;
	/** sends media to a target and controls it there: photos, videos and, by default, audio */
	remote?: Remote;
}

export const outputService = new Service<OutputProvider>('output');

/** The remote of a target's connection; fails for one without. */
function remoteOf(connection: ConnectionInfo): Remote {
	const r = outputService.of(connection.integration)?.remote;
	if (!r) throw new Error(`${connection.integration}: no remote`);
	return r;
}

/** The targets of the connections that can play `kind`, in their order. */
export async function outputTargets(
	connections: ConnectionInfo[],
	kind: OutputKind
): Promise<OutputTarget[]> {
	const lists = await Promise.all(
		connections.map(async (c) => {
			const provider = outputService.of(c.integration);
			if (!provider?.kinds.includes(kind)) return [];
			const targets = await provider.targets(c.id).catch(() => []);
			return targets.map((t) => ({ connection: c, id: t.id, name: t.name }));
		})
	);
	return lists.flat();
}

/** Whether two targets are the same (null: this tablet). */
export const sameTarget = (
	a: OutputTarget | null | undefined,
	b: OutputTarget | null | undefined
) => a?.connection.id === b?.connection.id && a?.id === b?.id;

/** The tablet's audio on `target` as its provider makes it; undefined: through its remote. */
export const audioOutput = (target: OutputTarget, events: OutputEvents, volume: number) =>
	outputService.of(target.connection.integration)?.audio?.(target, events, volume);

/** A target's remote, by the target: what it plays and how it is told what to do. */
export const remote = {
	send: (t: OutputTarget, media: OutputMedia) =>
		remoteOf(t.connection).send(t.connection.id, t.id, media),

	status: (t: OutputTarget) => remoteOf(t.connection).status(t.connection.id, t.id),

	/**
	 * Calls `fn` now and whenever what plays on `t` changed, until the returned function is
	 * called: for `status` in it.
	 */
	follow(t: OutputTarget, fn: () => void) {
		const stop = onServerEvent(remoteOf(t.connection).topic(t.connection.id, t.id), fn);
		let stopped = false;
		// not right away: called in an effect, it would ask for the status as part of that effect
		queueMicrotask(() => stopped || fn());
		return () => {
			stopped = true;
			stop();
		};
	},

	/** Sends a command; a failure shows as one of the target's notifications. */
	control: (t: OutputTarget, action: RemoteAction) =>
		remoteOf(t.connection)
			.control(t.connection.id, t.id, action)
			.catch((e) =>
				notifier(t.connection).error(`${t.name} did not do that`, e, { key: 'output' })
			),

	/** Stops, quietly: for leaving the target, where a failure is of no interest. */
	stop: (t: OutputTarget) =>
		remoteOf(t.connection)
			.control(t.connection.id, t.id, { do: 'stop' })
			.catch(() => {}),

	/**
	 * Where a status's item is now, in s: its position counted on from `heardAt` (epoch ms) while
	 * it plays, as remotes tell only when something changes.
	 */
	position(s: RemoteStatus, heardAt: number, now = Date.now()) {
		if (s.state !== 'playing') return s.time;
		const time = s.time + Math.max(0, now - heardAt) / 1000;
		return s.duration ? Math.min(time, s.duration) : time;
	},

	/** Whether a status shows `item` of `connection`, so what was sent from here is still on. */
	has: (s: RemoteStatus | undefined, connection: string | null, item: string) =>
		s?.media?.item === item && s.media.connection === connection
};
