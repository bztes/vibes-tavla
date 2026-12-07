/**
 * Weather from Open-Meteo (open-meteo.com): worldwide, free for non-commercial use, no key.
 * Its data is CC BY 4.0, so the views credit it. Forecasts are cached in the connection's
 * state, so all tablets together cause one request per FRESH_MS.
 */
import type { Units, Weather } from './types';
import { ServiceError, fetchService } from '#lib/server/integrations/http.js';
import { cachedState, type Cached } from '#lib/server/integrations/state.js';
import { getSettings } from '#lib/services/settings/settings.server.js';

export interface WeatherConfig {
	location: string;
	units: string;
}

interface Place {
	/** the location as entered, to notice when it changes */
	query: string;
	name: string;
	lat: number;
	lon: number;
}

interface WeatherState {
	place: Place;
	cache: Cached<Weather>;
}

/** A forecast is fetched again after this long (the models update hourly). */
const FRESH_MS = 60 * 60_000;
/** While Open-Meteo is unreachable, a cached forecast is shown for this long. */
const STALE_MS = 12 * 60 * 60_000;

type Raw = Record<string, unknown>;

const unitsOf = (config: WeatherConfig): Units =>
	config.units === 'imperial' ? 'imperial' : 'metric';

async function getJson(url: URL): Promise<Raw> {
	const res = await fetchService(url.href, { headers: { accept: 'application/json' } });
	const body = (await res.json().catch(() => null)) as Raw | null;
	if (!body) throw new ServiceError(`The weather service answered ${res.status}`);
	if (!res.ok || body.error) {
		const reason = typeof body.reason === 'string' ? body.reason : `error ${res.status}`;
		throw new ServiceError(`Open-Meteo: ${reason}`, res.status === 400 ? 400 : 502);
	}
	return body;
}

const COORDS = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/;
/** "Springfield, US": a trailing two-letter country code narrows the search */
const WITH_COUNTRY = /^(.+?)\s*,\s*([A-Za-z]{2})$/;

/** Coordinates as given, or the best match of a place name. */
async function findPlace(location: string): Promise<Place> {
	const query = location.trim();
	const coords = COORDS.exec(query);
	if (coords) {
		const [lat, lon] = [Number(coords[1]), Number(coords[2])];
		if (Math.abs(lat) > 90 || Math.abs(lon) > 180)
			throw new ServiceError('Those coordinates are out of range', 400);
		return { query, name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon };
	}
	const m = WITH_COUNTRY.exec(query);
	const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
	url.searchParams.set('name', m ? m[1] : query);
	url.searchParams.set('count', '1');
	url.searchParams.set('language', 'en');
	if (m) url.searchParams.set('countryCode', m[2].toUpperCase());
	const hit = ((await getJson(url)).results as Raw[] | undefined)?.[0];
	if (!hit || typeof hit.latitude !== 'number' || typeof hit.longitude !== 'number')
		throw new ServiceError(`No place called “${query}” found`, 404);
	const name = typeof hit.name === 'string' ? hit.name : query;
	// the region tells places of the same name apart, unless it only repeats the name
	const region = typeof hit.admin1 === 'string' && !hit.admin1.includes(name) ? hit.admin1 : '';
	return {
		query,
		name: [name, region, hit.country].filter(Boolean).join(', '),
		lat: hit.latitude,
		lon: hit.longitude
	};
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const numOrNull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const arr = (o: Raw, key: string) => (Array.isArray(o[key]) ? (o[key] as unknown[]) : []);

async function fetchWeather(place: Place, units: Units): Promise<Weather> {
	const url = new URL('https://api.open-meteo.com/v1/forecast');
	const params: Record<string, string> = {
		latitude: String(place.lat),
		longitude: String(place.lon),
		current:
			'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,precipitation',
		hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
		daily:
			'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max',
		timezone: 'auto',
		timeformat: 'unixtime',
		forecast_days: '7'
	};
	if (units === 'imperial')
		Object.assign(params, {
			temperature_unit: 'fahrenheit',
			wind_speed_unit: 'mph',
			precipitation_unit: 'inch'
		});
	for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

	const body = await getJson(url);
	const cur = (body.current ?? {}) as Raw;
	const h = (body.hourly ?? {}) as Raw;
	const d = (body.daily ?? {}) as Raw;
	const now = num(cur.time);

	const [temps, rains, codes, isDay] = [
		'temperature_2m',
		'precipitation_probability',
		'weather_code',
		'is_day'
	].map((key) => arr(h, key));
	const allHours = arr(h, 'time').map((t, j) => ({
		time: num(t) * 1000,
		temp: num(temps[j]),
		rain: numOrNull(rains[j]),
		code: num(codes[j]),
		day: isDay[j] !== 0
	}));
	// the hour the current conditions fall in, then the next 23
	const first = Math.max(
		0,
		allHours.findLastIndex((x) => x.time <= now * 1000)
	);
	const hours = allHours.slice(first, first + 24);

	const dayTimes = arr(d, 'time').map((t) => num(t) * 1000);
	/** the index of the first hour at or after a time */
	const hourAt = (t: number) => {
		const j = allHours.findIndex((x) => x.time >= t);
		return j < 0 ? allHours.length : j;
	};
	const days = dayTimes.map((t, i) => ({
		date: t,
		// from the day's midnight to the next (23 or 25 hours on a clock change)
		hours: allHours.slice(hourAt(t), hourAt(dayTimes[i + 1] ?? t + 86_400_000)),
		code: num(arr(d, 'weather_code')[i]),
		min: num(arr(d, 'temperature_2m_min')[i]),
		max: num(arr(d, 'temperature_2m_max')[i]),
		rain: numOrNull(arr(d, 'precipitation_probability_max')[i]),
		sunrise: num(arr(d, 'sunrise')[i]) * 1000,
		sunset: num(arr(d, 'sunset')[i]) * 1000,
		uv: numOrNull(arr(d, 'uv_index_max')[i])
	}));

	return {
		place: place.name,
		timezone: typeof body.timezone === 'string' ? body.timezone : 'UTC',
		units,
		fetchedAt: Date.now(),
		current: {
			time: now * 1000,
			temp: num(cur.temperature_2m),
			feels: num(cur.apparent_temperature),
			humidity: num(cur.relative_humidity_2m),
			wind: num(cur.wind_speed_10m),
			precipitation: num(cur.precipitation),
			code: num(cur.weather_code),
			day: cur.is_day !== 0
		},
		hours,
		days
	};
}

/** The forecast of a connection, from the cache while it is fresh. */
function weatherFor(id: string, config: WeatherConfig): Promise<Weather> {
	const units = unitsOf(config);
	const query = config.location.trim();
	// the version changes with the forecast's shape, so older cached ones are fetched again
	const key = `v3|${query}|${units}`;
	return cachedState<Weather, WeatherState>(
		id,
		key,
		{ fresh: FRESH_MS, stale: STALE_MS },
		async (state) => {
			const place = state.place?.query === query ? state.place : await findPlace(query);
			return { data: await fetchWeather(place, units), patch: { place } };
		}
	);
}

/** The settings' "Check connection" button: finds the place and gets its weather, without caching. */
export async function checkWeatherConnection(config: WeatherConfig) {
	const place = await findPlace(config.location);
	const w = await fetchWeather(place, unitsOf(config));
	return `Found ${w.place}: ${Math.round(w.current.temp)}° now`;
}

export const weatherOf = async (id: string) =>
	weatherFor(id, (await getSettings<WeatherConfig>(id, 'weather')).config);
