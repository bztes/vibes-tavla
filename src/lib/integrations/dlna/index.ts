import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { castService } from '#lib/services/cast/index.js';
import { castToReceiver, controlReceiver, getReceiverStatus } from './dlna.remote';
import View from './View.svelte';
import Settings from './Settings.svelte';

const id = 'dlna';
integrationService.register({
	id,
	label: 'Receiver (DLNA)',
	description:
		'Plays music, photos and videos of the other connections on a TV, radio, speaker or other DLNA receiver.',
	icon: 'tv'
});
settingsService.register(id, Settings);
viewService.register(id, View);
castService.register(id, {
	cast: (receiver, media) => castToReceiver({ receiver, media }),
	control: (receiver, action) => controlReceiver({ receiver, action }),
	status: (receiver) => getReceiverStatus(receiver)
});
