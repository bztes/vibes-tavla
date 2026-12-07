/** Talks to the REST API of a Vibes Materia hub (matter-controller feature). */
import type { HubAction, HubState, Node, Scene } from './types';
import { CLUSTER } from './types';
import { ServiceError, baseUrl, fetchService } from '#lib/server/integrations/http.js';
import { getSettings } from '#lib/services/settings/settings.server.js';

export interface MateriaConfig {
	url: string;
	/** hub account; empty: `secret` is the device API token */
	user?: string;
	secret: string;
}

/** Session tokens of hub accounts by sessionKey (they live in the hub's RAM, so they can vanish). */
const sessions = new Map<string, string>();

const sessionKey = (c: MateriaConfig) => `${baseUrl(c.url)}\n${c.user}\n${c.secret}`;

async function login(c: MateriaConfig) {
	const res = await fetchService(`${baseUrl(c.url)}/api/v1/auth/login`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ user: c.user, password: c.secret })
	});
	if (res.status === 401) throw new ServiceError('The hub refused the account or password', 401);
	if (!res.ok) throw new ServiceError(`Hub login failed (${res.status})`);
	const body = (await res.json()) as { token: string; mustChange?: boolean };
	if (body.mustChange)
		throw new ServiceError(
			'This hub account still has its generated password. Log in on the hub once and set a new one.',
			403
		);
	return body.token;
}

async function errorText(res: Response) {
	const body = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
	return body?.error ?? body?.message ?? `HTTP ${res.status}`;
}

export class Materia {
	constructor(private readonly config: MateriaConfig) {}

	private async token(fresh = false) {
		const c = this.config;
		if (!c.user) return c.secret;
		const key = sessionKey(c);
		const cached = sessions.get(key);
		if (!fresh && cached) return cached;
		const token = await login(c);
		sessions.set(key, token);
		return token;
	}

	async request<T>(method: string, path: string, body?: unknown): Promise<T> {
		const send = async (token: string) =>
			fetchService(`${baseUrl(this.config.url)}${path}`, {
				method,
				headers: {
					authorization: `Bearer ${token}`,
					...(body === undefined ? {} : { 'content-type': 'application/json' })
				},
				body: body === undefined ? undefined : JSON.stringify(body)
			});
		let res = await send(await this.token());
		// the hub restarted or the session ran out: log in again once
		if (res.status === 401 && this.config.user) res = await send(await this.token(true));
		if (res.status === 401)
			throw new ServiceError(
				this.config.user ? 'The hub refused the session' : 'The hub refused the API token',
				401
			);
		if (!res.ok) throw new ServiceError(await errorText(res), res.status >= 500 ? 502 : res.status);
		return (await res.json().catch(() => ({}))) as T;
	}

	async state(): Promise<HubState> {
		const [nodes, scenes] = await Promise.all([
			this.request<{ nodes: Node[] }>('GET', '/api/v1/controller/nodes'),
			// hubs without automations have no scenes
			this.request<{ scenes: Scene[] }>('GET', '/api/v1/controller/scenes').catch(() => ({
				scenes: []
			}))
		]);
		return {
			nodes: nodes.nodes ?? [],
			scenes: (scenes.scenes ?? []).map(({ id, name, access, active }) => ({
				id,
				name,
				access,
				active
			}))
		};
	}

	act(node: number, endpoint: number, action: HubAction) {
		const op = toMatter(action);
		const { op: kind, ...rest } = op;
		const path = kind === 'write' ? '/api/v1/controller/write' : '/api/v1/controller/invoke';
		return this.request('POST', path, { node, endpoint, ...rest });
	}

	activateScene(scene: number) {
		return this.request('POST', `/api/v1/controller/scenes/${scene}/activate`);
	}
}

type MatterOp =
	| {
			op: 'invoke';
			cluster: number;
			command: number;
			data?: Record<string, number>;
			timedMs?: number;
	  }
	| { op: 'write'; cluster: number; attribute: number; type: string; value: number };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const invoke = (cluster: number, command: number, data?: Record<string, number>): MatterOp => ({
	op: 'invoke',
	cluster,
	command,
	...(data ? { data } : {})
});

/** Command and attribute IDs from the Matter spec (as in vibes-materia's `#sdk/matter`). */
export function toMatter(a: HubAction): MatterOp {
	switch (a.do) {
		case 'off':
			return invoke(CLUSTER.onOff, 0x00);
		case 'on':
			return invoke(CLUSTER.onOff, 0x01);
		case 'toggle':
			return invoke(CLUSTER.onOff, 0x02);
		case 'level':
			// MoveToLevelWithOnOff: level, transitionTime (1/10 s), optionsMask, optionsOverride
			return invoke(CLUSTER.levelControl, 0x04, {
				'0:U8': clamp(Math.round((a.percent / 100) * 254), 1, 254),
				'1:U16': 3,
				'2:U8': 0,
				'3:U8': 0
			});
		case 'colorTemperature':
			return invoke(CLUSTER.colorControl, 0x0a, {
				'0:U16': Math.round(a.mireds),
				'1:U16': 3,
				'2:U8': 0,
				'3:U8': 0
			});
		case 'open':
			return invoke(CLUSTER.windowCovering, 0x00);
		case 'close':
			return invoke(CLUSTER.windowCovering, 0x01);
		case 'stop':
			return invoke(CLUSTER.windowCovering, 0x02);
		case 'position':
			// GoToLiftPercentage takes how far it is closed, in 1/100 %
			return invoke(CLUSTER.windowCovering, 0x05, {
				'0:U16': Math.round((100 - clamp(a.openPercent, 0, 100)) * 100)
			});
		case 'lock':
			return { ...invoke(CLUSTER.doorLock, 0x00), timedMs: 5000 } as MatterOp;
		case 'unlock':
			return { ...invoke(CLUSTER.doorLock, 0x01), timedMs: 5000 } as MatterOp;
		case 'setpoint':
			return {
				op: 'write',
				cluster: CLUSTER.thermostat,
				attribute: a.which === 'heat' ? 0x12 : 0x11,
				type: 'I16',
				value: Math.round(a.celsius * 100)
			};
		case 'systemMode':
			return {
				op: 'write',
				cluster: CLUSTER.thermostat,
				attribute: 0x1c,
				type: 'U8',
				value: a.mode
			};
		case 'fanMode':
			return {
				op: 'write',
				cluster: CLUSTER.fanControl,
				attribute: 0x00,
				type: 'U8',
				value: a.mode
			};
	}
}

export const materiaOf = async (id: string) =>
	new Materia((await getSettings<MateriaConfig>(id, 'vibes-materia')).config);

/** The settings' "Check connection" button: connects with a configuration that is not saved yet. */
export async function checkMateriaConnection(config: MateriaConfig) {
	const { nodes } = await new Materia(config).state();
	return `Connected: ${nodes.length} device${nodes.length === 1 ? '' : 's'}`;
}
