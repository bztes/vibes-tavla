/**
 * Server-Sent Events: tells an open tablet that something changed, so it asks at once instead of
 * at its next poll (see `#lib/server/events.ts`). Only for logged-in users, like everything else.
 * `?t=<topic>&t=…`: only these topics, and their watchers run while the stream is open; without:
 * every topic.
 */
import { error } from '@sveltejs/kit';
import { subscribe } from '#lib/server/events.js';
import type { RequestHandler } from './$types';

/** a comment now and then keeps proxies and the tablet's network from closing a quiet stream */
const HEARTBEAT_MS = 25_000;
const MAX_TOPICS = 100;
const MAX_TOPIC_LENGTH = 200;

export const GET: RequestHandler = ({ locals, request, url }) => {
	if (!locals.user) error(401, 'Not logged in');

	const asked = url.searchParams.getAll('t');
	if (asked.length > MAX_TOPICS || asked.some((t) => !t || t.length > MAX_TOPIC_LENGTH))
		error(400, 'Bad topics');
	const topics = url.searchParams.has('t') ? new Set(asked) : undefined;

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
			const unsubscribe = subscribe((topic) => send(`data: ${topic}\n\n`), topics, {
				origin: url.origin
			});
			// an event, not a comment: the tablet sees it, and reconnects when they stop coming
			const heartbeat = setInterval(() => send('event: ping\ndata: \n\n'), HEARTBEAT_MS);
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
