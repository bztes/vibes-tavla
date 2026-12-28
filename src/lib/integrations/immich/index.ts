import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { tileService } from '#lib/services/tile/index.js';
import { glanceService } from '#lib/services/glance/index.js';
import { wallpaperService } from '#lib/services/wallpaper/index.js';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import { wallpaper } from './ambient';

const id = 'immich';
integrationService.register({
	id,
	label: 'Photos (Immich)',
	description:
		'Albums and photos of an Immich server, and a picture frame of pinned albums and photos.',
	icon: 'image'
});
settingsService.register(id, Settings);
viewService.register(id, View);
tileService.register(id, Tile);
glanceService.register(id, Glance);
wallpaperService.register(id, wallpaper);
