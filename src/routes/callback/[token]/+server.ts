/**
 * A device outside calls the server back, any method (see `#lib/server/callbacks`). No login:
 * the token is the permission.
 */
import { callbackHandler } from '#lib/server/callbacks.js';
import type { RequestHandler } from './$types';

export const fallback: RequestHandler = ({ params, request }) => {
	const handle = callbackHandler(params.token);
	return handle ? handle(request) : new Response(null, { status: 404 });
};
