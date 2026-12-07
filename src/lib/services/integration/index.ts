/**
 * The integration service: what each integration says about itself. The first thing an
 * integration's `index.ts` registers; its parts then register with the services of the other
 * folders here.
 */
import type { IconKey } from '#lib/icons.js';
import type { IntegrationId } from '#lib/integrations/types.js';
import { Service } from '../service';

export interface IntegrationInfo {
	/** the integration's id, the name of its folder: lowercase letters, digits and dashes */
	id: IntegrationId;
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

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

class IntegrationService {
	readonly #info = new Service<IntegrationInfo>('integration');

	/** An id that is not valid or registered twice (outside dev), or an empty label, description or icon, fail. */
	register(info: IntegrationInfo): void {
		const { id, label, description, icon } = info;
		if (!ID.test(id)) throw new Error(`${id}: an id is lowercase letters, digits and dashes`);
		for (const [key, value] of Object.entries({ label, description, icon }))
			if (!value.trim()) throw new Error(`${id}: ${key} is empty`);
		this.#info.register(id, info);
	}

	of(id: IntegrationId): IntegrationInfo | undefined {
		return this.#info.of(id);
	}

	/** Every integration of this build, by label. */
	get all(): IntegrationInfo[] {
		return this.#info.all.map(([, info]) => info).sort((a, b) => a.label.localeCompare(b.label));
	}
}

export const integrationService = new IntegrationService();
