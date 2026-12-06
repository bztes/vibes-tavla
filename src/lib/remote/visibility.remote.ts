/**
 * Which connections show on which devices: users choose their own, admins those of everyone.
 * Like every setting only while the PIN is unlocked.
 */
import * as v from 'valibot';
import { error } from '@sveltejs/kit';
import { eq, inArray } from 'drizzle-orm';
import { command, getRequestEvent, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { connection, user } from '#lib/server/db/schema.js';
import { settingsScope } from '#lib/server/auth.js';
import { canEdit, dockOrder } from '#lib/server/connections.js';
import { listDevices } from '#lib/server/device.js';
import { choicesOf, setShown } from '#lib/server/visibility.js';
import { placeOf } from '#lib/visibility.js';
import { listConnections } from './connections.remote.js';

/** The devices with who uses them, the connections, and what shows where. */
export const getVisibility = query(async () => {
	const { me, own } = settingsScope();
	const here = getRequestEvent().locals.device?.deviceId;
	const [used, connections, choices] = await Promise.all([
		listDevices(own),
		db
			.select({
				id: connection.id,
				integration: connection.integration,
				name: connection.name,
				icon: connection.icon,
				ownerId: connection.ownerId,
				owner: user.username
			})
			.from(connection)
			.leftJoin(user, eq(connection.ownerId, user.id))
			.orderBy(...dockOrder),
		choicesOf(own)
	]);
	return {
		/** one per device, with a column for each user who logged in there */
		devices: [...Map.groupBy(used, (d) => d.deviceId).values()].map((users) => ({
			deviceId: users[0].deviceId,
			name: users[0].name,
			thisDevice: users[0].deviceId === here,
			users: users
				.map(({ userId, username }) => ({ userId, username }))
				.sort((a, b) => a.username.localeCompare(b.username))
		})),
		/** whether the one asking may reorder the dock */
		reorder: me.role === 'admin',
		connections: connections.map(({ ownerId, ...c }) => ({
			...c,
			/** whether the one asking may change it */
			editable: canEdit(me, ownerId)
		})),
		choices
	};
});

/** Shows or hides connections for users on devices; several at once for a whole column. */
export const setVisibility = command(
	v.object({
		connectionIds: v.pipe(v.array(v.string()), v.maxLength(500)),
		places: v.pipe(
			v.array(v.object({ userId: v.string(), deviceId: v.string() })),
			v.maxLength(500)
		),
		shown: v.boolean()
	}),
	async ({ connectionIds, places, shown }) => {
		const { me, own } = settingsScope();
		if (own && places.some((p) => p.userId !== own))
			error(403, 'Only admins can change this for other users');
		// only users on devices they used, and connections there are
		const [used, connections] = await Promise.all([
			listDevices(own),
			connectionIds.length
				? db
						.select({ id: connection.id })
						.from(connection)
						.where(inArray(connection.id, connectionIds))
				: []
		]);
		const known = new Set(used.map((d) => placeOf(d.userId, d.deviceId)));
		const ids = connections.map((c) => c.id);
		const byUser = Map.groupBy(
			places.filter((p) => known.has(placeOf(p.userId, p.deviceId))),
			(p) => p.userId
		);
		await db.transaction(async (tx) => {
			for (const [userId, at] of byUser)
				await setShown(
					userId,
					ids,
					at.map((p) => p.deviceId),
					shown,
					tx
				);
		});
		void getVisibility().refresh();
		if (byUser.has(me.id)) void listConnections().refresh();
	}
);
