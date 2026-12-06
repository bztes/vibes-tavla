/**
 * What a Vibes Materia hub reports (`GET /api/v1/controller/nodes`, `/scenes`) and how the dashboard
 * describes it. Client-safe; mirrors `plugins/features/matter-controller/ui` of vibes-materia.
 */

export const CLUSTER = {
	onOff: 0x0006,
	levelControl: 0x0008,
	booleanState: 0x0045,
	doorLock: 0x0101,
	windowCovering: 0x0102,
	thermostat: 0x0201,
	fanControl: 0x0202,
	colorControl: 0x0300,
	illuminanceMeasurement: 0x0400,
	temperatureMeasurement: 0x0402,
	pressureMeasurement: 0x0403,
	relativeHumidityMeasurement: 0x0405,
	occupancySensing: 0x0406,
	electricalPowerMeasurement: 0x0090,
	electricalEnergyMeasurement: 0x0091
} as const;

export const DEVICE_TYPE = {
	onOffLight: 0x0100,
	dimmableLight: 0x0101,
	colorTemperatureLight: 0x010c,
	extendedColorLight: 0x010d,
	onOffPlugInUnit: 0x010a,
	dimmablePlugInUnit: 0x010b,
	contactSensor: 0x0015,
	waterLeakDetector: 0x0043,
	occupancySensor: 0x0107,
	temperatureSensor: 0x0302,
	humiditySensor: 0x0307,
	doorLock: 0x000a,
	windowCovering: 0x0202,
	fan: 0x002b,
	airPurifier: 0x002d,
	roomAirConditioner: 0x0072,
	thermostat: 0x0301
} as const;

export type Access = 'none' | 'read' | 'write';

export interface Endpoint {
	id: number;
	access?: Access;
	deviceTypes: number[];
	clusters?: number[];
	on?: boolean | null;
	/** 1–254 */
	level?: number | null;
	/** mireds */
	colorTemperature?: number | null;
	colorTempMin?: number | null;
	colorTempMax?: number | null;
	/** 0 open – 100 closed */
	closedPercent?: number | null;
	/** 0 not fully locked, 1 locked, 2 unlocked, 3 unlatched */
	lockState?: number | null;
	localTemperature?: number | null;
	outdoorTemperature?: number | null;
	/** 0 off, 1 auto, 3 cool, 4 heat, 7 fan, 8 dry … */
	systemMode?: number | null;
	heatingSetpoint?: number | null;
	coolingSetpoint?: number | null;
	controlSequence?: number | null;
	/** 0 off, 1 low, 2 medium, 3 high, 5 auto */
	fanMode?: number | null;
	temperature?: number | null;
	humidity?: number | null;
	stateValue?: boolean | null;
	occupied?: boolean | null;
	illuminance?: number | null;
	pressure?: number | null;
	power?: number | null;
	energy?: number | null;
}

export interface Node {
	id: number;
	name: string;
	access?: Access;
	state: 'connecting' | 'online' | 'offline';
	online: boolean;
	tags?: string[];
	battery?: number;
	batteryLevel?: 'ok' | 'warning' | 'critical';
	endpoints: Endpoint[];
}

export interface Scene {
	id: number;
	name: string;
	access?: Access;
	active?: boolean;
}

export interface HubState {
	nodes: Node[];
	scenes: Scene[];
}

/** What the dashboard can do to an endpoint; the server turns it into a Matter request. */
export type HubAction =
	| { do: 'on' | 'off' | 'toggle' }
	| { do: 'level'; percent: number }
	| { do: 'colorTemperature'; mireds: number }
	| { do: 'open' | 'close' | 'stop' }
	| { do: 'position'; openPercent: number }
	| { do: 'lock' | 'unlock' }
	| { do: 'setpoint'; which: 'heat' | 'cool'; celsius: number }
	| { do: 'systemMode'; mode: number }
	| { do: 'fanMode'; mode: number };

const has = (ep: Endpoint, cluster: number) => clustersOf(ep).includes(cluster);
const is = (ep: Endpoint, ...types: number[]) => types.some((t) => ep.deviceTypes.includes(t));

