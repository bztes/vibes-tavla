import { getAmbientPhotos, getFrame } from './immich.remote';
import type { ConnectionInfo } from '../types';
import { freshPhotos, photoUrl, type FramePhoto } from './types';

/** A number from an id, to mix the photos the same way each time the list loads. */
function hash(id: string) {
	let h = 0;
	for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
	return h;
}

/** The new ones first, newest first, then the rest mixed. */
function inOrder(connection: string, photos: FramePhoto[]) {
	const fresh = freshPhotos(photos);
	const first = new Set(fresh);
	const rest = photos.filter((p) => !first.has(p)).sort((a, b) => hash(a.id) - hash(b.id));
	return [...fresh, ...rest].map((p) => photoUrl(connection, p.id, 'preview'));
}

/** The pinned albums' photos for the home tile. */
export const tilePhotos = (connection: ConnectionInfo) =>
	inOrder(connection.id, getFrame(connection.id).current?.photos ?? []);

/** The pinned albums' photos for the ambient screen, asked for anew. */
export const ambientPhotos = async (connection: ConnectionInfo) =>
	inOrder(connection.id, await getAmbientPhotos(connection.id));
