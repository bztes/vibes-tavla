/**
 * The view service: each integration's full-screen view of a connection, shown by
 * <ConnectionView>. Required.
 */
import type { Component } from 'svelte';
import type { ConnectionInfo } from '#lib/integrations/types.js';
import { Service } from '../service';

export const viewService = new Service<Component<{ connection: ConnectionInfo }>>('view');
