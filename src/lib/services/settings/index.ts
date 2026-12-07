/**
 * The settings service: each integration's settings form, in the settings dialog. Required.
 * The form loads, checks, tests and saves its settings itself, through the integration's own remote
 * functions, framed by <SettingsForm>; the core only stores them (`./settings.server`).
 */
import type { Component } from 'svelte';
import { Service } from '../service';

/** What an integration's settings form gets. */
export interface SettingsProps {
	/** the connection to edit; none: a new one. A new form is mounted for each. */
	id?: string;
	/** called once saved, with the name it was saved as */
	onsaved: (name: string) => void;
	/** back to the choice of integration (new connections) */
	onback?: () => void;
}

export const settingsService = new Service<Component<SettingsProps>>('settings');
