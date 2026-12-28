/**
 * The wallpaper service: image addresses of a connection for the ambient screen's slideshow,
 * for each of its rounds, in the order to show them (the same for the same round); the photos of
 * all connections that have some play one after another (<Wallpapers>). Asked for each time the
 * ambient screen opens, and every few minutes while it is open.
 */
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

/** The photos of a round of the slideshow; a connection without photos gives none of these. */
export type Rounds = (round: number) => string[];

export const wallpaperService = new Service<
	(connection: ConnectionInfo) => Promise<Rounds | undefined>
>('wallpaper');
