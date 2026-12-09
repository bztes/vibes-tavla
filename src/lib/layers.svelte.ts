/**
 * Layers: what opens on top of a page without being a page of its own: an album in an app, a
 * photo full screen, a dialog. Each layer is a history entry (SvelteKit shallow
 * routing), so back closes the top one, like it leaves a page. The on-screen back and close
 * buttons go back through the history too, so both ways agree.
 *
 * `page.state.layers` holds the open layers, bottom first; every entry of a page holds one more than
 * the one before it. A reload or a new page starts without layers.
 */
import { pushState } from '$app/navigation';
import { page } from '$app/state';

export interface Layer {
	/** what kind of layer, e.g. `photo` or `dialog` */
	name: string;
	/** what it shows; kept in the history, so plain data */
	value: unknown;
}

/** The open layers, bottom first. */
export const openLayers = (): Layer[] => page.state.layers ?? [];

/** The values of the open layers with this name, bottom first. */
export function layers<T>(name: string): T[] {
	return openLayers()
		.filter((l) => l.name === name)
		.map((l) => l.value as T);
}

/** Opens a layer on top of the open ones. Resolves once `page.state` holds it. */
export function openLayer(name: string, value: unknown = true): Promise<void> {
	// kept in the history: plain data only, not the proxies of reactive state
	return pushState('', { layers: [...openLayers(), { name, value: $state.snapshot(value) }] });
}

/**
 * Closes the top layer with this name (`match` picks it), and every layer opened on top of it.
 * Nothing happens while none is open. Resolves once `page.state` is back on the entry below it.
 */
export function closeLayer(
	name: string,
	match: (value: unknown) => boolean = () => true
): Promise<void> {
	const all = openLayers();
	const at = all.findLastIndex((l) => l.name === name && match(l.value));
	if (at < 0) return Promise.resolve();
	return new Promise((done) => {
		const stop = new AbortController();
		const finish = () => {
			stop.abort();
			clearTimeout(fallback);
			done();
		};
		// SvelteKit updates the page state just after the popstate
		addEventListener('popstate', () => setTimeout(finish), { signal: stop.signal });
		// the step back did not arrive (e.g. the entries are gone)
		const fallback = setTimeout(finish, 1000);
		history.go(at - all.length);
	});
}
