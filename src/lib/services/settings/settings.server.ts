/**
 * All the core does for an integration's settings: read and write its row. Which settings there are,
 * checking and testing them, and the form are the integration's own (`#lib/integrations/<id>/*.remote.ts`
 * and `Settings.svelte`).
 */
import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import * as v from 'valibot';
import { and, eq, max, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { connection, userDeviceConnection } from '#lib/server/db/schema.js';
import { ICON_KEYS } from '#lib/icons.js';
import { text } from '#lib/server/validation.js';
import { isUnlocked } from '#lib/server/auth.js';
import { publish } from '#lib/server/events.js';
import { setShown, shownOn } from '#lib/server/visibility.js';
import { connectionsChanged, requireEditable } from '#lib/server/connections.js';
import { requireUser } from '#lib/server/login.js';
import type { IntegrationId } from '#lib/integrations/types.js';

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

/** The device of the request; none outside of one (the server's own work, see `#lib/services/watch/watch.server`). */
function requestDevice() {
	try {
		return getRequestEvent().locals.device;
	} catch {
		return null;
	}
}

/**
 * The settings of a connection; 404 if there is none, it is not of `integration`, or it is hidden
 * for the user on this device (unless settings are unlocked, to change it). Outside of a request,
 * for the server's own work, every connection's.
 */
export async function getSettings<C>(
	id: string,
	integration?: IntegrationId
): Promise<Settings<C> & { integration: string }> {
	const here = requestDevice();
	const [row] = await db
		.select({
			integration: connection.integration,
			name: connection.name,
			icon: connection.icon,
			config: connection.config,
			// whether it is shown here, in the same query
			shown: userDeviceConnection.connectionId
		})
		.from(connection)
		.leftJoin(userDeviceConnection, here ? shownOn(here) : sql`0`)
		.where(eq(connection.id, id));
	if (!row || (integration && row.integration !== integration))
		error(404, 'This connection no longer exists');
	const { shown, ...settings } = row;
	if (here && !isUnlocked() && !shown) error(404, 'This connection is not shown on this device');
	return { ...settings, config: settings.config as C };
}

/** The settings of a connection to change them: its owner's and admins' only. */
export async function ownSettings<C>(id: string, integration: IntegrationId) {
	await requireEditable(id);
	return getSettings<C>(id, integration);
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
		given || (id ? String((await ownSettings<C>(id, integration)).config[key] ?? '') : '');
	if (!secret && message) error(400, message);
	return secret;
}

/**
 * Stores the settings of a connection: a new one (no id) is added at the end of the dock, owned by
 * the user adding it and shown for them on this device; one that is gone, or not of `integration`, is a 404, and one of someone else
 * a 403 (but for admins). Resolves with the connection's id.
 */
export async function setSettings<C extends object>(
	integration: IntegrationId,
	{ id, name, icon, config: given }: Settings<C> & { id?: string }
): Promise<string> {
	const config = given as Record<string, unknown>;
	if (id) {
		await requireEditable(id);
		const [row] = await db
			.update(connection)
			.set({ name, icon, config })
			.where(and(eq(connection.id, id), eq(connection.integration, integration)))
			.returning({ id: connection.id });
		if (!row) error(404, 'This connection no longer exists');
		// what the tablets show of the connection may depend on its settings
		publish(id);
	} else {
		const me = requireUser();
		const [last] = await db.select({ sort: max(connection.sort) }).from(connection);
		const [row] = await db
			.insert(connection)
			.values({
				integration,
				name,
				icon,
				config,
				ownerId: me.id,
				sort: (last?.sort ?? -1) + 1
			})
			.returning({ id: connection.id });
		id = row.id;
		// shown right away for whoever added it, on the device they added it on
		const here = getRequestEvent().locals.device;
		if (here?.userId === me.id) await setShown(me.id, [id], [here.deviceId], true);
	}
	connectionsChanged();
	return id;
}
