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
	expires: number;
}

/** Long enough for a film, paused in between. */
const VALID_MS = 12 * 3600_000;

const links = new Map<string, Link>();

/** A path (`/cast/<token>`) that serves the item to anyone who has it, for VALID_MS. */
export function mediaLink(connection: string, kind: string, item: string, search = ''): string {
	const now = Date.now();
	for (const [token, link] of links) if (link.expires < now) links.delete(token);
	const token = newToken();
	links.set(token, { connection, kind, item, search, expires: now + VALID_MS });
	return `/cast/${token}`;
}

/** What a link serves, while it is valid. */
export function resolveLink(token: string): Link | undefined {
	const link = links.get(token);
	if (link && link.expires > Date.now()) return link;
	links.delete(token);
}