const ATTRIBUTE_CLUSTERS: [keyof Endpoint, number][] = [
	['on', CLUSTER.onOff],
	['level', CLUSTER.levelControl],
	['colorTemperature', CLUSTER.colorControl],
	['closedPercent', CLUSTER.windowCovering],
	['lockState', CLUSTER.doorLock],
	['systemMode', CLUSTER.thermostat],
	['heatingSetpoint', CLUSTER.thermostat],
	['fanMode', CLUSTER.fanControl],
	['temperature', CLUSTER.temperatureMeasurement],
	['humidity', CLUSTER.relativeHumidityMeasurement],
	['stateValue', CLUSTER.booleanState],
	['occupied', CLUSTER.occupancySensing],
	['illuminance', CLUSTER.illuminanceMeasurement],
	['pressure', CLUSTER.pressureMeasurement],
	['power', CLUSTER.electricalPowerMeasurement],
	['energy', CLUSTER.electricalEnergyMeasurement]
];

/** Server clusters; older hubs don't report them, then they follow from the attributes. */
export const clustersOf = (ep: Endpoint): number[] =>
	ep.clusters ?? [...new Set(ATTRIBUTE_CLUSTERS.filter(([k]) => k in ep).map(([, c]) => c))];

export const canWrite = (node: Node, ep: Endpoint) =>
	node.online && (ep.access ?? node.access ?? 'write') === 'write';

export type DeviceKind =
	| 'light'
	| 'plug'
	| 'thermostat'
	| 'fan'
	| 'blinds'
	| 'lock'
	| 'contact'
	| 'leak'
	| 'motion'
	| 'climate'
	| 'sensor';

const D = DEVICE_TYPE;

export function deviceKind(ep: Endpoint): DeviceKind | undefined {
	if (is(ep, D.onOffLight, D.dimmableLight, D.colorTemperatureLight, D.extendedColorLight))
		return 'light';
	if (is(ep, D.thermostat, D.roomAirConditioner) || has(ep, CLUSTER.thermostat))
		return 'thermostat';
	if (is(ep, D.fan, D.airPurifier) || has(ep, CLUSTER.fanControl)) return 'fan';
	if (is(ep, D.windowCovering) || has(ep, CLUSTER.windowCovering)) return 'blinds';
	if (is(ep, D.doorLock) || has(ep, CLUSTER.doorLock)) return 'lock';
	if (is(ep, D.contactSensor)) return 'contact';
	if (is(ep, D.waterLeakDetector)) return 'leak';
	if (is(ep, D.occupancySensor) || has(ep, CLUSTER.occupancySensing)) return 'motion';
	if (
		is(ep, D.temperatureSensor, D.humiditySensor) ||
		has(ep, CLUSTER.temperatureMeasurement) ||
		has(ep, CLUSTER.relativeHumidityMeasurement)
	)
		return 'climate';
	if (has(ep, CLUSTER.onOff)) return 'plug';
	if (hasReadings(ep)) return 'sensor';
	return undefined;
}

export interface Reading {
	label: string;
	value: string;
	unit?: string;
	warn?: boolean;
}

const fixed = (v: number | null | undefined, digits: number) =>
	v == null ? undefined : v.toFixed(digits);

const SENSOR_CLUSTERS = [
	CLUSTER.temperatureMeasurement,
	CLUSTER.relativeHumidityMeasurement,
	CLUSTER.illuminanceMeasurement,
	CLUSTER.pressureMeasurement,
	CLUSTER.electricalPowerMeasurement,
	CLUSTER.electricalEnergyMeasurement,
	CLUSTER.booleanState,
	CLUSTER.occupancySensing
];

/** Something it measures, whether or not the hub has a value for it yet. */
export const hasReadings = (ep: Endpoint) => SENSOR_CLUSTERS.some((c) => has(ep, c));

/** Shown for a measurement the hub has no value for yet. */
export const NO_VALUE = '—';

