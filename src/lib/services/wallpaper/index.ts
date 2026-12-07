/**
 * The wallpaper service: image addresses of a connection for the ambient screen's slideshow,
 * in the order to show them; the photos of all connections that have some play one after another
 * (<Wallpapers>). Asked for each time the ambient screen opens, and every few minutes while it
 * is open.
 */
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

export const wallpaperService = new Service<(connection: ConnectionInfo) => Promise<string[]>>(
	'wallpaper'
);
