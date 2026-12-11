/**
 * A media item for a device that fetches it itself, such as a TV: no login, the link's token is the
 * permission (`#lib/services/media/links.server`).
 */
import { error } from '@sveltejs/kit';
import { resolveLink } from '#lib/services/media/links.server.js';
import { proxyMedia } from '#lib/services/media/proxy.server.js';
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
	for (const [name, value] of Object.entries(link.headers?.(request) ?? {}))
		res.headers.set(name, value);
	return res;
};
