import * as v from 'valibot';
import { command, query } from '$app/server';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';
import { text } from '#lib/server/validation.js';
import { SettingsBase, ownSettings, setSettings } from '#lib/services/settings/settings.server.js';
import {
	cast,
	checkReceiver,
	control,
	findReceivers,
	forgetReceiver,
	status,
	type DlnaConfig
} from './index.server';

/** What plays on the receiver, its position and volume. */
export const getReceiverStatus = query(v.string(), (id) => service(() => status(id)));

const item = v.pipe(v.string(), v.nonEmpty(), v.maxLength(500));
const kind = v.pipe(v.string(), v.regex(/^[a-z-]+$/));

export const castToReceiver = command(
	v.object({
		receiver: v.string(),
		media: v.object({
			connection: v.string(),
			kind,
			item,
			title: text(300),
			artist: v.optional(text(300)),
			album: v.optional(text(300)),
			duration: v.optional(v.pipe(v.number(), v.minValue(0))),
			cover: v.optional(
				v.object({
					kind,
					item,
					search: v.optional(v.pipe(v.string(), v.regex(/^(\?[\w=&-]*)?$/)))
				})
			)
		})
	}),
	async ({ receiver, media }) => {
		await service(() => cast(receiver, media));
		void getReceiverStatus(receiver).refresh();
	}
);

export const controlReceiver = command(
	v.object({
		receiver: v.string(),
		action: v.variant('do', [
			v.object({ do: v.picklist(['play', 'pause', 'stop']) }),
			v.object({ do: v.literal('seek'), seconds: v.pipe(v.number(), v.minValue(0)) }),
			v.object({
				do: v.literal('volume'),
				percent: v.pipe(v.number(), v.minValue(0), v.maxValue(100))
			})
		])
	}),
	async ({ receiver, action }) => {
		await service(() => control(receiver, action));
		// awaited: the new state rides along with the command's response
		await getReceiverStatus(receiver)
			.refresh()
			.catch(() => {});
	}
);

// ---- settings ----

export const getDlnaSettings = query(v.string(), async (id) => {
	const { name, icon, config } = await ownSettings<DlnaConfig>(id, 'dlna');
	return { name, icon, ...config };
});

/** Searches the network for receivers; takes a few seconds. */
export const searchReceivers = command(async () => {
	requireAdmin();
	return service(findReceivers);
});

const Settings = v.object({
	...SettingsBase,
	location: v.pipe(
		text(500),
		v.nonEmpty('Pick a receiver or enter the address of its description'),
		v.regex(/^https?:\/\/[^\s/]+/i, 'The address has to start with http://')
	),
	udn: text(200),
	base: v.pipe(
		text(500),
		v.regex(/^(https?:\/\/[^\s/]+\/?)?$/i, 'Enter an address like http://192.168.1.10:3000')
	)
});

const configOf = ({ location, udn, base }: v.InferOutput<typeof Settings>): DlnaConfig => ({
	location,
	udn,
	base: base.replace(/\/+$/, '')
});

export const checkDlnaSettings = command(Settings, async (s) => {
	requireAdmin();
	return service(() => checkReceiver(configOf(s)));
});

export const saveDlnaSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('dlna', { ...s, config: configOf(s) });
	await forgetReceiver(id);
	if (s.id) void getDlnaSettings(s.id).refresh();
	return id;
});