/** Measurements of an endpoint, for its tile; "—" for those without a value yet. */
export function readingsOf(ep: Endpoint): Reading[] {
	const out: Reading[] = [];
	const add = (label: string, value: string | undefined, unit?: string, warn?: boolean) => {
		out.push(value === undefined ? { label, value: NO_VALUE } : { label, value, unit, warn });
	};
	if (has(ep, CLUSTER.temperatureMeasurement)) add('Temperature', fixed(ep.temperature, 1), '°C');
	if (has(ep, CLUSTER.relativeHumidityMeasurement)) add('Humidity', fixed(ep.humidity, 0), '%');
	if (has(ep, CLUSTER.illuminanceMeasurement)) add('Light', fixed(ep.illuminance, 0), 'lx');
	if (has(ep, CLUSTER.pressureMeasurement)) add('Pressure', fixed(ep.pressure, 0), 'hPa');
	if (has(ep, CLUSTER.electricalPowerMeasurement))
		add('Power', fixed(ep.power, ep.power != null && Math.abs(ep.power) < 10 ? 1 : 0), 'W');
	if (has(ep, CLUSTER.electricalEnergyMeasurement))
		add('Energy', fixed(ep.energy, ep.energy != null && ep.energy < 100 ? 2 : 1), 'kWh');
	if (has(ep, CLUSTER.booleanState)) {
		const v = ep.stateValue;
		if (is(ep, D.contactSensor))
			add('Contact', v == null ? undefined : v ? 'Closed' : 'Open', '', v === false);
		else if (is(ep, D.waterLeakDetector))
			add('Water', v == null ? undefined : v ? 'Leak' : 'Dry', '', v === true);
		else add('State', v == null ? undefined : v ? 'On' : 'Off');
	}
	if (has(ep, CLUSTER.occupancySensing))
		add('Occupancy', ep.occupied == null ? undefined : ep.occupied ? 'Occupied' : 'Clear');
	return out;
}

/** Something to switch or set: the tile opens controls on tap. */
export const hasControls = (ep: Endpoint) =>
	[
		CLUSTER.onOff,
		CLUSTER.levelControl,
		CLUSTER.colorControl,
		CLUSTER.windowCovering,
		CLUSTER.doorLock,
		CLUSTER.thermostat,
		CLUSTER.fanControl
	].some((c) => has(ep, c));

export const controls = (ep: Endpoint) => ({
	onOff: has(ep, CLUSTER.onOff),
	level: has(ep, CLUSTER.levelControl),
	colorTemperature: has(ep, CLUSTER.colorControl) && ep.colorTemperature !== undefined,
	blinds: has(ep, CLUSTER.windowCovering),
	lock: has(ep, CLUSTER.doorLock),
	thermostat: has(ep, CLUSTER.thermostat),
	fan: has(ep, CLUSTER.fanControl)
});

export const isActive = (ep: Endpoint) =>
	ep.on === true ||
	(ep.systemMode != null && ep.systemMode !== 0 && ep.on !== false) ||
	(ep.fanMode != null && ep.fanMode !== 0) ||
	(ep.closedPercent != null && ep.closedPercent < 100 && deviceKind(ep) === 'blinds') ||
	ep.lockState === 2 ||
	ep.lockState === 3;

export const isAlert = (ep: Endpoint) => readingsOf(ep).some((r) => r.warn);

const LOCK_STATES = ['Not fully locked', 'Locked', 'Unlocked', 'Unlatched'];
export const FAN_MODES = [
	{ value: 0, label: 'Off' },
	{ value: 1, label: 'Low' },
	{ value: 2, label: 'Medium' },
	{ value: 3, label: 'High' },
	{ value: 5, label: 'Auto' }
];
const FAN = ['Off', 'Low', 'Medium', 'High', 'On', 'Auto', 'Smart'];

export const SYSTEM_MODES: Record<number, string> = {
	0: 'Off',
	1: 'Auto',
	3: 'Cool',
	4: 'Heat',
	7: 'Fan',
	8: 'Dry'
};

/** The modes a thermostat offers, from its ControlSequenceOfOperation. */
export function systemModes(ep: Endpoint): number[] {
	if (is(ep, D.roomAirConditioner)) return [0, 1, 3, 4, 8, 7];
	const seq = ep.controlSequence ?? 4;
	const cool = [0, 1, 4, 5].includes(seq);
	const heat = [2, 3, 4, 5].includes(seq);
	return [0, ...(cool && heat ? [1] : []), ...(cool ? [3] : []), ...(heat ? [4] : [])];
}

export const percentOfLevel = (level: number | null | undefined) =>
	level == null ? 0 : Math.round((level / 254) * 100);

