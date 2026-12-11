import { describe, expect, it, vi } from 'vitest';
import type { OutputTarget, RemoteStatus } from '#lib/services/output/index.js';
import { AudioManager } from './audio.svelte';
import { RemoteOutput, type RemoteLink } from './remote-output';
import type { AudioItem, AudioSource, Output, OutputEvents } from './types';

const tv: OutputTarget = {
	connection: { id: 'tv', integration: 'tv', name: 'TV box', icon: 'tv' },
	id: 'r1',
	name: 'Living room'
};

const item = (id: string, live = false): AudioItem => ({
	url: `/media/${id}`,
	media: { connection: 'c', kind: 'stream', item: id, title: id },
	live
});

class FakeOutput implements Output {
	calls: string[] = [];
	pos = 0;
	constructor(
		readonly target: OutputTarget | null,
		readonly events: OutputEvents
	) {}
	load(item: AudioItem, at: number, play: boolean) {
		this.calls.push(`load ${item.media.title} ${at} ${play}`);
	}
	play() {
		this.calls.push('play');
	}
	pause() {
		this.calls.push('pause');
	}
	stop() {
		this.calls.push('stop');
	}
	seek(s: number) {
		this.calls.push(`seek ${s}`);
	}
	setVolume(v: number, commit: boolean) {
		this.calls.push(`volume ${v} ${commit}`);
	}
	position() {
		return this.pos;
	}
	destroy() {
		this.calls.push('destroy');
	}
}

function memory() {
	const m = new Map<string, string>();
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v),
		removeItem: (k: string) => void m.delete(k)
	};
}

function setup(storage = memory()) {
	const outputs: FakeOutput[] = [];
	const audio = new AudioManager({
		storage,
		createOutput: (target, events) => {
			const o = new FakeOutput(target, events);
			outputs.push(o);
			return o;
		}
	});
	return { audio, outputs, storage };
}

const source = () => ({
	owner: { name: 'Test' },
	ended: vi.fn<() => void>(),
	failed: vi.fn<() => void>(),
	released: vi.fn<(time: number) => void>()
});

describe('audio manager', () => {
	it('gives the sound to one source at a time', () => {
		const { audio, outputs } = setup();
		const music = source();
		const radio = source();
		audio.play(music, item('song'));
		outputs[0].pos = 42;
		audio.play(radio, item('station', true));
		expect(music.released).toHaveBeenCalledWith(42);
		expect(audio.has(radio)).toBe(true);
		expect(audio.has(music)).toBe(false);
		// the output takes the new item in place of the old one
		expect(outputs[0].calls).toEqual(['load song 0 true', 'load station 0 true']);
	});

	it('stops only the source that has the sound', () => {
		const { audio } = setup();
		const music = source();
		audio.play(music, item('song'));
		const other: AudioSource = source();
		audio.stop(other);
		expect(audio.item?.media.title).toBe('song');
		audio.stop(music);
		expect(audio.item).toBeNull();
		expect(music.released).toHaveBeenCalledOnce();
	});

	it('moves what plays to a target, on where it was, and remembers it', () => {
		const { audio, outputs, storage } = setup();
		audio.play(source(), item('song'));
		outputs[0].pos = 61;
		audio.playOn(tv);
		expect(outputs[0].calls.at(-1)).toBe('destroy');
		expect(outputs[1].target).toBe(tv);
		expect(outputs[1].calls).toEqual(['load song 61 true']);
		expect(audio.output).toBe(tv);
		expect(audio.loading).toBe(false);
		expect(setup(storage).audio.output).toEqual(tv);
	});

	it('moves a paused item without starting it', () => {
		const { audio, outputs } = setup();
		audio.play(source(), item('song'));
		audio.pause();
		audio.playOn(tv);
		expect(outputs[1].calls).toEqual(['load song 0 false']);
	});

	it('does not listen to an output it left', () => {
		const { audio, outputs } = setup();
		const s = source();
		audio.play(s, item('song'));
		audio.playOn(tv);
		outputs[0].events.ended();
		outputs[0].events.time(99);
		expect(s.ended).not.toHaveBeenCalled();
		expect(audio.time).toBe(0);
		outputs[1].events.time(12);
		expect(audio.time).toBe(12);
	});

	it('leaves a failure to the source, still playing', () => {
		const { audio, outputs } = setup();
		const s = source();
		audio.play(s, item('song'));
		outputs[0].events.failed();
		expect(s.failed).toHaveBeenCalledOnce();
		expect(audio.playing).toBe(true);
	});

	it('keeps the tablet volume, not the target one', () => {
		const { audio, storage } = setup();
		audio.setVolume(40);
		expect(storage.getItem('audio-volume')).toBe('40');
		audio.playOn(tv);
		expect(audio.volume).toBeUndefined();
		audio.setVolume(70);
		expect(audio.volume).toBe(70);
		expect(storage.getItem('audio-volume')).toBe('40');
		audio.playOn(null);
		expect(audio.volume).toBe(40);
	});
});

