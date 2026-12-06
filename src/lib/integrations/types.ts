/** The shapes shared by every integration, on the client and the server. */
import type { IconKey } from '#lib/icons.js';

/** What an integration says about itself, as the first thing its `index.ts` registers. */
export interface IntegrationInfo {
	/** the integration's id, the name of its folder: lowercase letters, digits and dashes */
	id: string;
	label: string;
	/** one sentence for the list of integrations */
	description: string;
	/** an icon of `#lib/icons.ts` */
	icon: IconKey;
	/** the plugin's own version (plugins only) */
	version?: string;
	/** the versions of vibes-tavla the plugin works with, a semver range (plugins only) */
	app?: string;
}

/** The id of an integration; a stored connection can name one this build does not have. */
export type IntegrationId = string;

/** What every tablet gets to know about a connection. */
export interface ConnectionInfo {
	id: string;
	integration: IntegrationId;
	name: string;
	icon: string;
}
