import * as v from 'valibot';
import { eq } from 'drizzle-orm';
import { command, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { connection, userDeviceConnection } from '#lib/server/db/schema.js';
import { requireAdmin } from '#lib/server/auth.js';
import { connectionsChanged, dockOrder, requireEditable } from '#lib/server/connections.js';
import { requireRoleAdmin } from '#lib/server/login.js';
import { currentDevice } from '#lib/server/device.js';
import { shownOn } from '#lib/server/visibility.js';
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { getVisibility } from './visibility.remote.js';

/** The connections the logged-in user sees on this device, in dock order; no settings in here. */
export const listConnections = query(async (): Promise<ConnectionInfo[]> => {
	return db
		.select({
			id: connection.id,
			integration: connection.integration,
			name: connection.name,
			icon: connection.icon
		})
		.from(connection)
		.innerJoin(userDeviceConnection, shownOn(currentDevice()))
		.orderBy(...dockOrder);
});

/** Whether there are connections at all, shown here or not: for the empty home screen. */
export const hasConnections = query(
	async () => !!(await db.select({ id: connection.id }).from(connection).limit(1)).length
);

export const deleteConnection = command(v.string(), async (id) => {
	await requireEditable(id);
	await db.delete(connection).where(eq(connection.id, id));
	connectionsChanged();
});

/** Moves a connection one place up or down in the dock; admins only, as the order is everyone's. */
export const moveConnection = command(
	v.object({ id: v.string(), direction: v.picklist(['up', 'down']) }),
	async ({ id, direction }) => {
		requireRoleAdmin('Only admins can change the order');
		requireAdmin();
		const ids = (
			await db
				.select({ id: connection.id })
				.from(connection)
				.orderBy(...dockOrder)
		).map((a) => a.id);
		const from = ids.indexOf(id);
		const to = from + (direction === 'up' ? -1 : 1);
		if (from === -1 || to < 0 || to >= ids.length) return;
		[ids[from], ids[to]] = [ids[to], ids[from]];
		await db.transaction(async (tx) => {
			for (const [sort, rowId] of ids.entries()) {
				await tx.update(connection).set({ sort }).where(eq(connection.id, rowId));
			}
		});
		// the order changes, not whether there are any
		void listConnections().refresh();
		void getVisibility().refresh();
	}
);
