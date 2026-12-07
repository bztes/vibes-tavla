/**
 * Notifications the server holds for all tablets: an integration opens one when something happens
 * (a calendar reminder is due, new photos came), every tablet that shows the connection shows it,
 * and closing it on one closes it on all. The tablets learn of changes through `./events`.
 */
import { and, eq, sql } from 'drizzle-orm';
import { db } from './db';
import { connection, notification, userDeviceConnection } from './db/schema';
import { publish } from './events';
import type { UserDeviceKey } from './device';
import { shownOn } from './visibility';
import type { NotificationAction, NotificationInfo } from '#lib/integrations/types.js';

/** What a notification shows, all of it made here: the tablets show it as it is. */
export interface NotificationContent {
	title: string;
	description?: string | null;
	/** URL of a picture shown in place of the icon */
	image?: string | null;
	/** where a tap on it leads */
	action?: NotificationAction | null;
	/** the integration's own, handed to `content` of a later change; tablets do not get it */
	data?: Record<string, unknown> | null;
}

const byKey = (connectionId: string, key: string) =>
	and(eq(notification.connectionId, connectionId), eq(notification.key, key));

/**
 * Opens the notification of `key`, or changes it while it is still open: then the tablets ring
 * again. `content` can be a function of the open one's `data` (undefined if none), to add to it.
 */
export async function openNotification(
	connectionId: string,
	key: string,
	content: NotificationContent | ((data?: Record<string, unknown> | null) => NotificationContent)
) {
	if (typeof content === 'function') {
		const [open] = await db
			.select({ data: notification.data })
			.from(notification)
			.where(byKey(connectionId, key));
		content = content(open?.data);
	}
	const values = {
		title: content.title,
		description: content.description ?? null,
		image: content.image ?? null,
		action: content.action ?? null,
		data: content.data ?? null,
		updatedAt: new Date()
	};
	await db
		.insert(notification)
		.values({ connectionId, key, ...values })
		.onConflictDoUpdate({ target: [notification.connectionId, notification.key], set: values });
	publish('notifications');
}

/** Closes a notification on every tablet. */
export async function closeNotification(id: string) {
	const closed = await db
		.delete(notification)
		.where(eq(notification.id, id))
		.returning({ id: notification.id });
	if (closed.length) publish('notifications');
}

/** Closes the notifications of a connection whose key starts with `prefix`. */
export async function closeNotifications(connectionId: string, prefix: string) {
	const closed = await db
		.delete(notification)
		.where(
			and(
				eq(notification.connectionId, connectionId),
				sql`substr(${notification.key}, 1, ${prefix.length}) = ${prefix}`
			)
		)
		.returning({ id: notification.id });
	if (closed.length) publish('notifications');
}

/** The open notifications of the connections shown for the user on the device, oldest first. */
export async function notificationsOn(device: UserDeviceKey): Promise<NotificationInfo[]> {
	const rows = await db
		.select({
			id: notification.id,
			connection: notification.connectionId,
			title: notification.title,
			description: notification.description,
			image: notification.image,
			action: notification.action,
			updatedAt: notification.updatedAt
		})
		.from(notification)
		.innerJoin(connection, eq(connection.id, notification.connectionId))
		.innerJoin(userDeviceConnection, shownOn(device))
		.orderBy(notification.updatedAt);
	return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.getTime() }));
}
