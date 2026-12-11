/**
 * Links to one media item that work without a login, for devices that fetch it themselves (a receiver
 * playing a song). Each is a random token, valid for a while; they live in memory, so a restart
 * ends them.
 */
import { newToken } from '#lib/server/token.js';

interface Link {
	connection: string;
	kind: string;
	item: string;
	/** the item's options, e.g. `?size=600` */
	search: string;
	/** extra response headers the device wants, by its request */
	headers?: LinkHeaders;
	expires: number;
}

/** Response headers for the device that fetches a link, by its request: protocol details. */
export type LinkHeaders = (request: Request) => Record<string, string>;

/** Long enough for a film, paused in between. */
const VALID_MS = 12 * 3600_000;

const links = new Map<string, Link>();

/** A path (`/link/<token>`) that serves the item to anyone who has it, for VALID_MS. */
export function mediaLink(
	connection: string,
	kind: string,
	item: string,
	search = '',
	headers?: LinkHeaders
): string {
	const now = Date.now();
	for (const [token, link] of links) if (link.expires < now) links.delete(token);
	const token = newToken();
	links.set(token, { connection, kind, item, search, headers, expires: now + VALID_MS });
	return `/link/${token}`;
}

/** What a link serves, while it is valid. */
export function resolveLink(token: string): Link | undefined {
	const link = links.get(token);
	if (link && link.expires > Date.now()) return link;
	links.delete(token);
}
