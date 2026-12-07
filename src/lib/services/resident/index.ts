/**
 * The resident service: what an integration needs on every screen (an audio element, a timer
 * that rings), always mounted in the dashboard layout by <Residents>, with all connections of the
 * integration.
 */
import type { Component } from 'svelte';
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

export const residentService = new Service<Component<{ connections: ConnectionInfo[] }>>(
	'resident'
);
