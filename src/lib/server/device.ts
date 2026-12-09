/**
 * Devices and the settings of each user on them: the PIN unlock, the idle timers, theme and color
 * scheme. Another user logging in on the same tablet gets their own.
 */
import { error } from '@sveltejs/kit';
import { and, desc, eq, notExists } from 'drizzle-orm';
import { getRequestEvent } from '$app/server';
import { db } from './db';
import { device, user, userDevice } from './db/schema';
import { hashToken, newToken, setTokenCookie } from './token';

const DEVICE_COOKIE = 'tavla_device';
/** browsers cap cookies at 400 days; `useDevice` renews it */
const COOKIE_DAYS = 400;
const HOUR = 3_600_000;

/** A user on a device */
export type UserDevice = typeof userDevice.$inferSelect;
export type UserDeviceKey = Pick<UserDevice, 'userId' | 'deviceId'>;
export type UserDevicePatch = Partial<
	Pick<
		UserDevice,
		'unlockedUntil' | 'ambientAfter' | 'homeAfter' | 'screenOffAfter' | 'theme' | 'scheme'
	>
>;

const byKey = (key: UserDeviceKey) =>
	and(eq(userDevice.userId, key.userId), eq(userDevice.deviceId, key.deviceId));

const setCookie = (token: string) =>
	setTokenCookie(DEVICE_COOKIE, token, { maxAge: COOKIE_DAYS * 86_400 });

/**
 * Gives this browser its device cookie at login, so the requests it then sends at the same time
 * all carry it and share one device. The device itself is added with the first request after.
 */
export function ensureDeviceCookie() {
	if (!getRequestEvent().cookies.get(DEVICE_COOKIE)) setCookie(newToken());
}

/** The device of this request by its cookie, added on its first request with a login. */
async function thisDevice() {
	let token = getRequestEvent().cookies.get(DEVICE_COOKIE);
	// logins from before devices had cookies
	if (!token) {
		token = newToken();
		setCookie(token);
	}
	const tokenHash = hashToken(token);
	const find = () => db.select().from(device).where(eq(device.tokenHash, tokenHash));
	let [row] = await find();
	if (!row) {
		// a request sent at the same time may have added it already
		await db
			.insert(device)
			.values({ tokenHash, name: deviceName(getRequestEvent().request.headers.get('user-agent')) })
			.onConflictDoNothing();
		[row] = await find();
		if (!row) error(500, 'Could not add the device');
	}
	return { row, token };
}

/**
 * The settings of the logged-in user on this device, added on their first request here;
 * otherwise noted as in use (at most hourly), with the cookie renewed.
 */
export async function useDevice(userId: string): Promise<UserDevice> {
	const { row, token } = await thisDevice();
	const key = { userId, deviceId: row.id };
	const now = new Date();
	const [current] = await db.select().from(userDevice).where(byKey(key));
	if (!current) {
		// a request sent at the same time may have added it already
		const [created] = await db
			.insert(userDevice)
			.values({ ...key, lastSeenAt: now })
			.onConflictDoUpdate({
				target: [userDevice.userId, userDevice.deviceId],
				set: { lastSeenAt: now }
			})
			.returning();
		if (!created) error(500, 'Could not add the device');
		return created;
	}
	if (now.getTime() - current.lastSeenAt.getTime() < HOUR) return current;
	await db.update(userDevice).set({ lastSeenAt: now }).where(byKey(key));
	setCookie(token);
	return { ...current, lastSeenAt: now };
}

/** The settings of this user on this device; every logged-in request has them. */
export function currentDevice() {
	const current = getRequestEvent().locals.device;
	if (!current) error(401, 'Not logged in');
	return current;
}

/** True when the key is the logged-in user on this device. */
export const isCurrent = (key: UserDeviceKey) => {
	const current = getRequestEvent().locals.device;
	return current?.userId === key.userId && current.deviceId === key.deviceId;
};

/** Changes the settings of a user on a device; this request's too if it is that one. */
export async function updateDevice(key: UserDeviceKey, patch: UserDevicePatch) {
	const [row] = await db.update(userDevice).set(patch).where(byKey(key)).returning();
	if (!row) error(404, 'Device not found');
	if (isCurrent(key)) getRequestEvent().locals.device = row;
}

/** Changes the settings of a user on every device (lock everywhere …). */
export async function updateAllDevices(patch: UserDevicePatch, userId: string) {
	await db.update(userDevice).set(patch).where(eq(userDevice.userId, userId));
	const { locals } = getRequestEvent();
	if (locals.device?.userId === userId) locals.device = { ...locals.device, ...patch };
}

/** Users on devices, most recently used first; all or those of one user. */
export async function listDevices(userId?: string) {
	return db
		.select({
			deviceId: userDevice.deviceId,
			userId: userDevice.userId,
			name: device.name,
			username: user.username,
			ambientAfter: userDevice.ambientAfter,
			homeAfter: userDevice.homeAfter,
			screenOffAfter: userDevice.screenOffAfter,
			theme: userDevice.theme,
			scheme: userDevice.scheme,
			unlockedUntil: userDevice.unlockedUntil,
			lastSeenAt: userDevice.lastSeenAt
		})
		.from(userDevice)
		.innerJoin(device, eq(userDevice.deviceId, device.id))
		.innerJoin(user, eq(userDevice.userId, user.id))
		.where(userId ? eq(userDevice.userId, userId) : undefined)
		.orderBy(desc(userDevice.lastSeenAt));
}

export async function renameDevice(deviceId: string, name: string) {
	await db.update(device).set({ name }).where(eq(device.id, deviceId));
}

/**
 * Forgets the user's settings on a device; they get the defaults again with their next request
 * there. A device nobody uses any more goes too.
 */
export async function forgetDevice(key: UserDeviceKey) {
	await db.transaction(async (tx) => {
		await tx.delete(userDevice).where(byKey(key));
		await tx
			.delete(device)
			.where(
				and(
					eq(device.id, key.deviceId),
					notExists(tx.select().from(userDevice).where(eq(userDevice.deviceId, device.id)))
				)
			);
	});
}

const BROWSERS = [
	['Edg/', 'Edge'],
	['OPR/', 'Opera'],
	['Firefox/', 'Firefox'],
	['; wv)', 'Tavla app'],
	['Chrome/', 'Chrome'],
	['Safari/', 'Safari']
];

const SYSTEMS = [
	['iPhone', 'iPhone'],
	['iPad', 'iPad'],
	['Android', 'Android'],
	['Mac OS', 'macOS'],
	['Windows', 'Windows'],
	['CrOS', 'ChromeOS'],
	['Linux', 'Linux']
];

/** Names a device after its browser and system, e.g. "Firefox on Linux", from its user agent. */
function deviceName(userAgent: string | null) {
	const find = (names: string[][]) => names.find(([token]) => userAgent?.includes(token))?.[1];
	return `${find(BROWSERS) ?? 'Browser'} on ${find(SYSTEMS) ?? 'unknown system'}`;
}
