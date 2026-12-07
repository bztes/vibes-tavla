/** Which event reminders (VALARMs) are due; the server opens a notification for each. */
import { reminderTimes, type CalendarEvent } from './types';

/** a reminder missed by up to this long (the server was down) is still shown */
export const LATE_MS = 15 * 60_000;

export interface DueReminder {
	/** the event occurrence and the time: the same on every fetch */
	key: string;
	at: number;
	event: CalendarEvent;
}

/** The reminders of the events, by time. */
export function remindersOf(events: CalendarEvent[]): DueReminder[] {
	return events
		.flatMap((event) =>
			[...new Set(reminderTimes(event))].map((at) => ({ key: `${event.id}|${at}`, at, event }))
		)
		.sort((a, b) => a.at - b.at);
}

/**
 * The reminders that came due after `since` and by `now`, those missed by up to `LATE_MS`
 * included: what the server has to notify of when it last looked at `since`.
 */
export function dueBetween(reminders: DueReminder[], since: number, now: number) {
	const from = Math.max(since, now - LATE_MS);
	return reminders.filter((r) => r.at > from && r.at <= now);
}
