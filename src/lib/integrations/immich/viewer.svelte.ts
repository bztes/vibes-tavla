/**
 * The photo viewer the layout shows over everything: an album, or only the new photos of the
 * pinned albums.
 */
import { closeLayer, layer, openLayer } from '#lib/layers.svelte.js';
import type { ConnectionInfo } from '../types';

/** Photos full screen in the <Lightbox>: whole albums or only some of their photos, album after album. */
export interface ViewerRequest {
	connection: ConnectionInfo;
	albums: {
		album: string;
		name: string;
		/** only these assets; the whole album without */
		only?: string[];
	}[];
	/** it opens at the first of these assets; at the first photo without */
	at?: string[];
	/** the new photos: showing them marks them seen */
	seen?: boolean;
}

class ViewerState {
	/** a layer: back closes it */
	get current() {
		return layer<ViewerRequest>('viewer') ?? null;
	}

	show(request: ViewerRequest) {
		openLayer('viewer', request);
	}

	close() {
		closeLayer('viewer');
	}
}

export const viewer = new ViewerState();
