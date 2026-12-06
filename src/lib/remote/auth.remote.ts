import * as v from 'valibot';
import { error, invalid } from '@sveltejs/kit';
import { command, form, query } from '$app/server';
import {
	blockedSeconds,
	checkPin,
	getPinHash,
	isUnlocked,
	lock as lockSession,
	requireAdmin,
	setPin,
	unlock as unlockSession
} from '#lib/server/auth.js';
import { pin } from '#lib/server/validation.js';

/** Whether settings are unlocked on this device, and whether the user has chosen a PIN yet. */
export const getAdminState = query(async () => ({
	unlocked: isUnlocked(),
	pinSet: !!(await getPinHash())
}));

export const unlock = command(pin, async (value) => {
	const stored = await getPinHash();
	if (!stored) error(400, 'Choose a PIN first');
	if (!(await checkPin(value, stored))) {
		const wait = blockedSeconds();
		return {
			ok: false,
			message: wait ? `Too many wrong PINs. Try again in ${wait} s.` : 'Wrong PIN'
		};
	}
	await unlockSession();
	void getAdminState().refresh();
	return { ok: true, message: '' };
});

/** A user without a PIN (new, or reset by an admin) chooses one without entering the old. */
export const createPin = command(pin, async (value) => {
	if (await getPinHash()) error(409, 'A PIN is already set');
	await setPin(value);
	await unlockSession();
	void getAdminState().refresh();
});

export const lock = command(async () => {
	await lockSession();
	void getAdminState().refresh();
});

/** Locks settings on every device of the user, this one included. */
export const lockEverywhere = command(async () => {
	requireAdmin();
	await lockSession(true);
	void getAdminState().refresh();
});

export const changePin = form(
	v.object({ _current: v.string(), _new: pin, _confirm: v.string() }),
	async (data, issue) => {
		requireAdmin();
		if (!(await checkPin(data._current))) invalid(issue._current('Wrong PIN'));
		if (data._new !== data._confirm) invalid(issue._confirm('The PINs do not match'));
		await setPin(data._new);
		// the user's other devices have to enter the new PIN
		await lockSession(true);
		await unlockSession();
		return { success: true };
	}
);
