/** Fetches an item a connection serves (`./index.server`) and passes it on, ranges included. */
import { error } from '@sveltejs/kit';
import { getSettings } from '#lib/services/settings/settings.server.js';
import { fetchLenient, fetchService, service } from '#lib/server/integrations/http.js';
import { mediaService } from './index.server';

const PASS_ON = [
	'content-type',
	'content-length',
	'content-range',
	'accept-ranges',
	'cache-control',
	'etag',
	'last-modified'
];

/** The item `kind`/`item` of a connection; `url` carries its options (a cover's size). */
export async function proxyMedia(
	connection: string,
	kind: string,
	item: string,
	url: URL,
	request: Request
): Promise<Response> {
	const { integration, config } = await getSettings<Record<string, string>>(connection);
	const target =
		(await service(async () =>
			mediaService.of(integration)?.(config, kind, item, url, connection)
		)) ?? error(404, 'Not found');
	const get = target.lenient ? fetchLenient : fetchService;

	const range = request.headers.get('range');
	const res = await service(() =>
		get(target.url.href, {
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
}
