/**
 * Media of a connection (songs and covers of Subsonic, thumbnails and videos of Immich).
 * The dashboard adds the credentials, so they never reach the browser. What each integration
 * serves is the `media` it registered (`#lib/services/media`).
 */
import { proxyMedia } from '#lib/services/media/proxy.server.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, request, url }) =>
	proxyMedia(params.connection, params.kind, params.item, url, request);
