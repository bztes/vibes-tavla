import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import Services from './Services.svelte';

register({
	id: 'timers',
	label: 'Timers & alarms',
	description: 'Kitchen timers and alarms that ring on every tablet, shared between them.',
	icon: 'timer',
	Settings,
	View,
	Tile,
	Glance,
	Services
});
