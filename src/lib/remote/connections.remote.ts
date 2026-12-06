import * as v from 'valibot';
import { asc, eq } from 'drizzle-orm';
import { command, query } from '$app/server';
import { db } from '#lib/server/db/index.js';
import { connection } from '#lib/server/db/schema.js';
import { requireAdmin } from '#lib/server/auth.js';
import type { ConnectionInfo } from '#lib/integrations/types.js';

/** All connections in dock order. Public: every tablet needs them; no settings in here. */
export const listConnections = query(
	async (): Promise<ConnectionInfo[]> =>
		await db
			.select({
				id: connection.id,
				integration: connection.integration,
				name: connection.name,
				icon: connection.icon
			})
			.from(connection)
			.orderBy(asc(connection.sort), asc(connection.createdAt))
);

export const deleteConnection = command(v.string(), async (id) => {
	requireAdmin();
	await db.delete(connection).where(eq(connection.id, id));
	void listConnections().refresh();
});

/** Moves a connection one place up or down in the dock. */
export const moveConnection = command(
	v.object({ id: v.string(), direction: v.picklist(['up', 'down']) }),
	async ({ id, direction }) => {
		requireAdmin();
		const ids = (
			await db
				.select({ id: connection.id })
				.from(connection)
				.orderBy(asc(connection.sort), asc(connection.createdAt))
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
		void listConnections().refresh();
	}
);
