export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEMES: ThemeChoice[] = ['system', 'light', 'dark'];

/** Accent color schemes; the colors themselves live in `[data-scheme]` in routes/layout.css. */
export const SCHEMES = [
	{ id: 'amber', label: 'Amber' },
	{ id: 'rose', label: 'Rose' },
	{ id: 'pink', label: 'Pink' },
	{ id: 'fuchsia', label: 'Fuchsia' },
	{ id: 'violet', label: 'Violet' },
	{ id: 'blue', label: 'Blue' },
	{ id: 'sky', label: 'Sky' },
	{ id: 'teal', label: 'Teal' },
	{ id: 'green', label: 'Green' },
	{ id: 'lime', label: 'Lime' },
	{ id: 'gold', label: 'Gold' },
	{ id: 'slate', label: 'Slate' }
] as const;

export type SchemeId = (typeof SCHEMES)[number]['id'];

export const SCHEME_IDS = SCHEMES.map<SchemeId>((s) => s.id);

/** "Never", "30 s", "2 min", "1 h": labels for the idle timers. */
export const afterLabel = (s: number) =>
	s === 0 ? 'Never' : s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`;

/** How long settings stay unlocked after the last action. */
export const UNLOCK_MINUTES = 15;

/** Choices for showing the ambient screen when nobody touches the tablet, in seconds. */
export const AMBIENT_AFTER = [0, 30, 60, 120, 300, 600] as const;

export type AmbientAfter = (typeof AMBIENT_AFTER)[number];

/** Choices for turning the screen off when nobody touches the tablet, in seconds. */
export const SCREEN_OFF_AFTER = [0, 300, 600, 1800, 3600, 21600] as const;

export type ScreenOffAfter = (typeof SCREEN_OFF_AFTER)[number];

/** Choices for going back to the home screen when nobody touches the tablet: the same as above. */
export const HOME_AFTER = SCREEN_OFF_AFTER;

export type HomeAfter = (typeof HOME_AFTER)[number];

/** What each user sets for themselves on each device. */
export interface DeviceSettings {
	theme: ThemeChoice;
	/** accent color scheme */
	scheme: SchemeId;
	/** seconds without a touch before the ambient screen shows; 0 = never */
	ambientAfter: AmbientAfter;
	/** seconds without a touch before the home screen replaces the open app; 0 = never */
	homeAfter: HomeAfter;
	/** seconds without a touch before the screen turns off; 0 = never */
	screenOffAfter: ScreenOffAfter;
}

/** Until a user changes them on a device, and on the login pages. */
export const DEVICE_DEFAULTS: DeviceSettings = {
	theme: 'system',
	scheme: 'amber',
	ambientAfter: 120,
	homeAfter: 3600,
	screenOffAfter: 600
};
