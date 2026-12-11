import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { outputService } from '#lib/services/output/index.js';
import { sendToReceiver, controlReceiver, getReceiverStatus, listReceivers } from './dlna.remote';
import { receiverTopic } from './types';
import View from './View.svelte';
import Settings from './Settings.svelte';

const id = 'dlna';
integrationService.register({
	id,
	label: 'Receivers (DLNA)',
	description:
		'Plays music, photos and videos of the other connections on TVs, radios, speakers or other DLNA receivers.',
	icon: 'tv'
});
settingsService.register(id, Settings);
viewService.register(id, View);
outputService.register(id, {
	kinds: ['audio', 'image', 'video'],
	targets: (connection) => listReceivers(connection),
	// a receiver fetches the media itself and is told what to do, the tablet's audio too
	remote: {
		send: (connection, receiver, media) => sendToReceiver({ connection, receiver, media }),
		control: (connection, receiver, action) => controlReceiver({ connection, receiver, action }),
		status: async (connection, receiver) => {
			// a query answers from its cache while it is held: a poll wants what plays now
			const status = getReceiverStatus({ connection, receiver });
			await status.refresh();
			return status;
		},
		topic: receiverTopic
	}
});