describe('remote output', () => {
	function target(status: Partial<RemoteStatus> = {}) {
		let current: RemoteStatus = { state: 'stopped', time: 0, duration: 0, ...status };
		const calls: string[] = [];
		const link: RemoteLink = {
			send: (_t, media) => {
				calls.push(`send ${media.item}`);
				current = { ...current, state: 'playing', media };
				return Promise.resolve();
			},
			control: (_t, action) => Promise.resolve(void calls.push(JSON.stringify(action))),
			status: () => Promise.resolve(current),
			follow: () => () => {},
			stop: () => Promise.resolve(void calls.push('stop'))
		};
		const events = {
			playing: vi.fn(),
			paused: vi.fn(),
			waiting: vi.fn(),
			time: vi.fn(),
			duration: vi.fn(),
			volume: vi.fn(),
			ended: vi.fn(),
			failed: vi.fn(),
			blocked: vi.fn(),
			unreachable: vi.fn()
		};
		const out = new RemoteOutput(tv, events, link);
		const set = (s: Partial<RemoteStatus>) => (current = { ...current, ...s });
		return { out, events, calls, set };
	}

	it('goes on where it was once the target plays', async () => {
		const { out, calls, set } = target();
		out.load(item('song'), 30, true);
		await Promise.resolve();
		set({ time: 0, duration: 200 });
		await out.sync();
		expect(calls).toEqual(['send song', '{"do":"seek","seconds":30}']);
		out.destroy();
	});

	it('tells a song played through from one stopped early', async () => {
		const { out, events, set } = target({ duration: 200 });
		out.load(item('song'), 0, true);
		await Promise.resolve();
		set({ time: 50 });
		await out.sync();
		set({ state: 'stopped', time: 50 });
		await out.sync();
		expect(events.paused).toHaveBeenCalledOnce();
		expect(events.ended).not.toHaveBeenCalled();

		out.play();
		await Promise.resolve();
		set({ state: 'playing', time: 195 });
		await out.sync();
		set({ state: 'stopped' });
		await out.sync();
		expect(events.ended).toHaveBeenCalledOnce();
		out.destroy();
	});

	it('lets go of a live stream when paused and tunes in anew', async () => {
		const { out, calls } = target();
		out.load(item('station', true), 0, true);
		await Promise.resolve();
		out.pause();
		out.play();
		await Promise.resolve();
		expect(calls).toEqual(['send station', '{"do":"stop"}', 'send station']);
		out.destroy();
	});

	it('sends again after something else played on the target', async () => {
		const { out, events, calls, set } = target();
		out.load(item('song'), 0, true);
		await Promise.resolve();
		await out.sync();
		set({ media: { connection: 'other', kind: 'stream', item: 'x', title: 'x' } });
		await out.sync();
		expect(events.paused).toHaveBeenCalledOnce();
		out.play();
		await Promise.resolve();
		expect(calls).toEqual(['send song', 'send song']);
		out.destroy();
	});
});
