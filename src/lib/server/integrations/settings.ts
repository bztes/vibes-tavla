/**
 * All the core does for an integration's settings: read and write its row. Which settings there are,
 * checking and testing them, and the form are the integration's own (`#lib/integrations/<id>/*.remote.ts`
 * and `Settings.svelte`).
 */
import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { and, eq, max } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { connection } from '#lib/server/db/schema.js';
import { ICON_KEYS } from '#lib/icons.js';
import { text } from '#lib/server/validation.js';
import type { IntegrationId } from '#lib/integrations/types.js';
import { listConnections } from '#lib/remote/connections.remote.js';

/** What every settings form sends besides the integration's own fields: spread into its schema. */
export const SettingsBase = {
	/** none for a new connection */
	id: v.optional(v.string()),
	name: v.pipe(text(40), v.nonEmpty('Enter a name')),
	icon: v.pipe(
		v.string(),
		v.check((icon) => (ICON_KEYS as string[]).includes(icon), 'Pick an icon')
	)
};

interface Settings<C> {
	name: string;
	icon: string;
	/** the integration's own settings, secrets included: never send them to the browser as they are */
	config: C;
}

/** The settings of a connection; 404 if there is none, or it is not of `integration`. */
export async function getSettings<C>(
	id: string,
	integration?: IntegrationId
): Promise<Settings<C> & { integration: string }> {
	const [row] = await db
		.select({
			integration: connection.integration,
			name: connection.name,
			icon: connection.icon,
			config: connection.config
		})
		.from(connection)
		.where(eq(connection.id, id));
	if (!row || (integration && row.integration !== integration))
		error(404, 'This connection no longer exists');
	return { ...row, config: row.config as C };
}

/**
 * A secret as given, or, left empty, the one stored with the connection being changed (empty
 * for a new one). `message`: what to ask for when there is none.
 */
export async function keepSecret<C>(
	id: string | undefined,
	integration: IntegrationId,
	key: keyof C & string,
	given: string,
	message?: string
): Promise<string> {
	const secret =
		given || (id ? String((await getSettings<C>(id, integration)).config[key] ?? '') : '');
	if (!secret && message) error(400, message);
	return secret;
}

/**
 * Stores the settings of a connection: a new one (no id) is added at the end of the dock; one
 * that is gone, or not of `integration`, is a 404. Resolves with the connection's id.
 */
export async function setSettings<C extends object>(
	integration: IntegrationId,
	{ id, name, icon, config: given }: Settings<C> & { id?: string }
): Promise<string> {
	const config = given as Record<string, string>;
	if (id) {
		const [row] = await db
			.update(connection)
			.set({ name, icon, config })
			.where(and(eq(connection.id, id), eq(connection.integration, integration)))
			.returning({ id: connection.id });
		if (!row) error(404, 'This connection no longer exists');
	} else {
		const [last] = await db.select({ sort: max(connection.sort) }).from(connection);
		const [row] = await db
			.insert(connection)
			.values({ integration, name, icon, config, sort: (last?.sort ?? -1) + 1 })
			.returning({ id: connection.id });
		id = row.id;
	}
	void listConnections().refresh();
	return id;
}
