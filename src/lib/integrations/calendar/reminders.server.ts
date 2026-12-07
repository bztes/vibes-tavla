/**
 * Event reminders (VALARMs) as notifications: the server looks every minute which came due since
 * it last looked, and opens a notification for each. The tablets show them until someone closes
 * one, which closes it on all.
 */
import { calendarOf } from './index.server';
import { dueBetween, remindersOf } from './reminders';
import { dayKey, relativeDay, spanLabel, type CalendarEvent } from './types';
import { readState, updateState } from '#lib/server/integrations/state.js';
import { openNotification } from '#lib/server/notifications.js';

interface ReminderState {
	/** epoch ms; the reminders due until then have been notified */
	remindedUntil: number;
}

/** When the event is, as of now, and where: "Today, 14:00 – 15:00 · Office". In the server's zone. */
function reminderText(e: CalendarEvent) {
	const day = e.allDay ? e.start : dayKey(e.start);
	const when = `${relativeDay(day, dayKey(Date.now()))}, ${spanLabel(e, day)}`;
	return [when, e.location].filter(Boolean).join(' · ');
}

/**
 * Until when the reminders were notified, by connection. Saved in the state only when one was:
 * the state holds the cached calendar too, not to be written every minute.
 */
const remindedUntil = new Map<string, number>();

export async function watchReminders(id: string) {
	const data = await calendarOf(id);
	const reminders = remindersOf(data.events);
	const now = Date.now();
	const since = remindedUntil.get(id) ?? (await readState<ReminderState>(id)).remindedUntil;
	remindedUntil.set(id, now);
	// a new calendar starts now: what was due before it was added is not announced
	const due = since === undefined ? [] : dueBetween(reminders, since, now);
	if (since !== undefined && !due.length) return;
	await updateState<ReminderState>(id, (s) => {
		s.remindedUntil = now;
	});
	for (const r of due)
		await openNotification(id, `reminder:${r.key}`, {
			title: r.event.title,
			description: reminderText(r.event),
			action: { label: 'Open', href: `/app/${id}` }
		});
}
