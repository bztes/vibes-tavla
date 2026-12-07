/**
 * The notification (toast) service of the app. <Toaster> in the root layout shows the toasts.
 *
 * - Pages and app chrome use `toast.*`.
 * - Connections use `notifier(connection)`: its toasts carry the connection's name and icon,
 *   and their keys are scoped to it.
 *
 * ```ts
 * const notify = notifier(connection);
 * notify.error(`${tile.name}: that did not work`, e, { key: tile.key });
 * notify.success('Scene started', undefined, { action: { label: 'Undo', run: undo } });
 * await notify.promise(activateScene(…), { loading: 'Starting…', success: 'Done', error: 'Failed' });
 * const t = notify.info('Uploading…', undefined, { duration: 0 }); t.update({ title: 'Uploaded' });
 * ```
 */
import { browser } from '$app/env';
import { playToastSound } from './notification-sound.js';
import { screen } from './screen.svelte.js';

export type ToastTone = 'success' | 'error' | 'warning' | 'info' | 'loading';

export interface ToastAction {
	label: string;
	run: () => unknown;
}

/** Who sent a toast. A `ConnectionInfo` fits. */
export interface ToastSource {
	id?: string;
	name: string;
	icon?: string;
}

export interface ToastOptions {
	tone?: ToastTone;
	title: string;
	description?: string;
	/** URL of a picture shown in place of the icon, e.g. a new photo */
	image?: string;
	source?: ToastSource;
	/** A toast with the key of a shown one replaces it instead of stacking up. */
	key?: string;
	/** ms until it goes away by itself; 0 keeps it until dismissed. Defaults depend on the tone. */
	duration?: number;
	/** One button, e.g. Undo or Retry. The toast closes after it ran. */
	action?: ToastAction;
	/** Called when someone closes it, with its X or its action; not when it goes by itself. */
	onclose?: () => void;
	/** Shows it without the chime and without turning the screen on. */
	silent?: boolean;
}

export interface Toast {
	id: number;
	tone: ToastTone;
	title: string;
	description?: string;
	image?: string;
	source?: ToastSource;
	key?: string;
	action?: ToastAction;
	onclose?: () => void;
}

export interface ToastHandle {
	readonly id: number;
	/** Changes the shown toast; the timer starts over with the new tone's duration. */
	update(patch: Partial<Omit<ToastOptions, 'key' | 'source'>>): void;
	dismiss(): void;
}

/** A wall tablet should not drown in toasts: older ones make room. */
const MAX_SHOWN = 4;

function defaultDuration(o: ToastOptions) {
	if (o.tone === 'loading') return 0;
	if (o.tone === 'error' || o.tone === 'warning' || o.action) return 8000;
	return 4000;
}

let next = 0;
export const toasts = $state<Toast[]>([]);

interface Timer {
	remaining: number;
	since: number;
	handle?: ReturnType<typeof setTimeout>;
}
// not state: only the timeouts live here
// eslint-disable-next-line svelte/prefer-svelte-reactivity
const timers = new Map<number, Timer>();
let paused = false;

function stopTimer(id: number) {
	clearTimeout(timers.get(id)?.handle);
	timers.delete(id);
}

function startTimer(id: number, ms: number) {
	stopTimer(id);
	if (ms <= 0) return;
	const t: Timer = { remaining: ms, since: Date.now() };
	if (!paused) t.handle = setTimeout(() => dismiss(id), ms);
	timers.set(id, t);
}

/** Holds the timers while someone reads or touches the toasts. */
export function pauseToasts() {
	if (paused) return;
	paused = true;
	const now = Date.now();
	for (const t of timers.values()) {
		clearTimeout(t.handle);
		t.handle = undefined;
		t.remaining -= now - t.since;
	}
}

export function resumeToasts() {
	if (!paused) return;
	paused = false;
	const now = Date.now();
	for (const [id, t] of timers) {
		t.since = now;
		t.handle = setTimeout(() => dismiss(id), Math.max(t.remaining, 1000));
	}
}

export function dismiss(id: number) {
	stopTimer(id);
	const i = toasts.findIndex((t) => t.id === id);
	if (i !== -1) toasts.splice(i, 1);
}

/** Someone closed the toast: it goes, and tells whoever sent it. */
export function close(id: number) {
	const t = toasts.find((t) => t.id === id);
	dismiss(id);
	t?.onclose?.();
}

export function dismissAll() {
	for (const t of [...toasts]) dismiss(t.id);
}

