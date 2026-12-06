import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';

register({
	id: 'weather',
	label: 'Weather',
	description: 'Current weather and a 7-day forecast for any place in the world, by Open-Meteo.',
	icon: 'weather',
	Settings,
	View,
	Tile,
	Glance
});
