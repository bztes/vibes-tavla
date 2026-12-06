import { getFrame } from './immich.remote';
import type { ConnectionInfo } from '../types';
import { freshPhotos, photoUrl } from './types';

/** A number from an id, to mix the photos the same way each time the list loads. */
function hash(id: string) {
	let h = 0;
	for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
	return h;
}

/** The pinned albums' photos for the ambient screen: the new ones first, newest first, then the rest mixed. */
export function ambientPhotos(connection: ConnectionInfo) {
	const photos = getFrame(connection.id).current?.photos ?? [];
	const fresh = freshPhotos(photos);
	const first = new Set(fresh);
	const rest = photos.filter((p) => !first.has(p)).sort((a, b) => hash(a.id) - hash(b.id));
	return [...fresh, ...rest].map((p) => photoUrl(connection.id, p.id, 'preview'));
}
