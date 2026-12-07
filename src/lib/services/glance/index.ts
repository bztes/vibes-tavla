/**
 * The glance service: a small glance of a connection on the ambient screen, white on the
 * background, in an <AmbientTap>; nothing while nothing is up. <Glances> shows them.
 */
import type { Component } from 'svelte';
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

export const glanceService = new Service<Component<{ connection: ConnectionInfo }>>('glance');
