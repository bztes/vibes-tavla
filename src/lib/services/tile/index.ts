/**
 * The tile service: a connection's tile on the home screen, a <HomeTile> with a live glance, shown
 * by <AppTile>. Without one, the tile shows icon and name.
 */
import type { Component } from 'svelte';
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

export const tileService = new Service<Component<{ connection: ConnectionInfo }>>('tile');
