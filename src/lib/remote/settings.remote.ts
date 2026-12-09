import * as v from 'valibot';
import { getRequestEvent, query } from '$app/server';
import { apkInfo } from '#lib/server/android.js';
import { qrSvg } from '#lib/server/totp.js';
import { DEVICE_DEFAULTS, type DeviceSettings } from '#lib/types.js';

/**
 * Theme, color scheme and idle timers of the logged-in user on this device; change them with
 * `setDeviceSettings`. Public: the login pages get the defaults.
 */
export const getDeviceSettings = query((): Promise<DeviceSettings> => {
	const { theme, scheme, ambientAfter, homeAfter, screenOffAfter } =
		getRequestEvent().locals.device ?? DEVICE_DEFAULTS;
	return Promise.resolve({ theme, scheme, ambientAfter, homeAfter, screenOffAfter });
});

/**
 * Download link and QR code of the Android app, or null if this build has none.
 * Takes the page's origin: queries may not read `event.url`.
 */
export const getApkDownload = query(v.pipe(v.string(), v.url()), async (origin) => {
	if (!(await apkInfo())) return null;
	const url = new URL('/tavla.apk', origin).href;
	return { url, qr: qrSvg(url) };
});

/** versionCode of the Android app this server offers, or null if this build has none. Public. */
export const getApkVersion = query(async () => (await apkInfo())?.versionCode ?? null);
