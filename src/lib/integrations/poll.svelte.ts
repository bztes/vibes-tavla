import { screen } from '#lib/screen.svelte.js';
import { isShown } from '#lib/shown.svelte.js';

/**
 * Refreshes a query every `ms` while the page is visible, the screen is on and the component is in
 * sight (see `isShown`). Call it in a component's script; it follows `query()` and `ms()` when they
 * change and stops with the component. Back in sight, it refreshes at once, so nobody sees stale data.
 * With `background`, it keeps polling while the screen is off or the component out of sight, for
 * what has to react anyway (a timer ringing).
 */
export function poll(
	query: () => { refresh(): Promise<unknown> },
	ms: number | (() => number),
	{ background = false } = {}
) {
	const shown = isShown();
	let slept = false;

	$effect(() => {
		const q = query();
		if (!background && (screen.off || !shown())) {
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
		if (!background) return () => clearInterval(id);
		// the page coming back is the only other wake-up a background poll gets
		document.addEventListener('visibilitychange', refresh);
		return () => {
			clearInterval(id);
			document.removeEventListener('visibilitychange', refresh);
		};
	});
}
