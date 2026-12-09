import { screen } from '#lib/screen.svelte.js';
import { isShown } from '#lib/shown.svelte.js';

/**
 * Refreshes a query every `ms` while the page is visible, the screen is on and the component is in
 * sight (see `isShown`). Call it in a component's script; it follows `query()` and `ms()` when they
 * change and stops with the component. Back in sight, it refreshes at once, so nobody sees stale data.
 * For what the server can tell, use `refreshOn` (`#lib/server-events`) instead.
 */
export function poll(query: () => { refresh(): Promise<unknown> }, ms: number | (() => number)) {
	const shown = isShown();
	let slept = false;

	$effect(() => {
		const q = query();
		if (screen.off || !shown()) {
			slept = true;
			return;
		}
		const refresh = () => {
			if (document.visibilityState === 'visible') q.refresh().catch(() => {});
		};
		if (slept) {
			slept = false;
			refresh();
		}
		const id = setInterval(refresh, typeof ms === 'number' ? ms : ms());
		return () => clearInterval(id);
	});
}
