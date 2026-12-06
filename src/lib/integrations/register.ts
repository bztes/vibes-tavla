/**
 * Where integrations register their client side: each `./<integration>/index.ts` (or
 * `#lib/plugins/<integration>/index.ts`) calls `register({ id, label, …, Settings, View, … })` once,
 * with what it says about itself and its features. Read them through `./registry`, which loads
 * every integration first.
 */
import type { Integration } from './registry';

/** the registered integrations by id; complete only once `./registry` has loaded */
export const registered = new Map<string, Integration>();

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Registers an integration. An id that is not valid or is registered twice (outside dev), an empty label,
 * description or icon, or an integration without `Settings` and `View`, fail.
 */
export function register(integration: Integration): void {
	const { id, label, description, icon, Settings, View } = integration;
	if (!ID.test(id)) throw new Error(`${id}: an id is lowercase letters, digits and dashes`);
	// in dev an edit runs an integration's index.ts again, but not this module: it replaces itself
	if (registered.has(id) && !import.meta.env.DEV) throw new Error(`${id}: registered twice`);
	for (const [key, value] of Object.entries({ label, description, icon }))
		if (!value.trim()) throw new Error(`${id}: ${key} is empty`);
	if (!Settings || !View) throw new Error(`${id}: no Settings or View registered`);
	registered.set(id, integration);
}
