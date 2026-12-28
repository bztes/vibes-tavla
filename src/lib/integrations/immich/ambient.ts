import { getAmbientFrame, getFrame } from './immich.remote';
import type { ConnectionInfo } from '../types';
import { photosOfRound } from './round';
import { hasPhotos, photoUrl, type Frame } from './types';

const rounds = (connection: string, frame?: Frame) => (round: number) =>
	frame ? photosOfRound(frame, round).map((p) => photoUrl(connection, p.id, 'preview')) : [];

/** The pinned photos for the home tile, round by round. */
export const tilePhotos = (connection: ConnectionInfo) =>
	rounds(connection.id, getFrame(connection.id).current);

/** The pinned photos for the ambient screen, asked for anew; undefined if there are none. */
export async function wallpaper(connection: ConnectionInfo) {
	const frame = await getAmbientFrame(connection.id);
	return hasPhotos(frame) ? rounds(connection.id, frame) : undefined;
}
