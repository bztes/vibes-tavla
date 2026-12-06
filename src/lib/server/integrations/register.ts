/**
 * Where integrations register their server side, like their client side in
 * `#lib/integrations/register`: an integration's `index.server.ts` calls `register({ id, media })` once
 * as it loads. Only integrations that have something for the core register here. Read them through
 * `./index`, which loads every integration first.
 */
import type { ServerIntegration } from './types';

/** the registered server sides by id; complete only once `./index` has loaded */
export const registered = new Map<string, ServerIntegration>();

/** Registers the server side of an integration; one registered twice fails (outside dev). */
export function register(server: ServerIntegration): void {
	// in dev an edit runs an integration's index.server.ts again, but not this module: it replaces itself
	if (registered.has(server.id) && !import.meta.env.DEV)
		throw new Error(`${server.id}: registered twice`);
	registered.set(server.id, server);
}