/** One short line, e.g. "On · 70 %", "21.5 °C · heating to 22°". */
export function summary(ep: Endpoint): string | undefined {
	if (has(ep, CLUSTER.thermostat)) {
		const parts: string[] = [];
		if (ep.localTemperature != null) parts.push(`${ep.localTemperature.toFixed(1)} °C`);
		if (ep.systemMode === 0 || ep.on === false) parts.push('Off');
		else if (ep.systemMode === 3 && ep.coolingSetpoint != null)
			parts.push(`cooling to ${ep.coolingSetpoint}°`);
		else if (ep.heatingSetpoint != null) parts.push(`heating to ${ep.heatingSetpoint}°`);
		return parts.join(' · ') || undefined;
	}
	if (has(ep, CLUSTER.doorLock) && ep.lockState != null) return LOCK_STATES[ep.lockState];
	if (has(ep, CLUSTER.windowCovering) && ep.closedPercent != null) {
		const p = Math.round(ep.closedPercent);
		return p <= 0 ? 'Open' : p >= 100 ? 'Closed' : `${100 - p} % open`;
	}
	if (has(ep, CLUSTER.fanControl) && ep.fanMode != null) return FAN[ep.fanMode];
	if (has(ep, CLUSTER.onOff) && ep.on != null) {
		if (!ep.on) return 'Off';
		if (has(ep, CLUSTER.levelControl) && ep.level != null)
			return `On · ${percentOfLevel(ep.level)} %`;
		if (ep.power != null) return `On · ${Math.round(ep.power)} W`;
		return 'On';
	}
	return undefined;
}

/** A tile: one device (node) with the endpoints worth showing. */
export interface Tile {
	key: string;
	node: Node;
	/** endpoints with controls or readings; controllable ones first */
	eps: Endpoint[];
	/** the endpoint the tile is about: the first controllable one, else the first sensor */
	ep: Endpoint;
	name: string;
	kind: DeviceKind;
}

const KIND_NAMES: Record<DeviceKind, string> = {
	light: 'Light',
	plug: 'Plug',
	thermostat: 'Thermostat',
	fan: 'Fan',
	blinds: 'Blinds',
	lock: 'Lock',
	contact: 'Contact',
	leak: 'Leak sensor',
	motion: 'Motion',
	climate: 'Climate',
	sensor: 'Sensor'
};

const useful = (ep: Endpoint) =>
	(ep.access ?? 'write') !== 'none' &&
	(hasControls(ep) || hasReadings(ep)) &&
	deviceKind(ep) !== undefined;

export function tilesOf(nodes: Node[]): Tile[] {
	const tiles: Tile[] = [];
	for (const node of nodes) {
		const eps = node.endpoints
			.filter(useful)
			.sort((a, b) => Number(hasControls(b)) - Number(hasControls(a)) || a.id - b.id);
		const ep = eps[0];
		if (!ep) continue;
		tiles.push({ key: `${node.id}`, node, eps, ep, name: node.name, kind: deviceKind(ep)! });
	}
	return tiles.sort((a, b) => a.name.localeCompare(b.name));
}

/** The endpoints of a tile that have controls, each with a name when there are several. */
export function controlGroups(tile: Tile): { ep: Endpoint; title?: string }[] {
	const eps = tile.eps.filter(hasControls);
	if (eps.length < 2) return eps.map((ep) => ({ ep }));
	const names = eps.map((ep) => KIND_NAMES[deviceKind(ep)!]);
	return eps.map((ep, i) => ({
		ep,
		title: names.filter((n) => n === names[i]).length > 1 ? `${names[i]} ${ep.id}` : names[i]
	}));
}

/** All measurements of a tile's endpoints. */
export const tileReadings = (tile: Tile) => tile.eps.flatMap(readingsOf);

export const tileActive = (tile: Tile) => tile.node.online && tile.eps.some(isActive);
export const tileAlert = (tile: Tile) => tile.node.online && tile.eps.some(isAlert);
export const tileWritable = (tile: Tile) => tile.eps.some((ep) => canWrite(tile.node, ep));

export const allTags = (nodes: Node[]) =>
	[...new Set(nodes.flatMap((n) => n.tags ?? []))].sort((a, b) => a.localeCompare(b));
