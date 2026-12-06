import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { user } from './db/schema';
import { currentDevice, updateAllDevices, updateDevice } from './device';
import { requireUser } from './login';
import { Throttle } from './throttle';
import { UNLOCK_MINUTES } from '#lib/types.js';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

const UNLOCK_TTL = UNLOCK_MINUTES * 60_000;

/** scrypt hash of a PIN or password, with its salt. */
export async function hashSecret(secret: string) {
	const salt = randomBytes(16);
	const hash = await scrypt(secret, salt, 64);
	return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifySecret(secret: string, stored: string) {
	const [algo, salt, hash] = stored.split('$');
	if (algo !== 'scrypt' || !salt || !hash) return false;
	const expected = Buffer.from(hash, 'hex');
	const actual = await scrypt(secret, Buffer.from(salt, 'hex'), expected.length);
	return timingSafeEqual(actual, expected);
}

/** 5 wrong PINs in a row block the pad of that user for a minute. */
const pinThrottle = new Throttle(5, 60_000, 400);

/** Seconds until the PIN pad of the logged-in user accepts input again, 0 when it is not blocked. */
export const blockedSeconds = () => Math.ceil(pinThrottle.blockedMs(requireUser().id) / 1000);

/** The PIN hash of the logged-in user; null until they choose one. */
export async function getPinHash() {
	const [row] = await db
		.select({ pinHash: user.pinHash })
		.from(user)
		.where(eq(user.id, requireUser().id));
	return row?.pinHash ?? null;
}

/** Sets the PIN of a user, the logged-in one by default; null removes it. */
export async function setPin(pin: string | null, userId = requireUser().id) {
	const pinHash = pin === null ? null : await hashSecret(pin);
	await db.update(user).set({ pinHash }).where(eq(user.id, userId));
}

/** Checks the PIN of the logged-in user (its hash, if already read) and counts wrong attempts. */
export async function checkPin(pin: string, stored?: string | null) {
	const wait = blockedSeconds();
	if (wait) error(429, `Too many wrong PINs. Try again in ${wait} s.`);
	if (stored === undefined) stored = await getPinHash();
	const ok = !!stored && (await verifySecret(pin, stored));
	const key = requireUser().id;
	if (ok) pinThrottle.succeed(key);
	else await pinThrottle.fail(key);
	return ok;
}

const unlockedUntil = () => getRequestEvent().locals.device?.unlockedUntil?.getTime() ?? 0;

/** True while settings are unlocked with the PIN for the logged-in user on this device. */
export const isUnlocked = () => unlockedUntil() > Date.now();

/** Unlocks settings on this device. */
export async function unlock() {
	await updateDevice(currentDevice(), { unlockedUntil: new Date(Date.now() + UNLOCK_TTL) });
}

/** Every request while unlocked extends the unlock (at most once a minute). */
export async function extendUnlock() {
	if (isUnlocked() && unlockedUntil() - Date.now() < UNLOCK_TTL - 60_000) await unlock();
}

/** Locks settings on this device; `everywhere` on all devices of a user, the logged-in one by default. */
export async function lock(everywhere = false, userId?: string) {
	const current = getRequestEvent().locals.device;
	if (everywhere) await updateAllDevices({ unlockedUntil: null }, userId ?? requireUser().id);
	else if (current) await updateDevice(current, { unlockedUntil: null });
}

/** Use in every remote function that reads or changes settings. */
export function requireAdmin() {
	if (!isUnlocked()) error(401, 'Settings are locked. Enter the PIN again.');
}

/**
 * For settings of users: the logged-in user (settings unlocked) and whose settings they may see
 * and change, `own` undefined = everyone's (admin).
 */
export function settingsScope() {
	requireAdmin();
	const me = requireUser();
	return { me, own: me.role === 'admin' ? undefined : me.id };
}
