import { register } from '../register';
import View from './View.svelte';
import Settings from './Settings.svelte';
import Tile from './Tile.svelte';

register({
	id: 'vibes-materia',
	label: 'Vibes Materia',
	description: 'Lights, plugs, climate, blinds, sensors and scenes of a Matter hub.',
	icon: 'house',
	Settings,
	View,
	Tile
});
