import { afterEach, expect, it, vi } from 'vitest';
import { loadLogo } from './logos';

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((c) => c()));

/** An image in view whose requests only the test answers. */
function logo() {
	const img = document.createElement('img');
	img.style.cssText = 'width:10px;height:10px';
	const request = vi.fn();
	Object.defineProperty(img, 'src', { set: request });
	document.body.append(img);
	const onloaded = vi.fn();
	const destroy = loadLogo('/logo', onloaded)(img);
	cleanups.push(() => (destroy(), img.remove()));
	return { img, request, onloaded, destroy };
}

const count = (l: ReturnType<typeof logo>) => l.request.mock.calls.length;

/** Waits until `n` of the logos were asked for; resolves with these (the browser picks the order). */
async function started(logos: ReturnType<typeof logo>[], n: number) {
	await vi.waitFor(() => expect(logos.filter(count)).toHaveLength(n));
	return logos.filter(count);
}

it('loads three at a time; one done or removed lets the next start', async () => {
	const logos = Array.from({ length: 6 }, logo);
	const [a, b] = await started(logos, 3);
	a.img.dispatchEvent(new Event('load'));
	await started(logos, 4);
	expect(a.onloaded).toHaveBeenLastCalledWith(true);
	b.destroy();
	await started(logos, 5);
});

it('tries a failed one again after the others', async () => {
	const logos = Array.from({ length: 4 }, logo);
	const [a, b] = await started(logos, 3);
	a.img.dispatchEvent(new Event('error'));
	await started(logos, 4);
	expect(count(a)).toBe(1);
	b.img.dispatchEvent(new Event('load'));
	await vi.waitFor(() => expect(count(a)).toBe(2));
	a.img.dispatchEvent(new Event('load'));
	await vi.waitFor(() => expect(a.onloaded).toHaveBeenLastCalledWith(true));
});
