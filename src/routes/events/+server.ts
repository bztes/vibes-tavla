/**
 * Server-Sent Events: tells an open tablet that something changed, so it asks at once instead of
 * at its next poll (see `#lib/server/events.ts`). Only for logged-in users, like everything else.
 */
import { error } from '@sveltejs/kit';
import { subscribe } from '#lib/server/events.js';
import type { RequestHandler } from './$types';

/** a comment now and then keeps proxies and the tablet's network from closing a quiet stream */
const HEARTBEAT_MS = 25_000;

export const GET: RequestHandler = ({ locals, request }) => {
	if (!locals.user) error(401, 'Not logged in');

	const encoder = new TextEncoder();
	let stop = () => {};
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (text: string) => {
				try {
					controller.enqueue(encoder.encode(text));
				} catch {
					stop();
				}
			};
			const unsubscribe = subscribe((topic) => send(`data: ${topic}\n\n`));
			const heartbeat = setInterval(() => send(': \n\n'), HEARTBEAT_MS);
			stop = () => {
				unsubscribe();
				clearInterval(heartbeat);
			};
			request.signal.addEventListener('abort', () => stop());
			// after a lost connection, the browser tries again this much later
			send('retry: 5000\n\n');
		},
		cancel() {
			stop();
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache, no-transform',
			// nginx would otherwise hold the events back
			'x-accel-buffering': 'no'
		}
	});
};
