/**
 * The client side of every integration. Each integration folder (`./<integration>/`, or
 * `#lib/plugins/<integration>/` for an installed plugin) has an `index.ts` that registers the integration
 * (`register({ id, label, …, Settings, View, … })` of `./register`); they are loaded here by glob,
 * so a new integration only adds its folder. A folder that registers no integration or one of another
 * name fails when this module loads.
 */
import type { Component } from 'svelte';
import { registered } from './register';
import type { ConnectionInfo, IntegrationInfo } from './types';

/**
 * What an integration's settings form gets. It loads, checks, tests and saves its settings itself,
 * through its own remote functions; the core only stores them (`#lib/server/integrations/settings`).
 */
export interface SettingsProps {
	/** the connection to edit; none: a new one. A new form is mounted for each. */
	id?: string;
	/** called once saved, with the name it was saved as */
	onsaved: (name: string) => void;
	/** back to the choice of integration (new connections) */
	onback?: () => void;
}

/** An integration: what it says about itself, and its features. */
export interface Integration extends IntegrationInfo {
	/** the whole settings form, in the settings dialog */
	Settings: Component<SettingsProps>;
	/** the full-screen view */
	View: Component<{ connection: ConnectionInfo }>;
	/** the tile on the home screen (a <HomeTile> with a live glance); without one, icon and name */
	Tile?: Component<{ connection: ConnectionInfo }>;
	/**
	 * image addresses for the ambient screen's slideshow, in the order to show them; the photos of
	 * all connections that have some play one after another. Asked for each time the ambient
	 * screen opens, and every few minutes while it is open.
	 */
	ambientPhotos?: (connection: ConnectionInfo) => Promise<string[]>;
	/**
	 * a small glance on the ambient screen, white on the background, in an <AmbientTap>; nothing
	 * while nothing is up
	 */
	Glance?: Component<{ connection: ConnectionInfo }>;
	/** always mounted in the dashboard layout, with all connections of the integration */
	Services?: Component<{ connections: ConnectionInfo[] }>;
}

// each one registers itself as it loads; a bare statement, so the bundler keeps the imports
import.meta.glob(['./*/index.ts', '../plugins/*/index.ts'], { eager: true });
// the same files again, lazily, only for the names of their folders
const folders = Object.keys(import.meta.glob(['./*/index.ts', '../plugins/*/index.ts'])).map(
	(path) => path.split('/').at(-2)!
);

const unregistered = folders.filter((folder) => !registered.has(folder));
if (unregistered.length)
	throw new Error(`No integration of the same name registered by ${unregistered.join(', ')}`);

for (const { id } of registered.values())
	if (!folders.includes(id)) throw new Error(`${id}: registered outside its folder`);

/** Every integration of this build, by label. */
export const INTEGRATIONS: readonly Integration[] = [...registered.values()].sort((a, b) =>
	a.label.localeCompare(b.label)
);

/** An integration as stored (a row can name one this build does not have). */
export const partsOf = (integration: string): Integration | undefined =>
	registered.get(integration);

/** The integrations that need something on every screen, with their Services. */
export const SERVICES = INTEGRATIONS.flatMap(({ id, Services }) =>
	Services ? [{ integration: id, Services }] : []
);
