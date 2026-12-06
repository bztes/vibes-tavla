/** What the shared server code needs from each integration; collected in `./index`. */
import type { IntegrationId } from '#lib/integrations/types.js';

/** Where the media proxy (`/media/<connection>/<kind>/<item>`) fetches an item from. */
export interface MediaTarget {
	url: URL;
	headers?: Record<string, string>;
	/** a successful answer can still be an error (Subsonic answers errors as JSON with 200) */
	isError?: (res: Response) => boolean;
	/** cache-control when the service sends none */
	cache?: string;
}

/** The media a connection serves, by kind and item; none or undefined: 404. */
export type Media = (
	config: Record<string, string>,
	kind: string,
	item: string,
	url: URL
) => MediaTarget | undefined;

/** The server side of an integration; every part is optional. */
export interface ServerIntegration {
	/** the integration this implements, the name of its folder */
	id: IntegrationId;
	/** the media it serves through `/media/<connection>/<kind>/<item>` */
	media?: Media;
}
