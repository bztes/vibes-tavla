/**
 * What is shown where, as `getVisibility` sends it: place (a user on a device, see `placeOf`) →
 * ids of the connections shown there. The grid changes it right away, before the server answers.
 */
export type Choices = Record<string, string[]>;

/** The key of a user on a device in `Choices`. */
export const placeOf = (userId: string, deviceId: string) => `${userId}/${deviceId}`;

export const shownIn = (c: Choices, place: string, connectionId: string) =>
	c[place]?.includes(connectionId) ?? false;

/** `choices` after showing or hiding connections in places. */
export function withShown(
	choices: Choices,
	connectionIds: string[],
	places: string[],
	shown: boolean
): Choices {
	const next = { ...choices };
	for (const d of places) {
		const rest = (next[d] ?? []).filter((id) => !connectionIds.includes(id));
		next[d] = shown ? [...rest, ...connectionIds] : rest;
	}
	return next;
}
