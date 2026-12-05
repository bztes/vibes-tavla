/**
 * The providers the dashboard talks to. Client-safe: only labels and the fields of the
 * connection form. Server code is in `#lib/server/integrations`, views in `./<provider>/`.
 */
import type { IconKey } from '#lib/icons.js';

export interface ConfigField {
	key: string;
	label: string;
	hint?: string;
	placeholder?: string;
	/** Never sent back to the browser; left empty when editing, it keeps the stored value. */
	secret?: boolean;
	optional?: boolean;
	kind?: 'url' | 'text';
	/** A fixed choice, shown as a select; the first option is the default. */
	options?: { value: string; label: string }[];
	/** Permissions the credential needs; listed under the field, also while editing. */
	permissions?: { name: string; why: string }[];
}

export interface IntegrationType {
	label: string;
	description: string;
	icon: IconKey;
	fields: ConfigField[];
}

export const INTEGRATIONS = {
	'vibes-materia': {
		label: 'Vibes Materia',
		description: 'Lights, plugs, climate, blinds, sensors and scenes of a Matter hub.',
		icon: 'house',
		fields: [
			{
				key: 'url',
				label: 'Hub address',
				kind: 'url',
				placeholder: 'https://home.example.com',
				hint: 'The address you open the hub’s web interface with.'
			},
			{
				key: 'user',
				label: 'Hub account',
				optional: true,
				placeholder: 'dashboard',
				hint: 'Recommended: an account created under Accounts on the hub, with grants for the devices the tablets may show. Leave empty to use the device API token instead.'
			},
			{
				key: 'secret',
				label: 'Password or device API token',
				secret: true,
				hint: 'The password of the account above, or – without an account – the device API token from Vibes Materia studio (full admin access).'
			}
		]
	},
	subsonic: {
		label: 'Music (Subsonic)',
		description: 'Albums, playlists and playback from vibes-stream or another OpenSubsonic server.',
		icon: 'music',
		fields: [
			{
				key: 'url',
				label: 'Server address',
				kind: 'url',
				placeholder: 'https://stream.example.com'
			},
			{
				key: 'apiKey',
				label: 'App password',
				secret: true,
				hint: 'vibes-stream: Account → App password. The server needs the OpenSubsonic API key extension.'
			}
		]
	},
	immich: {
		label: 'Photos (Immich)',
		description: 'Albums and photos of an Immich server, and a picture frame of pinned albums.',
		icon: 'image',
		fields: [
			{
				key: 'url',
				label: 'Server address',
				kind: 'url',
				placeholder: 'https://photos.example.com'
			},
			{
				key: 'apiKey',
				label: 'API key',
				secret: true,
				hint: 'Immich: Account settings → API keys → New API key. Tick only the permissions below.',
				permissions: [
					{ name: 'album.read', why: 'list albums, own and shared' },
					{ name: 'asset.read', why: 'photos of an album, smart search' },
					{ name: 'asset.view', why: 'thumbnails, photos and videos' }
				]
			}
		]
	},
	calendar: {
		label: 'Calendar',
		description: 'Upcoming events of ICS feeds and CalDAV calendars, as a month and an agenda.',
		icon: 'calendar',
		fields: [
			{
				key: 'url',
				label: 'Calendar addresses',
				placeholder: 'https://cloud.example.com/remote.php/dav',
				hint: 'An ICS link (webcal:// too, e.g. the secret address of a Google calendar), or a CalDAV address: a calendar, or the server to show all of the account’s calendars. Several, separated by spaces, are shown together.'
			},
			{
				key: 'user',
				label: 'User name',
				optional: true,
				hint: 'For CalDAV, or a feed behind a login.'
			},
			{
				key: 'password',
				label: 'Password',
				secret: true,
				optional: true,
				hint: 'Preferably an app password (Nextcloud, iCloud, Fastmail).'
			}
		]
	},
	weather: {
		label: 'Weather',
		description: 'Current weather and a 7-day forecast for any place in the world, by Open-Meteo.',
		icon: 'weather',
		fields: [
			{
				key: 'location',
				label: 'Place',
				placeholder: 'Berlin',
				hint: 'A city or town, with a country code if the name is ambiguous (Springfield, US), or coordinates (52.52, 13.40). Test the connection to see which place was found.'
			},
			{
				key: 'units',
				label: 'Units',
				options: [
					{ value: 'metric', label: 'Metric (°C, km/h, mm)' },
					{ value: 'imperial', label: 'Imperial (°F, mph, in)' }
				]
			}
		]
	}
} as const satisfies Record<string, IntegrationType>;

export type IntegrationProvider = keyof typeof INTEGRATIONS;

export const INTEGRATION_PROVIDERS = Object.keys(INTEGRATIONS) as [
	IntegrationProvider,
	...IntegrationProvider[]
];

export const integrationType = (provider: string): IntegrationType | undefined =>
	(INTEGRATIONS as Record<string, IntegrationType>)[provider];

/** What every tablet gets to know about an integration. */
export interface IntegrationInfo {
	id: string;
	provider: IntegrationProvider;
	name: string;
	icon: string;
}
