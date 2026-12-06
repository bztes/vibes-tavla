import { describe, expect, it } from 'vitest';
import { INTEGRATIONS, partsOf } from './registry';

describe('registry', () => {
	it('loads every integration, by label', () => {
		const ids = INTEGRATIONS.map((i) => i.id);
		expect(ids).toEqual(expect.arrayContaining(['calendar', 'immich', 'subsonic', 'weather']));
		const labels = INTEGRATIONS.map((i) => i.label);
		expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
	});

	it('has Settings and View for each', () => {
		for (const { id } of INTEGRATIONS) {
			expect(partsOf(id)?.Settings).toBeTypeOf('function');
			expect(partsOf(id)?.View).toBeTypeOf('function');
		}
	});
});
