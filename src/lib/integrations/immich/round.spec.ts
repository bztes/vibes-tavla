import { describe, expect, it } from 'vitest';
import { photosOfRound } from './round';
import { ROUND, type FramePhoto, type Photo } from './types';

const photo = (id: string, p: Partial<FramePhoto> = {}): FramePhoto => ({
	id,
	pin: 'a',
	seenAt: 0,
	added: false,
	...p
});
/** p0 is the oldest */
const many = (n: number) => Array.from({ length: n }, (_, i) => photo(`p${i}`, { uploadedAt: i }));
const ids = (photos: { id: string }[]) => photos.map((p) => p.id);
const none = { older: 0 };
const pick = (photos: FramePhoto[], n: number, round: typeof ROUND, single: Photo[] = []) =>
	photosOfRound({ photos, single, round }, n);

describe('photosOfRound', () => {
	it('takes the newest of all albums together', () => {
		const photos = [
			photo('a1', { uploadedAt: 1 }),
			photo('a4', { uploadedAt: 4 }),
			photo('b2', { uploadedAt: 2, pin: 'b' }),
			photo('b3', { uploadedAt: 3, pin: 'b' })
		];
		expect(ids(pick(photos, 1, { newest: 2, ...none })).sort()).toEqual(['a4', 'b3']);
	});

	it('goes by when a photo appeared, or by its upload if it was there before', () => {
		const photos = [
			photo('appeared', { added: true, seenAt: 9, uploadedAt: 1 }),
			photo('before', { seenAt: 10, uploadedAt: 5 })
		];
		expect(ids(pick(photos, 1, { newest: 1, ...none }))).toEqual(['appeared']);
	});

	it('always has the ones pinned on their own, on top of the newest', () => {
		// p0 is in an album too
		const single = ['p0', 'single'].map((id) => ({ id, video: false }));
		const round = ids(pick(many(5), 1, { newest: 2, ...none }, single));
		expect(round.sort()).toEqual(['p0', 'p3', 'p4', 'single']);
	});

	it('has each photo once, in another order and with other older ones each round', () => {
		const photos = many(500);
		const rounds = [1, 2].map((r) => ids(pick(photos, r, ROUND)));
		const older = rounds.map((r) => r.filter((id) => Number(id.slice(1)) < 400));
		for (const r of rounds) expect(new Set(r).size).toBe(120);
		expect(rounds[0]).not.toEqual(rounds[1]);
		expect(older[0]).toHaveLength(20);
		expect(older[0].toSorted()).not.toEqual(older[1].toSorted());
		// mixed in among the newest, not in a row
		expect(rounds[0].slice(0, 20)).not.toEqual(older[0]);
	});

	it('gets to all of the older ones in time', () => {
		const seen = new Set<string>();
		for (let r = 0; r < 200; r++) for (const p of pick(many(500), r, ROUND)) seen.add(p.id);
		expect(seen.size).toBe(500);
	});

	it('comes out the same for the same round', () => {
		expect(pick(many(300), 7, ROUND)).toEqual(pick(many(300), 7, ROUND));
	});
});
