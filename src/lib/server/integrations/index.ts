/**
 * The server side of the integrations that have one: an integration folder (`#lib/integrations/<integration>/`,
 * or `#lib/plugins/<integration>/` for an installed plugin) can have an `index.server.ts` that registers
 * it (`register({ id, media })` of `./register`); they are loaded here by glob, like the client side
 * in `#lib/integrations/registry`. An integration registered by a name that is not an integration folder, or
 * registered twice, fail when this module loads.
 */
import { registered } from './register';
import type { ServerIntegration } from './types';

// each one registers itself as it loads; a bare statement, so the bundler keeps the imports
import.meta.glob(['../../integrations/*/index.server.ts', '../../plugins/*/index.server.ts'], {
	eager: true
});
// every integration folder, lazily, only for the names of the folders
const folders = Object.keys(
	import.meta.glob(['../../integrations/*/index.ts', '../../plugins/*/index.ts'])
).map((path) => path.split('/').at(-2)!);

const unknown = [...registered.keys()].filter((integration) => !folders.includes(integration));
if (unknown.length) throw new Error(`No integration folder for ${unknown.join(', ')}`);

/** The server side of an integration as stored (a row can hold one this build does not have). */
export const serverOf = (integration: string): ServerIntegration | undefined =>
	registered.get(integration);
