import { refreshOn } from '#lib/server-events.js';
import { getFrame } from './immich.remote';

/**
 * The pinned albums and their photos, asked for anew whenever the server says they changed.
 * Call it in a component's script.
 */
export function liveFrame(connection: () => string) {
	const frame = $derived(getFrame(connection()));
	$effect(() => {
		const id = connection();
		return refreshOn(id, () => getFrame(id), `frame:${id}`);
	});
	return frame;
}
