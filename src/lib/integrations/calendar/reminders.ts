/** Which event reminders (VALARMs) are due, for the tablets to show. */
import { reminderTimes, type CalendarEvent } from './types';

/** a reminder missed by up to this long (the tablet was off) is still shown */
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

/** The reminders due at `now` (not too late), and when the next one is. */
export function dueAt(reminders: DueReminder[], now: number) {
	const due = reminders.filter((r) => r.at <= now && now - r.at < LATE_MS);
	const next = reminders.find((r) => r.at > now)?.at ?? Infinity;
	return { due, next };
}
