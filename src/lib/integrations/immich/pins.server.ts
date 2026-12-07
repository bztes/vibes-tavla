/**
 * Pinned albums of the picture frame. A sync compares each pinned album with the assets seen
 * before and records the new ones, and opens a notification of them for all tablets. All of it
 * lives in the connection's state (see `#lib/server/integrations/state`).
 */
import { newPhotosLabel, photoUrl, type Frame, type NewPhotosData, type Pin } from './types';
import { ServiceError } from '#lib/server/integrations/http.js';
import { immichOf, type Immich } from './index.server';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { closeNotifications, openNotification } from '#lib/server/notifications.js';
import { publish } from '#lib/server/events.js';

/** An asset of a pinned album as last seen, to tell which ones are new. */
interface SeenAsset {
	id: string;
	video: boolean;
	/** ms; when the dashboard first saw it in the album */
	seenAt: number;
	/** added after the album was pinned (the first sync finds nothing new) */
	added: boolean;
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
	/** ms; the new assets seen until then have been notified */
	notifiedUntil: number;
}

/** The server watches every minute, tablets ask too; the albums are looked at no more often than this. */
const SYNC_EVERY_MS = 30_000;

/** the key of a pinned album's notification, after this */
const NEW_PHOTOS = 'new-photos:';

const lastSync = new Map<string, number>();
const running = new Map<string, Promise<void>>();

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
				.map((a) => ({ id: a.id, pin: p.id, seenAt: a.seenAt, added: a.added }))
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
	publish(connectionId);
	await sync(connectionId, true);
}

/** The new photos were looked at: they no longer count as unseen anywhere, nor are notified. */
export async function markSeen(connectionId: string) {
	await updateState<ImmichState>(connectionId, (s) => {
		s.seenAt = Date.now();
	});
	publish(connectionId);
	await closeNotifications(connectionId, NEW_PHOTOS);
}

export async function unpin(connectionId: string, albumId: string) {
	const gone = await updateState<ImmichState, PinnedAlbum[]>(connectionId, (s) => {
		const pins = s.pins ?? [];
		s.pins = pins.filter((p) => p.album !== albumId);
		return pins.filter((p) => p.album === albumId);
	});
	publish(connectionId);
	for (const p of gone) await closeNotifications(connectionId, `${NEW_PHOTOS}${p.id}`);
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
	const { pins, notifiedUntil } = await readState<ImmichState>(connectionId);
	if (!pins?.length) return;
	const immich = await immichOf(connectionId);

	// the albums are asked in parallel; each merges into the state on its own
	const changed = (await Promise.all(pins.map((p) => syncPin(connectionId, immich, p)))).some(
		Boolean
	);
	if (changed) publish(connectionId);
	// nothing new without a change: the state, with every seen asset, is not written for nothing
	if (changed || notifiedUntil === undefined) await notifyNewPhotos(connectionId);
}

/** Whether the album's assets changed. */
async function syncPin(connectionId: string, immich: Immich, p: PinnedAlbum) {
	let album;
	try {
		album = await immich.album(p.album);
	} catch (e) {
		// deleted or no longer shared: keep what we have, the frame goes on showing it
		if (e instanceof ServiceError && e.status === 404) return false;
		throw e;
	}
	if (album.stamp === p.stamp) return false;
	const assets = await immich.allAssets(p.album);

	// the asking is done; now merge into the state as it is (a pin may have come or gone)
	await updateState<ImmichState>(connectionId, (s) => {
		const current = s.pins?.find((q) => q.id === p.id);
		if (!current) return;
		const known = new Map(current.assets.map((a) => [a.id, a]));
		const first = current.stamp === null;
		const now = Date.now();
		current.assets = assets.map(
			(a) => known.get(a.id) ?? { id: a.id, video: a.video, seenAt: now, added: !first }
		);
		current.stamp = album.stamp;
		current.name = album.name || current.name;
	});
	return true;
}

interface AlbumNewPhotos extends NewPhotosData {
	pin: string;
	/** the first new photo or video, the notification's picture */
	first?: string;
	/** the album's name */
	name: string;
}

/** What was added to the pinned albums after `since` (ms), and until when that is. */
function newPhotosSince(pins: PinnedAlbum[], since: number) {
	let until = since;
	const albums: AlbumNewPhotos[] = [];
	for (const p of pins) {
		const n: AlbumNewPhotos = { pin: p.id, name: p.name, photos: 0, videos: 0 };
		for (const a of p.assets) {
			if (!a.added || a.seenAt <= since) continue;
			until = Math.max(until, a.seenAt);
			if (a.video) n.videos++;
			else n.photos++;
			n.first ??= a.id;
		}
		if (n.photos || n.videos) albums.push(n);
	}
	return { until, albums };
}

/**
 * Opens a notification for each pinned album with new photos since the last; while one is still
 * open, the new photos are added to it. The first time, there is nothing to tell yet.
 */
async function notifyNewPhotos(connectionId: string) {
	await updateState<ImmichState>(connectionId, async (s) => {
		// the first time, what is there already is not new
		const { until, albums } = newPhotosSince(s.pins ?? [], s.notifiedUntil ?? Date.now());
		for (const n of albums)
			await openNotification(connectionId, `${NEW_PHOTOS}${n.pin}`, (open) => {
				const before = open as NewPhotosData | undefined;
				const data: NewPhotosData = {
					photos: n.photos + (before?.photos ?? 0),
					videos: n.videos + (before?.videos ?? 0)
				};
				return {
					title: n.name,
					description: newPhotosLabel(data),
					image: photoUrl(connectionId, n.first!),
					action: { label: 'Show', href: `/app/${connectionId}` },
					data: { ...data }
				};
			});
		s.notifiedUntil = until;
	});
}
