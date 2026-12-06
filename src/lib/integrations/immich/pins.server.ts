/**
 * Pinned albums of the picture frame. A sync compares each pinned album with the assets seen
 * before and records the new ones, so the tablets can tell people about them. All of it lives
 * in the connection's state (see `#lib/server/integrations/state`).
 */
import type { Frame, Pin } from './types';
import { ServiceError } from '#lib/server/integrations/http.js';
import { immichOf, type Immich } from './index.server';
import { readState, updateState } from '#lib/server/integrations/state.js';

/** An asset of a pinned album as last seen, to tell which ones are new. */
interface SeenAsset {
	id: string;
	video: boolean;
	/** ms; when the dashboard first saw it in the album */
	seenAt: number;
	/** added after the album was pinned (the first sync brings no news) */
	news: boolean;
}

interface PinnedAlbum extends Pin {
	/** changes when assets come or go (see `Immich.album`); null until the first sync */
	stamp: string | null;
	assets: SeenAsset[];
}

interface ImmichState {
	/** in the order they were pinned */
	pins: PinnedAlbum[];
	/** ms; when the new photos were last looked at, on any tablet */
	seenAt: number;
}

/** Tablets ask every minute; the albums are looked at no more often than this. */
const SYNC_EVERY_MS = 30_000;

const lastSync = new Map<string, number>();
const running = new Map<string, Promise<void>>();

const pinsIn = async (connectionId: string) =>
	(await readState<ImmichState>(connectionId)).pins ?? [];

/** The pinned albums of a connection and their photos (no videos). */
export async function frameOf(connectionId: string): Promise<Frame> {
	const state = await readState<ImmichState>(connectionId);
	const pinned = state.pins ?? [];
	return {
		seenAt: state.seenAt ?? 0,
		pins: pinned.map(({ id, album, name }) => ({ id, album, name })),
		photos: pinned.flatMap((p) =>
			p.assets
				.filter((a) => !a.video)
				.map((a) => ({ id: a.id, pin: p.id, seenAt: a.seenAt, news: a.news }))
		)
	};
}

export async function pin(connectionId: string, albumId: string) {
	const immich = await immichOf(connectionId);
	const album = await immich.album(albumId);
	await updateState<ImmichState>(connectionId, (s) => {
		s.pins ??= [];
		if (s.pins.some((p) => p.album === albumId)) return;
		s.pins.push({
			id: crypto.randomUUID(),
			album: albumId,
			name: album.name,
			stamp: null,
			assets: []
		});
	});
	await sync(connectionId, true);
}

/** The new photos were looked at: they no longer count as unseen anywhere. */
export async function markSeen(connectionId: string) {
	await updateState<ImmichState>(connectionId, (s) => {
		s.seenAt = Date.now();
	});
}

export async function unpin(connectionId: string, albumId: string) {
	await updateState<ImmichState>(connectionId, (s) => {
		s.pins = (s.pins ?? []).filter((p) => p.album !== albumId);
	});
}

/**
 * Brings the stored assets of the pinned albums up to date. Concurrent callers share one run;
 * without `force` it does nothing when the last run was recent.
 */
export function sync(connectionId: string, force = false): Promise<void> {
	const busy = running.get(connectionId);
	if (busy) return force ? busy.then(() => sync(connectionId, true)) : busy;
	if (!force && Date.now() - (lastSync.get(connectionId) ?? 0) < SYNC_EVERY_MS)
		return Promise.resolve();

	const run = syncNow(connectionId).finally(() => {
		running.delete(connectionId);
		lastSync.set(connectionId, Date.now());
	});
	running.set(connectionId, run);
	return run;
}

async function syncNow(connectionId: string) {
	const pins = await pinsIn(connectionId);
	if (!pins.length) return;
	const immich = await immichOf(connectionId);

	// the albums are asked in parallel; each merges into the state on its own
	await Promise.all(pins.map((p) => syncPin(connectionId, immich, p)));
}

async function syncPin(connectionId: string, immich: Immich, p: PinnedAlbum) {
	let album;
	try {
		album = await immich.album(p.album);
	} catch (e) {
		// deleted or no longer shared: keep what we have, the frame goes on showing it
		if (e instanceof ServiceError && e.status === 404) return;
		throw e;
	}
	if (album.stamp === p.stamp) return;
	const assets = await immich.allAssets(p.album);

	// the asking is done; now merge into the state as it is (a pin may have come or gone)
	await updateState<ImmichState>(connectionId, (s) => {
		const current = s.pins?.find((q) => q.id === p.id);
		if (!current) return;
		const known = new Map(current.assets.map((a) => [a.id, a]));
		const first = current.stamp === null;
		const now = Date.now();
		current.assets = assets.map(
			(a) => known.get(a.id) ?? { id: a.id, video: a.video, seenAt: now, news: !first }
		);
		current.stamp = album.stamp;
		current.name = album.name || current.name;
	});
}

export interface AlbumNews {
	pin: string;
	/** the album's name */
	album: string;
	/** the Immich album */
	albumId: string;
	photos: number;
	videos: number;
	/** the new photos and videos, to look at from the notification */
	assets: string[];
}

/**
 * What was added to the pinned albums after `since` (ms); without it only the cursor. With
 * `seenAt`, when the new photos were last looked at.
 */
export async function newsSince(connectionId: string, since?: number) {
	const state = await readState<ImmichState>(connectionId);
	const pins = state.pins ?? [];
	const seenAt = state.seenAt ?? 0;
	if (since === undefined) {
		let cursor = 0;
		for (const p of pins) for (const a of p.assets) cursor = Math.max(cursor, a.seenAt);
		return { cursor, seenAt, news: [] as AlbumNews[] };
	}

	let cursor = since;
	const news: AlbumNews[] = [];
	for (const p of pins) {
		const n: AlbumNews = {
			pin: p.id,
			album: p.name,
			albumId: p.album,
			photos: 0,
			videos: 0,
			assets: []
		};
		for (const a of p.assets) {
			if (!a.news || a.seenAt <= since) continue;
			cursor = Math.max(cursor, a.seenAt);
			if (a.video) n.videos++;
			else n.photos++;
			n.assets.push(a.id);
		}
		if (n.photos || n.videos) news.push(n);
	}
	return { cursor, seenAt, news };
}
