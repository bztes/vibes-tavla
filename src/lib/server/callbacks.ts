/**
 * Addresses where devices outside call the server back (a receiver telling what changed on it):
 * `/callback/<token>`, open without a login, as the random token is the permission. An
 * integration opens one for as long as it waits for calls.
 */
import { newToken } from '#lib/server/token.js';

type Handler = (request: Request) => Response | Promise<Response>;

const handlers = new Map<string, Handler>();

/** A new callback path; `handle` answers each request to it until `close` is called. */
export function openCallback(handle: Handler) {
	const token = newToken();
	handlers.set(token, handle);
	return { path: `/callback/${token}`, close: () => void handlers.delete(token) };
}

/** What answers calls to `token`, while open. */
export const callbackHandler = (token: string) => handlers.get(token);
