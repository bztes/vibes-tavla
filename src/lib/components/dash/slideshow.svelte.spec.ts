import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import Slideshow from './Slideshow.svelte';

const image = (name: string) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><title>${name}</title></svg>`)}`;
const nameOf = (src: string) => decodeURIComponent(src).match(/<title>(.*)<\/title>/)![1];

/** The names of the photos in the order they come on screen, until there are `n`. */
async function watch(photos: (round: number) => string[], n: number) {
	const seen: string[] = [];
	const { container } = await render(Slideshow, { photos, seconds: 0.02 });
	const look = () => {
		// while they fade, the one coming in is the last
		const src = [...container.querySelectorAll('img')].at(-1)?.src;
		if (src && nameOf(src) !== seen.at(-1)) seen.push(nameOf(src));
	};
	const observer = new MutationObserver(look);
	observer.observe(container, { childList: true, subtree: true });
	look();
	await vi.waitFor(() => expect(seen.length).toBeGreaterThanOrEqual(n), { timeout: 5000 });
	observer.disconnect();
	return seen.slice(0, n);
}

it('asks for the photos of the next round when one is over', async () => {
	let first: number | undefined;
	const seen = await watch((round) => {
		first ??= round;
		return ['a', 'b'].map((p) => image(`${p}${round - first!}`));
	}, 6);
	expect(seen).toEqual(['a0', 'b0', 'a1', 'b1', 'a2', 'b2']);
});

it('goes on when a round starts with the photo the last one ended with', async () => {
	let first: number | undefined;
	const seen = await watch((round) => {
		first ??= round;
		return ((round - first) % 2 ? ['c', 'b', 'a'] : ['a', 'b', 'c']).map(image);
	}, 7);
	expect(seen).toEqual(['a', 'b', 'c', 'b', 'a', 'b', 'c']);
});