const noop: ToastHandle = { id: -1, update() {}, dismiss() {} };

/** A new toast chimes and turns the screen on, so it is seen on a sleeping wall tablet. */
function ring(tone: ToastTone) {
	playToastSound(tone);
	screen.wake();
}

function put(id: number | undefined, o: ToastOptions): ToastHandle {
	const tone = o.tone ?? 'info';
	const item: Toast = {
		id: 0,
		tone,
		title: o.title,
		description: o.description,
		image: o.image,
		source: o.source,
		key: o.key,
		action: o.action,
		onclose: o.onclose
	};

	let i = id === undefined ? -1 : toasts.findIndex((t) => t.id === id);
	if (i === -1 && o.key !== undefined) i = toasts.findIndex((t) => t.key === o.key);

	if (i !== -1) {
		// a repeat by key rings again; an update by handle only when its tone changed
		if (!o.silent && (id === undefined || toasts[i].tone !== tone)) ring(tone);
		item.id = toasts[i].id;
		toasts[i] = item;
	} else if (id !== undefined) {
		return handle(id, o); // updated after it was dismissed: stays gone
	} else {
		item.id = next++;
		toasts.push(item);
		if (!o.silent) ring(tone);
		while (toasts.length > MAX_SHOWN) dismiss(toasts[0].id);
	}

	startTimer(item.id, o.duration ?? defaultDuration({ ...o, tone }));
	return handle(item.id, o);
}

function handle(id: number, o: ToastOptions): ToastHandle {
	return {
		id,
		update: (patch) => {
			const merged = { ...o, ...patch };
			// a finished loading toast gets the normal duration of its new tone
			if (patch.duration === undefined && patch.tone !== undefined) delete merged.duration;
			put(id, merged);
		},
		dismiss: () => dismiss(id)
	};
}

/** Shows a toast. Does nothing on the server. */
export function notify(o: ToastOptions): ToastHandle {
	return browser ? put(undefined, o) : noop;
}

/** The text of an error from a remote function, a ServiceError or anything else thrown. */
export function errorMessage(e: unknown) {
	if (e && typeof e === 'object') {
		const body = (e as { body?: { message?: string } }).body;
		if (body?.message) return body.message;
		if ('message' in e && typeof e.message === 'string') return e.message;
	}
	return String(e);
}

type Extra = Omit<ToastOptions, 'tone' | 'title' | 'description'>;

export interface PromiseMessages<T> {
	loading: string;
	success: string | ((value: T) => string);
	error: string;
}

export interface Notifier {
	notify(o: ToastOptions): ToastHandle;
	success(title: string, description?: string, extra?: Extra): ToastHandle;
	info(title: string, description?: string, extra?: Extra): ToastHandle;
	warning(title: string, description?: string, extra?: Extra): ToastHandle;
	/** `e` may be a message or anything thrown; its message becomes the description. */
	error(title: string, e?: unknown, extra?: Extra): ToastHandle;
	/** A loading toast that turns into success or error. Resolves or rejects like `p`. */
	promise<T>(p: Promise<T>, messages: PromiseMessages<T>, extra?: Extra): Promise<T>;
}

/** Toasts sent on behalf of `source`; keys are scoped to it so connections do not collide. */
export function notifier(source?: ToastSource): Notifier {
	const scope = source ? `${source.id ?? source.name}:` : '';
	const send = (o: ToastOptions) =>
		notify({
			...o,
			source: o.source ?? source,
			key: o.key === undefined ? undefined : scope + o.key
		});
	const simple = (tone: ToastTone) => (title: string, description?: string, extra?: Extra) =>
		send({ ...extra, tone, title, description });

	return {
		notify: send,
		success: simple('success'),
		info: simple('info'),
		warning: simple('warning'),
		error: (title, e, extra) =>
			send({
				...extra,
				tone: 'error',
				title,
				description: e === undefined ? undefined : typeof e === 'string' ? e : errorMessage(e)
			}),
		async promise(p, m, extra) {
			const t = send({ ...extra, tone: 'loading', title: m.loading });
			try {
				const value = await p;
				t.update({
					tone: 'success',
					title: typeof m.success === 'function' ? m.success(value) : m.success
				});
				return value;
			} catch (e) {
				t.update({ tone: 'error', title: m.error, description: errorMessage(e) });
				throw e;
			}
		}
	};
}

/** Toasts of the app itself, without a source. */
export const toast = notifier();
