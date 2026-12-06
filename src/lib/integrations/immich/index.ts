import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import Services from './Services.svelte';
import { ambientPhotos } from './ambient';

register({
	id: 'immich',
	label: 'Photos (Immich)',
	description: 'Albums and photos of an Immich server, and a picture frame of pinned albums.',
	icon: 'image',
	Settings,
	View,
	Tile,
	Glance,
	Services,
	ambientPhotos
});
