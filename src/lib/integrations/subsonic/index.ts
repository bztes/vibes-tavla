import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';
import Services from './Services.svelte';

register({
	id: 'subsonic',
	label: 'Music (Subsonic)',
	description: 'Albums, playlists and playback from vibes-stream or another OpenSubsonic server.',
	icon: 'music',
	Settings,
	View,
	Tile,
	Glance,
	Services
});
