import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { tileService } from '#lib/services/tile/index.js';
import { glanceService } from '#lib/services/glance/index.js';
import { residentService } from '#lib/services/resident/index.js';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import Resident from './Resident.svelte';

const id = 'subsonic';
integrationService.register({
	id,
	label: 'Music (Subsonic)',
	description: 'Albums, playlists and playback from vibes-stream or another OpenSubsonic server.',
	icon: 'music'
});
settingsService.register(id, Settings);
viewService.register(id, View);
tileService.register(id, Tile);
glanceService.register(id, Glance);
residentService.register(id, Resident);
