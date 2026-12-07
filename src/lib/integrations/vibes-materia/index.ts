import { integrationService } from '#lib/services/integration/index.js';
import { settingsService } from '#lib/services/settings/index.js';
import { viewService } from '#lib/services/view/index.js';
import { tileService } from '#lib/services/tile/index.js';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';

const id = 'vibes-materia';
integrationService.register({
	id,
	label: 'Vibes Materia',
	description: 'Lights, plugs, climate, blinds, sensors and scenes of a Matter hub.',
	icon: 'house'
});
settingsService.register(id, Settings);
viewService.register(id, View);
tileService.register(id, Tile);
