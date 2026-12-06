import { describe, expect, it } from 'vitest';
import { shownIn, withShown } from './visibility';

describe('visibility', () => {
	it('hides what is not switched on', () => {
		expect(shownIn({}, 'tablet', 'music')).toBe(false);
	});

	it('shows and hides on the devices given', () => {
		const c = withShown({}, ['music', 'photos'], ['tablet'], true);
		expect(shownIn(c, 'tablet', 'music')).toBe(true);
		expect(shownIn(c, 'tablet', 'photos')).toBe(true);
		expect(shownIn(c, 'phone', 'music')).toBe(false);
		const d = withShown(c, ['music'], ['tablet'], false);
		expect(d).toEqual({ tablet: ['photos'] });
	});

	it('does not list a connection twice', () => {
		const c = withShown({ tablet: ['music'] }, ['music'], ['tablet'], true);
		expect(c).toEqual({ tablet: ['music'] });
	});

	it('leaves the choices it got as they were', () => {
		const before = { tablet: ['music'] };
		withShown(before, ['music'], ['tablet'], false);
		expect(before).toEqual({ tablet: ['music'] });
	});
});
