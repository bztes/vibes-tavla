/** Which photos the picture frame shows in a round of its slideshow, and in what order. */
import type { Frame, FramePhoto } from './types';

/** When it first appeared in its album; when it was uploaded, if it was there before the album was pinned. */
const dateOf = (p: FramePhoto) => (p.added ? p.seenAt : (p.uploadedAt ?? 0));

/** A number from a text that looks random, but is the same each time. */
function hash(text: string) {
	let h = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
	h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return (h ^ (h >>> 16)) >>> 0;
}

function shuffled<T extends { id: string }>(photos: T[], seed: string) {
	const at = new Map(photos.map((p) => [p, hash(`${seed}:${p.id}`)]));
	return photos.toSorted((a, b) => at.get(a)! - at.get(b)!);
}

/**
 * The photos of a round, shuffled: all pinned on their own, the `newest` of all albums together
 * and some `older` ones, others each round. The same round comes out the same, so the list can load anew in the middle of it.
 */
export function photosOfRound(
	{ photos, single, round: { newest, older } }: Pick<Frame, 'photos' | 'single' | 'round'>,
	round: number
) {
	const own = new Set(single.map((p) => p.id));
	const albums = photos.filter((p) => !own.has(p.id)).sort((a, b) => dateOf(b) - dateOf(a));
	const some = shuffled(albums.slice(newest), `older ${round}`).slice(0, older);
	return shuffled<{ id: string }>(
		[...single, ...albums.slice(0, newest), ...some],
		`order ${round}`
	);
}
