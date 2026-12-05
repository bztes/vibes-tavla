import * as v from 'valibot';
import { query } from '$app/server';
import { calendarOf } from '#lib/server/integrations/index.js';
import { service } from '#lib/server/integrations/http.js';

/** The events of the months around now; the server fetches them at most every five minutes. */
export const getCalendar = query(v.string(), async (integration) =>
	service(() => calendarOf(integration))
);
