/**
 * A media item for a device that fetches it itself, such as a receiver: no login, the link's token is
 * the permission (`#lib/services/media/links.server`).
 */
import { error } from '@sveltejs/kit';
import { resolveLink } from '#lib/services/media/links.server.js';
import { proxyMedia } from '#lib/services/media/proxy.server.js';
import { DLNA_FEATURES } from '#lib/integrations/dlna/upnp.server.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request, url }) => {
	const link = resolveLink(params.token) ?? error(404, 'Not found');
	const res = await proxyMedia(
		link.connection,
		link.kind,
		link.item,
		new URL(link.search, url),
		request
	);
	// DLNA receivers ask what they may do with it (seek by bytes) and refuse to play without an answer
	if (request.headers.has('getcontentfeatures.dlna.org'))
		res.headers.set('contentFeatures.dlna.org', DLNA_FEATURES);
	res.headers.set(
		'transferMode.dlna.org',
		request.headers.get('transfermode.dlna.org') ?? 'Streaming'
	);
	return res;
};
