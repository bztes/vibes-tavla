import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	dismissAll,
	notifier,
	notify,
	pauseToasts,
	resumeToasts,
	toast,
	toasts
} from './notifications.svelte';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	resumeToasts();
	dismissAll();
	vi.useRealTimers();
});

describe('notifications', () => {
	it('goes away after the duration of its tone', () => {
		toast.success('Saved');
		toast.error('Broken');
		vi.advanceTimersByTime(4000);
		expect(toasts.map((t) => t.title)).toEqual(['Broken']);
		vi.advanceTimersByTime(4000);
		expect(toasts).toHaveLength(0);
	});

	it('replaces a shown toast with the same key', () => {
		toast.error('Lamp: that did not work', 'timeout', { key: 'lamp' });
		toast.error('Lamp: that did not work', 'refused', { key: 'lamp' });
		expect(toasts).toHaveLength(1);
		expect(toasts[0].description).toBe('refused');
	});

	it('scopes keys and labels toasts per connection', () => {
		const a = notifier({ id: 'a', name: 'Hub A', icon: 'house' });
		const b = notifier({ id: 'b', name: 'Hub B' });
		a.info('x', undefined, { key: 'k' });
		b.info('x', undefined, { key: 'k' });
		expect(toasts.map((t) => [t.source?.name, t.key])).toEqual([
			['Hub A', 'a:k'],
			['Hub B', 'b:k']
		]);
	});

	it('keeps at most four, dropping the oldest', () => {
		for (const n of [1, 2, 3, 4, 5]) toast.info(`t${n}`);
		expect(toasts.map((t) => t.title)).toEqual(['t2', 't3', 't4', 't5']);
	});

	it('holds its timer while paused', () => {
		toast.info('Read me');
		vi.advanceTimersByTime(3000);
		pauseToasts();
		vi.advanceTimersByTime(10_000);
		expect(toasts).toHaveLength(1);
		resumeToasts();
		vi.advanceTimersByTime(1000);
		expect(toasts).toHaveLength(0);
	});

	it('stays until dismissed with duration 0 and can be updated', () => {
		const t = notify({ title: 'Uploading…', duration: 0 });
		vi.advanceTimersByTime(60_000);
		t.update({ title: 'Uploaded', tone: 'success' });
		expect(toasts[0]).toMatchObject({ title: 'Uploaded', tone: 'success' });
		vi.advanceTimersByTime(4000);
		expect(toasts).toHaveLength(0);
		t.update({ title: 'again' }); // dismissed: stays gone
		expect(toasts).toHaveLength(0);
	});

	it('turns a promise toast into success or error', async () => {
		await toast.promise(Promise.resolve(3), {
			loading: 'Starting…',
			success: (n) => `Started ${n}`,
			error: 'Failed'
		});
		expect(toasts[0]).toMatchObject({ tone: 'success', title: 'Started 3' });

		await expect(
			toast.promise(Promise.reject(new Error('offline')), {
				loading: 'Starting…',
				success: 'ok',
				error: 'Failed'
			})
		).rejects.toThrow('offline');
		expect(toasts[1]).toMatchObject({ tone: 'error', title: 'Failed', description: 'offline' });
	});
});
