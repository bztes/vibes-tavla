/** Which connections a user sees on which device: those switched on there, nothing else. */
import { and, eq, inArray } from 'drizzle-orm';
import { db, type Tx } from './db';
import { connection, userDeviceConnection } from './db/schema';
import type { UserDeviceKey } from './device';
import { placeOf, type Choices } from '#lib/visibility.js';

/** Join condition: the connection is shown for the user on the device. */
export const shownOn = ({ userId, deviceId }: UserDeviceKey) =>
	and(
		eq(userDeviceConnection.connectionId, connection.id),
		eq(userDeviceConnection.userId, userId),
		eq(userDeviceConnection.deviceId, deviceId)
	);

/** What is shown where, for one user or (without) everyone: see `Choices`. */
export async function choicesOf(userId?: string): Promise<Choices> {
	const rows = await db
		.select()
		.from(userDeviceConnection)
		.where(userId ? eq(userDeviceConnection.userId, userId) : undefined);
	const shown: Choices = {};
	for (const r of rows) (shown[placeOf(r.userId, r.deviceId)] ??= []).push(r.connectionId);
	return shown;
}

/** Shows or hides connections for a user on devices. */
export async function setShown(
	userId: string,
	connectionIds: string[],
	deviceIds: string[],
	shown: boolean,
	q: Tx | typeof db = db
) {
	if (!connectionIds.length || !deviceIds.length) return;
	if (shown) {
		await q
			.insert(userDeviceConnection)
			.values(
				deviceIds.flatMap((deviceId) =>
					connectionIds.map((connectionId) => ({ userId, deviceId, connectionId }))
				)
			)
			.onConflictDoNothing();
	} else {
		await q
			.delete(userDeviceConnection)
			.where(
				and(
					eq(userDeviceConnection.userId, userId),
					inArray(userDeviceConnection.deviceId, deviceIds),
					inArray(userDeviceConnection.connectionId, connectionIds)
				)
			);
	}
}
