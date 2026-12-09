import { error, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { ensureDb } from '#lib/server/db/index.js';
import { extendUnlock } from '#lib/server/auth.js';
import { useDevice } from '#lib/server/device.js';
import { startWatching } from '#lib/services/watch/watch.server.js';
import {
	SESSION_COOKIE,
	STAGE_PATHS,
	stageRoute,
	userCount,
	validateSession
} from '#lib/server/login.js';
import { DEVICE_DEFAULTS } from '#lib/types.js';

// every integration that has a server side registers its parts with the server's services as it
// loads: each folder's index.server.ts, loaded by glob so a new integration only adds its folder
import.meta.glob(
	['/src/lib/integrations/*/index.server.ts', '/src/lib/plugins/*/index.server.ts'],
	{
		eager: true
	}
);

/** A remote function's input failed its schema: its first message, for the form that sent it. */
export const handleError: HandleServerError = ({ kind, issues }) => {
	if (kind === 'validation' && issues[0]) return { message: issues[0].message };
};

export const init: ServerInit = async () => {
	if (building) return;
	await ensureDb();
	startWatching();
};

const PUBLIC = ['/login', '/setup'];

/** Open to everyone, no login check at all: the liveness probe (Docker HEALTHCHECK) and the Android app download. */
const OPEN = new Set(['/health', '/tavla.apk']);
/**
 * Also open: media links for TVs, whose token is the permission (`#lib/services/media/links.server`),
 * and the callbacks of devices outside (`#lib/server/callbacks`), likewise.
 */
const OPEN_PREFIXES = ['/cast/', '/callback/'];

/**
 * Remote functions that work without a login: the login forms of `login.remote.ts` (they
 * check the login stage themselves) and `getDeviceSettings`, whose theme and color scheme the root layout
 * needs on the login pages too. Every other remote function is refused here.
 */
const PUBLIC_REMOTE = new Set(['setup', 'login', 'verifyLogin', 'getDeviceSettings']);

/** Name of the remote function a request calls (also no-JS form posts), or null. */
function remoteName(event: RequestEvent) {
	const id = event.isRemoteRequest
		? event.url.pathname.split('/_app/remote/')[1]
		: event.url.searchParams.get('/remote');
	return id ? (id.split('/')[1] ?? '') : null;
}

export const handle: Handle = async ({ event, resolve }) => {
	await ensureDb();
	if (OPEN.has(event.url.pathname) || OPEN_PREFIXES.some((p) => event.url.pathname.startsWith(p)))
		return resolve(event);

	const token = event.cookies.get(SESSION_COOKIE);
	const current = token ? await validateSession(token) : null;
	event.locals.session = current;
	event.locals.user = current?.stage === 'full' ? current.user : null;

	const remote = remoteName(event);
	if (remote !== null) {
		if (!event.locals.user && !PUBLIC_REMOTE.has(remote)) error(401, 'Not logged in');
	} else if (!event.url.pathname.startsWith('/_app')) {
		const path = event.url.pathname;
		const isPublic = PUBLIC.some((p) => path === p || path.startsWith(`${p}/`));
		const pendingRoute = stageRoute(current?.stage);
		// a page load that can be sent to the login page; media, data requests … just get a 401
		const isPage =
			event.request.method === 'GET' &&
			!event.isDataRequest &&
			!!event.request.headers.get('accept')?.includes('text/html');
		if (path === '/logout') {
			// works in every stage (also to cancel a pending login)
		} else if (pendingRoute) {
			// unfinished login: only its own page
			if (path !== pendingRoute) {
				if (!isPage) error(401, 'Not logged in');
				redirect(303, pendingRoute);
			}
		} else if (!event.locals.user) {
			if (!isPublic && !isPage) error(401, 'Not logged in');
			const needsSetup = (await userCount()) === 0;
			if (needsSetup && path !== '/setup') redirect(303, '/setup');
			if (!needsSetup && path === '/setup') redirect(303, '/login');
			if (STAGE_PATHS.includes(path)) redirect(303, '/login');
			if (!isPublic) {
				const back = path + event.url.search;
				redirect(303, back === '/' ? '/login' : `/login?to=${encodeURIComponent(back)}`);
			}
		} else if (isPublic) {
			redirect(303, '/');
		}
	}

	event.locals.device = event.locals.user ? await useDevice(event.locals.user.id) : null;
	await extendUnlock();

	// theme and color scheme are applied before the first paint (see app.html)
	const { theme, scheme } = event.locals.device ?? DEVICE_DEFAULTS;
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%app.theme%', theme).replace('%app.scheme%', scheme)
	});
};
