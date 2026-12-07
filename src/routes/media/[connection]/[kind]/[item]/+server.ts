/**
 * Media of a connection (songs and covers of Subsonic, thumbnails and videos of Immich).
 * The dashboard adds the credentials, so they never reach the browser. What each integration
 * serves is the `media` it registered (`#lib/services/media`).
 */
import { error } from '@sveltejs/kit';
import { mediaService } from '#lib/services/media/index.server.js';
import { getSettings } from '#lib/services/settings/settings.server.js';
import { fetchService, service } from '#lib/server/integrations/http.js';
import type { RequestHandler } from './$types';

const PASS_ON = [
	'content-type',
	'content-length',
	'content-range',
	'accept-ranges',
	'cache-control',
	'etag',
	'last-modified'
];

export const GET: RequestHandler = async ({ params, request, url }) => {
	const { integration, config } = await getSettings<Record<string, string>>(params.connection);
	const target =
		mediaService.of(integration)?.(config, params.kind, params.item, url) ??
		error(404, 'Not found');

	const range = request.headers.get('range');
	const res = await service(() =>
		fetchService(target.url.href, {
			headers: { ...target.headers, ...(range ? { range } : {}) },
			signal: request.signal
		})
	);
	if (!res.ok || target.isError?.(res)) {
		await res.body?.cancel();
		error(res.status === 401 || res.status === 403 ? 502 : 404, 'Not found');
	}

	const headers = new Headers();
	for (const h of PASS_ON) {
		const value = res.headers.get(h);
		if (value) headers.set(h, value);
	}
	if (target.cache && !headers.has('cache-control')) headers.set('cache-control', target.cache);
	return new Response(res.body, { status: res.status, headers });
};
