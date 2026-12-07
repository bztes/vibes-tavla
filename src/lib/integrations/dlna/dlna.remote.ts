import * as v from 'valibot';
import { command, query } from '$app/server';
import { requireAdmin } from '#lib/server/auth.js';
import { service } from '#lib/server/integrations/http.js';
import { text } from '#lib/server/validation.js';
import { SettingsBase, ownSettings, setSettings } from '#lib/services/settings/settings.server.js';
import {
	cast,
	checkReceivers,
	control,
	findReceivers,
	forgetReceivers,
	receivers,
	status,
	type DlnaConfig
} from './index.server';

/** The receivers of a connection: id and name. */
export const listReceivers = query(v.string(), (id) => receivers(id));

/** A receiver of a connection. */
const Target = { connection: v.string(), receiver: v.string() };

/** What plays on a receiver, its position and volume. */
export const getReceiverStatus = query(v.object(Target), ({ connection, receiver }) =>
	service(() => status(connection, receiver))
);

const item = v.pipe(v.string(), v.nonEmpty(), v.maxLength(500));
const kind = v.pipe(v.string(), v.regex(/^[a-z-]+$/));

export const castToReceiver = command(
	v.object({
		...Target,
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
	async ({ connection, receiver, media }) => {
		await service(() => cast(connection, receiver, media));
		void getReceiverStatus({ connection, receiver }).refresh();
	}
);

export const controlReceiver = command(
	v.object({
		...Target,
		action: v.variant('do', [
			v.object({ do: v.picklist(['play', 'pause', 'stop']) }),
			v.object({ do: v.literal('seek'), seconds: v.pipe(v.number(), v.minValue(0)) }),
			v.object({
				do: v.literal('volume'),
				percent: v.pipe(v.number(), v.minValue(0), v.maxValue(100))
			})
		])
	}),
	async ({ connection, receiver, action }) => {
		await service(() => control(connection, receiver, action));
		// awaited: the new state rides along with the command's response
		await getReceiverStatus({ connection, receiver })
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

const Receiver = v.object({
	/** none for one just added */
	id: v.optional(v.pipe(v.string(), v.maxLength(40))),
	name: v.pipe(text(40), v.nonEmpty('Name each receiver')),
	location: v.pipe(
		text(500),
		v.nonEmpty('Pick a receiver or enter the address of its description'),
		v.regex(/^https?:\/\/[^\s/]+/i, 'The address has to start with http://')
	),
	udn: text(200)
});

const Settings = v.object({
	...SettingsBase,
	receivers: v.pipe(
		v.array(Receiver),
		v.minLength(1, 'Add a receiver'),
		v.maxLength(20, 'Up to 20 receivers')
	),
	base: v.pipe(
		text(500),
		v.regex(/^(https?:\/\/[^\s/]+\/?)?$/i, 'Enter an address like http://192.168.1.10:3000')
	)
});

function configOf({ receivers, base }: v.InferOutput<typeof Settings>): DlnaConfig {
	const taken = new Set<string>();
	return {
		// a receiver keeps its id, so what tablets picked stays picked; a new one gets one
		receivers: receivers.map(({ id, name, location, udn }) => {
			if (!id || taken.has(id)) id = crypto.randomUUID().slice(0, 8);
			taken.add(id);
			return { id, name, location, udn };
		}),
		base: base.replace(/\/+$/, '')
	};
}

export const checkDlnaSettings = command(Settings, async (s) => {
	requireAdmin();
	return service(() => checkReceivers(configOf(s)));
});

export const saveDlnaSettings = command(Settings, async (s) => {
	requireAdmin();
	const id = await setSettings('dlna', { ...s, config: configOf(s) });
	await forgetReceivers(id);
	if (s.id) {
		void getDlnaSettings(s.id).refresh();
		void listReceivers(s.id).refresh();
	}
	return id;
});
