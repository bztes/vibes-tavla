import { describe, expect, it } from 'vitest';
import { callbackHandler, openCallback } from './callbacks';

describe('callbacks', () => {
	it('answers on its own path until closed', async () => {
		const callback = openCallback(() => new Response('heard'));
		const token = callback.path.split('/').at(-1)!;
		expect(callback.path).toMatch(/^\/callback\/[\w-]{40,}$/);
		const res = await callbackHandler(token)!(new Request('http://h/', { method: 'NOTIFY' }));
		expect(await res.text()).toBe('heard');
		callback.close();
		expect(callbackHandler(token)).toBeUndefined();
	});
});
