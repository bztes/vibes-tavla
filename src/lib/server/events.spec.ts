import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publish, subscribe, watchOnDemand } from './events';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('server events', () => {
	it('tells each stream only its topics; one without topics hears all', async () => {
		const some = vi.fn();
		const all = vi.fn();
		const stops = [subscribe(some, new Set(['a'])), subscribe(all)];
		publish('a');
		publish('b');
		await vi.runOnlyPendingTimersAsync();
		expect(some.mock.calls).toEqual([['a']]);
		expect(all.mock.calls).toEqual([['a'], ['b']]);
		for (const stop of stops) stop();
	});

	it('runs a watcher once while any stream wants its topic, and a while after', () => {
		const stop = vi.fn();
		const watch = vi.fn(() => stop);
		watchOnDemand('w:', watch);
		const context = { origin: 'http://tablet' };

		const first = subscribe(() => {}, new Set(['w:1']), context);
		const second = subscribe(() => {}, new Set(['w:1', 'other']), context);
		expect(watch).toHaveBeenCalledOnce();
		expect(watch).toHaveBeenCalledWith('w:1', context);

		first();
		second();
		// called twice: still once off
		second();
		expect(stop).not.toHaveBeenCalled();

		// a tablet that comes back in time finds it running
		vi.advanceTimersByTime(5000);
		const again = subscribe(() => {}, new Set(['w:1']), context);
		vi.advanceTimersByTime(60_000);
		expect(watch).toHaveBeenCalledOnce();
		expect(stop).not.toHaveBeenCalled();

		again();
		vi.advanceTimersByTime(60_000);
		expect(stop).toHaveBeenCalledOnce();

		subscribe(() => {}, new Set(['w:1']), context)();
		expect(watch).toHaveBeenCalledTimes(2);
	});
});
