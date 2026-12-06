import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import Services from './Services.svelte';

register({
	id: 'calendar',
	label: 'Calendar',
	description:
		'Upcoming events of ICS feeds and CalDAV calendars, as a month and an agenda, with their reminders.',
	icon: 'calendar',
	Settings,
	View,
	Tile,
	Glance,
	Services
});
