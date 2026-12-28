import { getAmbientFrame } from './immich.remote';
import type { ConnectionInfo } from '../types';
import { roundsOf } from './round';
import { hasPhotos, photoUrl, type Frame } from './types';

/** The addresses of the pinned photos, round by round; undefined if there are none. */
export function framePhotos(connection: string, frame: Frame) {
	if (!hasPhotos(frame)) return undefined;
	const idsOf = roundsOf(frame);
	return (round: number) => idsOf(round).map((id) => photoUrl(connection, id, 'preview'));
}

/** The pinned photos for the ambient screen, asked for anew; undefined if there are none. */
export const wallpaper = async (connection: ConnectionInfo) =>
	framePhotos(connection.id, await getAmbientFrame(connection.id));
