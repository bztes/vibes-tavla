/** Connections: who may change them, and the order of the dock. */
import { error } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { db } from './db';
import { connection } from './db/schema';
import { requireAdmin } from './auth';
import { requireUser, type SessionUser } from './login';
import { hasConnections, listConnections } from '#lib/remote/connections.remote.js';
import { getVisibility } from '#lib/remote/visibility.remote.js';

/** The order of the dock, the same for everyone. */
export const dockOrder = [asc(connection.sort), asc(connection.createdAt)] as const;

/** Whether the user may change a connection with this owner. */
export const canEdit = (me: SessionUser, ownerId: string | null) =>
	me.role === 'admin' || ownerId === me.id;

/** Turns away users who neither own the connection nor are admins; 404 if it is gone. */
export async function requireEditable(id: string) {
	requireAdmin();
	const me = requireUser();
	const [row] = await db
		.select({ ownerId: connection.ownerId })
		.from(connection)
		.where(eq(connection.id, id));
	if (!row) error(404, 'This connection no longer exists');
	if (!canEdit(me, row.ownerId)) error(403, 'Only its owner or an admin can change it');
	return me;
}

/** Refreshes the lists after a change to the connections. */
export function connectionsChanged() {
	void listConnections().refresh();
	void hasConnections().refresh();
	void getVisibility().refresh();
}
