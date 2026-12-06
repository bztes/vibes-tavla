import { redirect } from '@sveltejs/kit';
import { lock } from '#lib/server/auth.js';
import { destroySession } from '#lib/server/login.js';
import type { RequestHandler } from './$types';

/** A plain form post: the full page load drops everything the dashboard had loaded. */
export const POST: RequestHandler = async () => {
	await destroySession();
	// the next user of this device has to enter their PIN
	await lock();
	redirect(303, '/login');
};
