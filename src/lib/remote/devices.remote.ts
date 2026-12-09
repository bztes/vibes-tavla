/**
 * Settings of users on devices: users configure their own on every device they use, admins those
 * of everyone. Like every setting only while the PIN is unlocked.
 */
import * as v from 'valibot';
import { error } from '@sveltejs/kit';
import { command, getRequestEvent, query } from '$app/server';
import { settingsScope } from '#lib/server/auth.js';
import {
	currentDevice,
	forgetDevice as forget,
	isCurrent,
	listDevices,
	renameDevice as rename,
	updateDevice,
	type UserDeviceKey,
	type UserDevicePatch
} from '#lib/server/device.js';
import { AMBIENT_AFTER, HOME_AFTER, SCHEME_IDS, SCREEN_OFF_AFTER, THEMES } from '#lib/types.js';
import { getAdminState } from './auth.remote.js';
import { getDeviceSettings } from './settings.remote.js';
import { getVisibility } from './visibility.remote.js';

const key = { userId: v.string(), deviceId: v.string() };

/** Turns away the settings of other users (admins may change everyone's). */
function guard(k: UserDeviceKey) {
	const { own } = settingsScope();
	if (own && k.userId !== own) error(404, 'Device not found');
}

export const getDevices = query(async () => {
	const { own } = settingsScope();
	const here = getRequestEvent().locals.device?.deviceId;
	const now = Date.now();
	return (await listDevices(own)).map(({ unlockedUntil, ...d }) => ({
		...d,
		current: isCurrent(d),
		thisDevice: d.deviceId === here,
		unlocked: (unlockedUntil?.getTime() ?? 0) > now
	}));
});

async function change(k: UserDeviceKey, patch: UserDevicePatch) {
	guard(k);
	await updateDevice(k, patch);
	void getDevices().refresh();
	// this tablet follows at once when its settings changed
	if (isCurrent(k)) {
		void getDeviceSettings().refresh();
		if ('unlockedUntil' in patch) void getAdminState().refresh();
	}
}

/** The name is the device's, the same for everyone who uses it; only admins change it. */
export const renameDevice = command(
	v.object({
		deviceId: v.string(),
		name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(60))
	}),
	async ({ deviceId, name }) => {
		if (settingsScope().own) error(403, 'Only admins can rename devices');
		await rename(deviceId, name);
		void getDevices().refresh();
		void getVisibility().refresh();
	}
);

/** Changes settings of a user on a device; without `device` those of the user on this one. */
export const setDeviceSettings = command(
	v.object({
		device: v.optional(v.object(key)),
		ambientAfter: v.optional(v.picklist(AMBIENT_AFTER)),
		homeAfter: v.optional(v.picklist(HOME_AFTER)),
		screenOffAfter: v.optional(v.picklist(SCREEN_OFF_AFTER)),
		theme: v.optional(v.picklist(THEMES)),
		scheme: v.optional(v.picklist(SCHEME_IDS))
	}),
	({ device, ...patch }) => change(device ?? currentDevice(), patch)
);

/** Locks settings for a user on a device; they need the PIN again there. */
export const lockDevice = command(v.object(key), (k) => change(k, { unlockedUntil: null }));

export const forgetDevice = command(v.object(key), async (k) => {
	guard(k);
	await forget(k);
	void getDevices().refresh();
	// the device columns on the connections page
	void getVisibility().refresh();
});
