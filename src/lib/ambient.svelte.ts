/**
 * The ambient screen: what a tablet shows when nobody uses it, before the screen goes off. The
 * dashboard layout opens it after the idle time (setting `ambientAfter`) and shows <Ambient>; a tap
 * closes it, onto what is behind it.
 *
 * It is a layer (see layers.svelte.ts) and open while its layer is, so back closes it like a
 * dialog, onto what is behind it.
 */
import { closeLayer, layers, openLayer } from './layers.svelte';

const layered = () => layers('ambient').length > 0;

class AmbientState {
	/** open without its layer: while the layer is on its way, or while going home takes it away */
	#held = $state(false);

	get open() {
		return this.#held || layered();
	}

	/**
	 * Opens it, with its layer. With `away` (going home, which takes its layer away with the rest of
	 * the history), it stays open meanwhile and gets its layer anew after.
	 */
	async show(away?: Promise<unknown>) {
		this.#held = true;
		await away;
		if (this.#held && !layered()) await openLayer('ambient');
		this.#held = false;
	}

	/** Closes it, and its layer: resolves once the history is back on the entry below it. */
	close() {
		this.#held = false;
		return closeLayer('ambient');
	}
}

export const ambient = new AmbientState();
