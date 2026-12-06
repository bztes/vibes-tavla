import * as v from 'valibot';
import { command, query } from '$app/server';
import { materiaOf, checkMateriaConnection, type MateriaConfig } from './index.server';
import {
	SettingsBase,
	getSettings,
	setSettings,
	keepSecret
} from '#lib/server/integrations/settings.js';
import { text, address } from '#lib/server/validation.js';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';

/** Devices and scenes. Public like the dashboard itself; the hub account limits what is shown. */
export const getHubState = query(v.string(), async (id) =>
	service(async () => (await materiaOf(id)).state())
);

const action = v.variant('do', [
	v.object({ do: v.picklist(['on', 'off', 'toggle', 'open', 'close', 'stop', 'lock', 'unlock']) }),
	v.object({ do: v.literal('level'), percent: v.pipe(v.number(), v.minValue(1), v.maxValue(100)) }),
	v.object({
		do: v.literal('colorTemperature'),
		mireds: v.pipe(v.number(), v.minValue(100), v.maxValue(1000))
	}),
	v.object({
		do: v.literal('position'),
		openPercent: v.pipe(v.number(), v.minValue(0), v.maxValue(100))
	}),
	v.object({
		do: v.literal('setpoint'),
		which: v.picklist(['heat', 'cool']),
		celsius: v.pipe(v.number(), v.minValue(5), v.maxValue(35))
	}),
	v.object({
		do: v.literal('systemMode'),
		mode: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(9))
	}),
	v.object({
		do: v.literal('fanMode'),
		mode: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(6))
	})
]);

export const hubAct = command(
	v.object({
		id: v.string(),
		node: v.pipe(v.number(), v.integer()),
		endpoint: v.pipe(v.number(), v.integer()),
		action
	}),
	async ({ id, node, endpoint, action }) => {
		await service(async () => (await materiaOf(id)).act(node, endpoint, action));
		// awaited: the fresh state rides along with the command's response (single-flight)
		await getHubState(id)
			.refresh()
			.catch(() => {});
	}
);

export const activateScene = command(
	v.object({ id: v.string(), scene: v.pipe(v.number(), v.integer()) }),
	async ({ id, scene }) => {
		await service(async () => (await materiaOf(id)).activateScene(scene));
		void getHubState(id).refresh();
	}
);

// ---- settings ----

/** The settings for the form; the password or device API token stays here. */
export const getMateriaSettings = query(v.string(), async (id) => {
	requireAdmin();
	const { name, icon, config } = await getSettings<MateriaConfig>(id, 'vibes-materia');
	return { name, icon, url: config.url, user: config.user ?? '', secretSet: !!config.secret };
});

const Settings = v.object({
	...SettingsBase,
	url: address('hub address'),
	user: text(200),
	/** empty keeps the stored one */
	secret: text(500)
});

async function configOf({ id, url, user, secret }: v.InferOutput<typeof Settings>) {
	secret = await keepSecret<MateriaConfig>(
		id,
		'vibes-materia',
		'secret',
		secret,
		'Enter the password or device API token'
	);
	return { url, user, secret } satisfies MateriaConfig;
}

/** Tries the settings without saving them. */
export const checkMateriaSettings = command(Settings, async (s) => {
	requireAdmin();
	const config = await configOf(s);
	return service(() => checkMateriaConnection(config));
});

/** Adds a hub (no id) or changes one; resolves with its id. */
export const saveMateriaSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('vibes-materia', { ...s, config: await configOf(s) });
	if (s.id) void getMateriaSettings(s.id).refresh();
	return id;
});
