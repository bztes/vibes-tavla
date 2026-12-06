import { describe, expect, it } from 'vitest';
import { toMatter } from './index.server';
import { controlGroups, summary, tileReadings, tilesOf, type Node } from './types';

const lamp: Node = {
	id: 17,
	name: 'Desk lamp',
	state: 'online',
	online: true,
	endpoints: [{ id: 1, deviceTypes: [257], clusters: [3, 4, 6, 8, 29], on: true, level: 127 }]
};

const sensor: Node = {
	id: 18,
	name: 'Living room',
	state: 'online',
	online: true,
	endpoints: [
		{ id: 1, deviceTypes: [770], clusters: [3, 29, 1026], temperature: 21.4 },
		{ id: 2, deviceTypes: [775], clusters: [3, 29, 1029], humidity: 48.2 }
	]
};

const plug: Node = {
	id: 23,
	name: 'Waterpump',
	state: 'online',
	online: true,
	endpoints: [
		{ id: 0, deviceTypes: [22], clusters: [29, 40] },
		{ id: 1, deviceTypes: [266], clusters: [3, 4, 6, 29], on: false },
		{ id: 2, deviceTypes: [1296], clusters: [29, 144, 145, 156], power: 0, energy: 5.06 }
	]
};

describe('toMatter', () => {
	it('maps brightness to MoveToLevelWithOnOff', () => {
		expect(toMatter({ do: 'level', percent: 50 })).toEqual({
			op: 'invoke',
			cluster: 8,
			command: 4,
			data: { '0:U8': 127, '1:U16': 3, '2:U8': 0, '3:U8': 0 }
		});
	});

	it('writes setpoints in 1/100 °C', () => {
		expect(toMatter({ do: 'setpoint', which: 'heat', celsius: 21.5 })).toEqual({
			op: 'write',
			cluster: 0x0201,
			attribute: 0x12,
			type: 'I16',
			value: 2150
		});
	});

	it('turns open percent into closed 1/100 %', () => {
		expect(toMatter({ do: 'position', openPercent: 25 })).toMatchObject({
			command: 5,
			data: { '0:U16': 7500 }
		});
	});

	it('sends door lock commands timed', () => {
		expect(toMatter({ do: 'unlock' })).toMatchObject({
			cluster: 0x0101,
			command: 1,
			timedMs: 5000
		});
	});
});

describe('tiles', () => {
	it('gives one tile per device, with all its useful endpoints', () => {
		const tiles = tilesOf([lamp, sensor, plug]);
		expect(tiles.map((t) => [t.name, t.kind, t.eps.map((e) => e.id)])).toEqual([
			['Desk lamp', 'light', [1]],
			['Living room', 'climate', [1, 2]],
			['Waterpump', 'plug', [1, 2]]
		]);
	});

	it('puts the controllable endpoint first', () => {
		const [tile] = tilesOf([{ ...plug, endpoints: [...plug.endpoints].reverse() }]);
		expect(tile.ep.id).toBe(1);
		expect(controlGroups(tile)).toEqual([{ ep: tile.ep }]);
	});

	it('shows sensor endpoints before they report a value', () => {
		const door: Node = {
			id: 30,
			name: 'Front door',
			state: 'offline',
			online: false,
			endpoints: [
				{ id: 0, deviceTypes: [22], clusters: [29, 40] },
				{ id: 1, deviceTypes: [21], clusters: [3, 29, 69], stateValue: null }
			]
		};
		const [tile] = tilesOf([door]);
		expect([tile.kind, tile.ep.id]).toEqual(['contact', 1]);
		expect(tileReadings(tile)).toEqual([{ label: 'Contact', value: '—' }]);
	});

	it('summarises a dimmed light', () => {
		expect(summary(lamp.endpoints[0])).toBe('On · 50 %');
	});
});
