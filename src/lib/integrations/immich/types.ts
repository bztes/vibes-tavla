export interface PhotoAlbum {
	id: string;
	name: string;
	description?: string;
	/** unknown for all photos */
	assetCount?: number;
	/** asset shown as the album's cover */
	thumbnail?: string;
	/** ISO dates of the oldest and newest photo */
	startDate?: string;
	endDate?: string;
	shared: boolean;
	owner?: string;
}

/** Stands for an album's id: all photos, in an album or not, shown and pinned like one. */
export const ALL_PHOTOS = 'all-photos';
/** Stands for an album's id: the photos pinned on their own. */
export const PINNED = 'pinned';

export interface Photo {
	id: string;
	video: boolean;
	/** when it was taken, in local time of the place (ISO without zone) */
	takenAt?: string;
	name?: string;
	/** "h:mm:ss.sss" for videos */
	duration?: string;
	favorite?: boolean;
	/** ms; when it was uploaded, if the server says so */
	uploadedAt?: number;
}

export interface PhotoPage {
	items: Photo[];
	/** page number to ask for next; null at the end */
	next: number | null;
}

/** A photo of the picture frame: an asset of a pinned album. */
export interface FramePhoto {
	id: string;
	/** the pinned album it is in */
	pin: string;
	/** ms; when the dashboard first saw it in the album */
	seenAt: number;
	/** added after the album was pinned (the first sync finds nothing new) */
	added: boolean;
	/** ms; when it was uploaded, if the server says so */
	uploadedAt?: number;
}

/** How many photos of the pinned albums are in a round of the frame, unless set otherwise. */
export const ROUND = { newest: 100, older: 20 };
export const MAX_IN_ROUND = 1000;

/** The numbers that are set, the usual ones for the rest. */
export const roundOf = (set?: Partial<typeof ROUND>): typeof ROUND => ({
	newest: set?.newest ?? ROUND.newest,
	older: set?.older ?? ROUND.older
});

/** The pinned albums and photos, from `getFrame`. */
export interface Frame {
	/** how many photos of the albums are in each round: the newest, and others picked at random */
	round: typeof ROUND;
	pins: Pin[];
	/** those of the pinned albums, each once */
	photos: FramePhoto[];
	/** the photos pinned on their own, the last pinned first */
	single: Photo[];
	/** ms; when the new photos were last looked at, on any tablet */
	seenAt: number;
}

export const hasPhotos = (frame: Frame) => frame.photos.length > 0 || frame.single.length > 0;

/** New photos added after they were last looked at, newest first: the home tile and the ambient screen count them. */
export const unseenPhotos = (frame: Frame) =>
	freshPhotos(frame.photos).filter((p) => p.seenAt > frame.seenAt);

export interface Pin {
	id: string;
	album: string;
	name: string;
}

/** Thumbnails and videos go through the dashboard, which adds the API key. */
export const photoUrl = (
	connection: string,
	asset: string,
	kind: 'thumb' | 'preview' | 'video' = 'thumb'
) => `/media/${encodeURIComponent(connection)}/${kind}/${encodeURIComponent(asset)}`;

/** Photos added this recently count as new. */
export const FRESH_MS = 7 * 24 * 3600_000;

export const isFresh = (p: FramePhoto, now = Date.now()) => p.added && now - p.seenAt < FRESH_MS;

/** The new photos (see `isFresh`), newest first. */
export const freshPhotos = (photos: FramePhoto[]) =>
	photos.filter((p) => isFresh(p)).sort((a, b) => b.seenAt - a.seenAt);

/** The new photos of the pinned albums to show full screen, the album of the newest first. */
export function freshAlbums(frame: Frame) {
	// newest first, so the albums come in the order of their newest photo
	const byPin = new Map<string, string[]>();
	for (const p of freshPhotos(frame.photos)) {
		let ids = byPin.get(p.pin);
		if (!ids) byPin.set(p.pin, (ids = []));
		ids.push(p.id);
	}
	return [...byPin].flatMap(([id, assets]) => {
		const pin = frame.pins.find((q) => q.id === id);
		return pin ? [{ album: pin.album, name: pin.name, only: assets }] : [];
	});
}

/** "1 new photo", "3 new photos". */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the notification of new photos in a pinned album counts, as `data`. */
export interface NewPhotosData {
	photos: number;
	videos: number;
}

/** "3 new photos and 1 new video". */
export const newPhotosLabel = ({ photos, videos }: NewPhotosData) =>
	[
		photos ? count(photos, 'new photo', 'new photos') : '',
		videos ? count(videos, 'new video', 'new videos') : ''
	]
		.filter(Boolean)
		.join(' and ');

/** Immich gives local times without a zone; read them as UTC and format them as UTC. */
const parse = (iso: string) =>
	new Date(iso.endsWith('Z') || /[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
	parse(iso).toLocaleDateString([], { ...o, timeZone: 'UTC' });

/** "12 May 2024" from a local ISO date. */
export const formatDay = (iso?: string) =>
	iso ? fmt(iso, { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** "May – Aug 2024" or "May 2023 – Aug 2024" for the dates of an album. */
export function formatRange(start?: string, end?: string) {
	if (!start) return '';
	const monthYear = { month: 'short', year: 'numeric' } as const;
	const a = fmt(start, monthYear);
	const b = end ? fmt(end, monthYear) : a;
	if (a === b) return a;
	const sameYear = parse(start).getUTCFullYear() === parse(end!).getUTCFullYear();
	return `${sameYear ? fmt(start, { month: 'short' }) : a} – ${b}`;
}
