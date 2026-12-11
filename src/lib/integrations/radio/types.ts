/** A station of the radio-browser.info directory. */
export interface Station {
	/** radio-browser's station uuid */
	id: string;
	name: string;
	/** ISO 3166-1 code, e.g. `DE` */
	country?: string;
	/** genres and the like, as the directory has them */
	tags: string[];
	codec?: string;
	/** kbit/s */
	bitrate?: number;
	/** whether the directory knows a logo */
	logo: boolean;
}

/** What a radio connection shares between the tablets. */
export interface RadioState {
	favourites: Station[];
	/** the countries pinned for the popular stations, ISO 3166-1 codes */
	regions: string[];
}

export const MAX_FAVOURITES = 60;
export const MAX_REGIONS = 30;

/** The stream and logo go through the dashboard: many stations send http only, the dashboard may run on https. */
export const streamUrl = (connection: string, station: string) =>
	`/media/${encodeURIComponent(connection)}/stream/${encodeURIComponent(station)}`;

export const logoUrl = (connection: string, station: Station) =>
	station.logo
		? `/media/${encodeURIComponent(connection)}/logo/${encodeURIComponent(station.id)}`
		: undefined;

/** An ISO 3166-1 country code, e.g. `DE`. */
export const COUNTRY = /^[A-Z]{2}$/;

let regionNames: Intl.DisplayNames | undefined;

/** A country's name in the tablet's language, e.g. "Germany" for `DE`. */
export function countryName(code: string) {
	try {
		regionNames ??= new Intl.DisplayNames(undefined, { type: 'region' });
		return regionNames.of(code) ?? code;
	} catch {
		return code;
	}
}

/** The topic on which a radio connection tells of its pinned regions. */
export const regionsTopic = (connection: string) => `radio:regions:${connection}`;

/** "Germany · MP3 128 kbit/s"; the country's name in the tablet's language. */
export function describe(station: Station) {
	const country = station.country ? countryName(station.country) : undefined;
	const quality = [station.codec, station.bitrate ? `${station.bitrate} kbit/s` : '']
		.filter(Boolean)
		.join(' ');
	return [country, quality].filter(Boolean).join(' · ');
}
