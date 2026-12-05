import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { integration } from '#lib/server/db/schema.js';
import type { IntegrationProvider } from '#lib/integrations/types.js';
import { Hub, hubServer, type HubConfig } from './vibes-materia';
import { Subsonic, subsonicServer, type SubsonicConfig } from './subsonic';
import { Immich, immichServer, type ImmichConfig } from './immich';
import { calendarFor, calendarServer, type CalendarConfig } from './calendar';
import { weatherFor, weatherServer, type WeatherConfig } from './weather';
import type { ServerIntegration } from './types';

/** The server side of every provider; a missing one does not compile. */
const SERVERS = {
	'vibes-materia': hubServer,
	subsonic: subsonicServer,
	immich: immichServer,
	calendar: calendarServer,
	weather: weatherServer
} satisfies Record<IntegrationProvider, ServerIntegration>;

/** The server side of a provider as stored (a row can hold one this version does not know). */
export const serverOf = (provider: string): ServerIntegration | undefined =>
	(SERVERS as Record<string, ServerIntegration>)[provider];

/** An integration without its `state` (which can be large; read it through state.ts). */
export async function loadIntegration(id: string, provider?: IntegrationProvider) {
	const [row] = await db
		.select({ id: integration.id, provider: integration.provider, config: integration.config })
		.from(integration)
		.where(eq(integration.id, id));
	if (!row || (provider && row.provider !== provider))
		error(404, 'This integration no longer exists');
	return row;
}

/** The configuration of an integration of one provider. */
const configOf = async <C>(id: string, provider: IntegrationProvider) =>
	(await loadIntegration(id, provider)).config as unknown as C;

export const hubOf = async (id: string) => new Hub(await configOf<HubConfig>(id, 'vibes-materia'));
export const subsonicOf = async (id: string) =>
	new Subsonic(await configOf<SubsonicConfig>(id, 'subsonic'));
export const immichOf = async (id: string) =>
	new Immich(await configOf<ImmichConfig>(id, 'immich'));
export const calendarOf = async (id: string) =>
	calendarFor(id, await configOf<CalendarConfig>(id, 'calendar'));
export const weatherOf = async (id: string) =>
	weatherFor(id, await configOf<WeatherConfig>(id, 'weather'));

/** Checks a configuration before it is saved; throws a ServiceError with what is wrong. */
export const testConnection = (provider: IntegrationProvider, config: Record<string, string>) =>
	SERVERS[provider].test(config);
