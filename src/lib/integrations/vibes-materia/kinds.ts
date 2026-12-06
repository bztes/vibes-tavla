import type { Component } from 'svelte';
import {
	Blinds,
	DoorClosed,
	DoorOpen,
	Droplets,
	Fan,
	Gauge,
	Lightbulb,
	Lock,
	LockOpen,
	PersonStanding,
	Plug,
	Thermometer
} from '@lucide/svelte';
import type { DeviceKind, Endpoint } from './types';

export function kindIcon(kind: DeviceKind, ep: Endpoint): Component {
	switch (kind) {
		case 'light':
			return Lightbulb;
		case 'plug':
			return Plug;
		case 'thermostat':
		case 'climate':
			return Thermometer;
		case 'fan':
			return Fan;
		case 'blinds':
			return Blinds;
		case 'lock':
			return ep.lockState === 1 ? Lock : LockOpen;
		case 'contact':
			return ep.stateValue === false ? DoorOpen : DoorClosed;
		case 'leak':
			return Droplets;
		case 'motion':
			return PersonStanding;
		default:
			return Gauge;
	}
}
