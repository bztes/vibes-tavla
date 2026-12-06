<!--
	Shows the reminders (VALARMs) of a calendar's events as toasts that stay until closed. Each tablet
	remembers which it showed, so a reload does not show them again.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { notifier } from '#lib/notifications.svelte.js';
	import { poll } from '../../poll.svelte';
	import type { ConnectionInfo } from '../../types';
	import { getCalendar } from '../calendar.remote';
	import { LATE_MS, dueAt, remindersOf, type DueReminder } from '../reminders';
	import { dayKey, relativeDay, spanLabel } from '../types';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** the server fetches at most every five minutes; this picks up what it got */
	const POLL_MS = 5 * 60_000;
	/** the longest a wake-up waits, so a changed or sleeping clock catches up */
	const MAX_WAKE_MS = 60_000;

	const query = $derived(getCalendar(connection.id));
	// polled while the screen is off too: a reminder turns it on
	poll(() => query, POLL_MS, { background: true });

	const reminders = $derived(remindersOf(query.current?.events ?? []));
	const notify = $derived(notifier(connection));
	const storageKey = $derived(`tavla:calendar-reminded:${connection.id}`);

	/** the reminders shown on this tablet, with their times */
	function readShown(): Record<string, number> {
		try {
			return (JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, number>) ?? {};
		} catch {
			return {};
		}
	}

	function writeShown(shown: Record<string, number>) {
		try {
			localStorage.setItem(storageKey, JSON.stringify(shown));
		} catch {
			// private mode: after a reload, a reminder can show again
		}
	}

	function show(r: DueReminder, now: number) {
		const e = r.event;
		const day = e.allDay ? e.start : dayKey(e.start);
		const when = `${relativeDay(day, dayKey(now))}, ${spanLabel(e, day)}`;
		notify.info(e.title, [when, e.location].filter(Boolean).join(' · '), {
			key: `reminder:${e.id}`,
			// stays until someone closes it
			duration: 0
		});
	}

	function check() {
		const now = Date.now();
		const { due, next } = dueAt(reminders, now);
		const shown = readShown();
		let changed = false;
		for (const [key, at] of Object.entries(shown))
			if (now - at >= LATE_MS) {
				delete shown[key];
				changed = true;
			}
		for (const r of due) {
			if (r.key in shown) continue;
			shown[r.key] = r.at;
			changed = true;
			show(r, now);
		}
		if (changed) writeShown(shown);
		return next;
	}

	$effect(() => {
		void reminders;
		let timer: ReturnType<typeof setTimeout>;
		const run = () => {
			clearTimeout(timer);
			// untracked: a toast changes the toasts, which must not run this again
			const next = untrack(check);
			if (next < Infinity)
				timer = setTimeout(run, Math.min(MAX_WAKE_MS, Math.max(0, next - Date.now())));
		};
		run();
		document.addEventListener('visibilitychange', run);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', run);
		};
	});
</script>
