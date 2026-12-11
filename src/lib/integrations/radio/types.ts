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

export interface RadioConfig {
	/** ISO 3166-1 code of the country whose stations are "popular"; empty: the whole world */
	country: string;
}

/** What a radio connection shares between the tablets. */
export interface RadioState {
	favourites: Station[];
}

export const MAX_FAVOURITES = 60;

/** The stream and logo go through the dashboard: many stations send http only, the dashboard may run on https. */
export const streamUrl = (connection: string, station: string) =>
	`/media/${encodeURIComponent(connection)}/stream/${encodeURIComponent(station)}`;

export const logoUrl = (connection: string, station: Station) =>
	station.logo
		? `/media/${encodeURIComponent(connection)}/logo/${encodeURIComponent(station.id)}`
		: undefined;

/** "Germany · MP3 128 kbit/s"; the country's name in the tablet's language. */
export function describe(station: Station) {
	let country: string | undefined;
	try {
		country = station.country
			? new Intl.DisplayNames(undefined, { type: 'region' }).of(station.country)
			: undefined;
	} catch {
		country = station.country;
	}
	const quality = [station.codec, station.bitrate ? `${station.bitrate} kbit/s` : '']
		.filter(Boolean)
		.join(' ');
	return [country, quality].filter(Boolean).join(' · ');
}
