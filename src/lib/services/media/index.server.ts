/**
 * The media service: the media a connection serves through `/media/<connection>/<kind>/<item>`
 * (songs and covers of Subsonic, thumbnails and videos of Immich, radio streams). The route adds the credentials,
 * so they never reach the browser.
 */
import { Service } from '../service';

/** Where the media proxy fetches an item from. */
export interface MediaTarget {
	url: URL;
	headers?: Record<string, string>;
	/** a successful answer can still be an error (Subsonic answers errors as JSON with 200) */
	isError?: (res: Response) => boolean;
	/** cache-control when the service sends none */
	cache?: string;
	/** the service answers in sloppy HTTP that fetch refuses (old radio servers) */
	lenient?: boolean;
}

/** The media a connection serves, by kind and item; none or undefined: 404. */
export type Media = (
	config: Record<string, string>,
	kind: string,
	item: string,
	url: URL,
	/** the connection's id, for media it looks up (a radio station's address) */
	connection: string
) => MediaTarget | undefined | Promise<MediaTarget | undefined>;

export const mediaService = new Service<Media>('media');
