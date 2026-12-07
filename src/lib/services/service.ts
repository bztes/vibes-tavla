/**
 * A service of the core that integrations register a part with: one part per integration, such as
 * its tile (`./tile`) or the media it serves (`./media`). Each service has a folder of its own here,
 * with what it shows or does with the parts. Shared by the client and the server.
 */
import type { IntegrationId } from '#lib/integrations/types.js';

export class Service<T> {
	readonly #parts = new Map<IntegrationId, T>();

	/** @param name what a part is, for errors: "tile", "media" */
	constructor(readonly name: string) {}

	/** Registers an integration's part; one registered twice fails (outside dev). */
	register(integration: IntegrationId, part: T): void {
		// in dev an edit runs an integration's index.ts again, but not this module: it replaces itself
		if (this.#parts.has(integration) && !import.meta.env.DEV)
			throw new Error(`${integration}: ${this.name} registered twice`);
		this.#parts.set(integration, part);
	}

	/** The part of an integration as stored (a row can name one this build does not have). */
	of(integration: IntegrationId): T | undefined {
		return this.#parts.get(integration);
	}

	/** The integrations that registered a part, and their parts. */
	get all(): [IntegrationId, T][] {
		return [...this.#parts];
	}
}
