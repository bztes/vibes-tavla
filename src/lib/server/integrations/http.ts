import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import { Duplex, Readable } from 'node:stream';
import { error } from '@sveltejs/kit';

/** Requests to integrated services give up after this long. */
export const TIMEOUT_MS = 10_000;

export const baseUrl = (url: string) => url.trim().replace(/\/+$/, '');

/** A failed call to a service, with a message fit for a toast. */
export class ServiceError extends Error {
	constructor(
		message: string,
		readonly status = 502
	) {
		super(message);
	}
}

/**
 * fetch with a timeout; network failures become a ServiceError. With the caller's own `signal`
 * (media passed on as it comes), the timeout is for the answer's start only, not its body.
 */
export async function fetchService(url: string, init: RequestInit = {}) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let signal: AbortSignal;
	if (init.signal) {
		const late = new AbortController();
		timer = setTimeout(
			() => late.abort(new DOMException('No answer in time', 'TimeoutError')),
			TIMEOUT_MS
		);
		signal = AbortSignal.any([init.signal, late.signal]);
	} else signal = AbortSignal.timeout(TIMEOUT_MS);
	try {
		return await fetch(url, { ...init, signal });
	} catch (e) {
		const name = e instanceof Error ? e.name : '';
		const host = new URL(url).host;
		throw new ServiceError(
			name === 'TimeoutError' ? `${host} did not answer in time` : `Could not reach ${host}`
		);
	} finally {
		clearTimeout(timer);
	}
}

/** Statuses whose answer has no body. */
const NO_BODY = [204, 205, 304];

/**
 * A connection whose answer may start with `ICY` (SHOUTcast) instead of `HTTP/1.x`, which Node's
 * parser refuses even when lenient: that start is turned into `HTTP/1.0`.
 */
function icyTolerant(socket: net.Socket): Duplex {
	let first = true;
	const duplex = new Duplex({
		write: (chunk: Buffer, encoding, done) => socket.write(chunk, encoding, done),
		final: (done) => {
			socket.end();
			done();
		},
		read: () => socket.resume(),
		destroy: (e, done) => {
			socket.destroy(e ?? undefined);
			done(e);
		}
	});
	socket.on('data', (chunk: Buffer) => {
		if (first && chunk.subarray(0, 4).toString('latin1') === 'ICY ')
			chunk = Buffer.concat([Buffer.from('HTTP/1.0 '), chunk.subarray(4)]);
		first = false;
		if (!duplex.push(chunk)) socket.pause();
	});
	socket.on('end', () => duplex.push(null));
	socket.on('error', (e) => duplex.destroy(e));
	return duplex;
}

/** A new connection to the host of `u`, over TLS for https. */
function connect(u: URL) {
	const host = u.hostname.replace(/^\[|\]$/g, '');
	if (u.protocol === 'http:') return net.connect({ host, port: Number(u.port) || 80 });
	return tls.connect({
		host,
		port: Number(u.port) || 443,
		// SNI is for names only
		...(net.isIP(host) ? {} : { servername: host })
	});
}

/**
 * Like `fetchService`, for servers that answer in sloppy HTTP, which fetch refuses: old radio
 * servers (`ICY 200 OK`, lines ending in a bare LF). GET only; follows redirects; the body is passed
 * on as it comes, uncompressed.
 */
export function fetchLenient(
	url: string,
	init: { headers?: Record<string, string>; signal?: AbortSignal } = {},
	redirects = 5
): Promise<Response> {
	const u = new URL(url);
	if (u.protocol !== 'http:' && u.protocol !== 'https:')
		return Promise.reject(new ServiceError(`Cannot fetch ${u.protocol} addresses`));
	return new Promise((resolve, reject) => {
		let timedOut = false;
		const req = http.get(
			{
				path: u.pathname + u.search,
				headers: { ...init.headers, host: u.host, 'accept-encoding': 'identity' },
				insecureHTTPParser: true,
				createConnection: () => icyTolerant(connect(u)),
				signal: init.signal
			},
			(res) => {
				clearTimeout(timer);
				const status = res.statusCode ?? 502;
				const location = res.headers.location;
				if (status >= 300 && status < 400 && location && redirects > 0) {
					res.destroy();
					resolve(fetchLenient(new URL(location, u).href, init, redirects - 1));
					return;
				}
				const headers = new Headers();
				for (const [k, v] of Object.entries(res.headers))
					if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
				const body = NO_BODY.includes(status) ? (res.destroy(), null) : Readable.toWeb(res);
				resolve(
					new Response(body as ReadableStream | null, {
						status: status >= 200 && status <= 599 ? status : 502,
						headers
					})
				);
			}
		);
		const timer = setTimeout(() => {
			timedOut = true;
			req.destroy();
		}, TIMEOUT_MS);
		req.on('error', () => {
			clearTimeout(timer);
			reject(
				new ServiceError(
					timedOut ? `${u.host} did not answer in time` : `Could not reach ${u.host}`
				)
			);
		});
	});
}

/** Turns a ServiceError into a SvelteKit error, so remote functions report it. */
export async function service<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (e) {
		if (e instanceof ServiceError) error(e.status, e.message);
		throw e;
	}
}
