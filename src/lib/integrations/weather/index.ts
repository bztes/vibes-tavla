import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { tileService } from '#lib/services/tile/index.js';
import { glanceService } from '#lib/services/glance/index.js';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';

const id = 'weather';
integrationService.register({
	id,
	label: 'Weather',
	description: 'Current weather and a 7-day forecast for any place in the world, by Open-Meteo.',
	icon: 'weather'
});
settingsService.register(id, Settings);
viewService.register(id, View);
tileService.register(id, Tile);
glanceService.register(id, Glance);
