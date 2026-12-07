import { describe, expect, it } from 'vitest';
import { integrationService } from './index';
import { settingsService } from '../settings';
import { viewService } from '../view';

// as the dashboard layout does
import.meta.glob(['/src/lib/integrations/*/index.ts', '/src/lib/plugins/*/index.ts'], {
	eager: true
});

describe('integrations', () => {
	it('loads every integration, by label', () => {
		const ids = integrationService.all.map((i) => i.id);
		expect(ids).toEqual(expect.arrayContaining(['calendar', 'immich', 'subsonic', 'weather']));
		const labels = integrationService.all.map((i) => i.label);
		expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)));
	});

	it('has settings and view for each', () => {
		for (const { id } of integrationService.all) {
			expect(settingsService.of(id)).toBeTypeOf('function');
			expect(viewService.of(id)).toBeTypeOf('function');
		}
	});
});
