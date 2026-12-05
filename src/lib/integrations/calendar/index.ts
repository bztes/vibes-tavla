import type { Integration } from '../registry';
import View from './CalendarView.svelte';
import Tile from './Tile.svelte';
import Glance from './Glance.svelte';

export default { provider: 'calendar', View, Tile, Glance } satisfies Integration;
