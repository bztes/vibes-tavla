<!--
	Ambient screen: the timers counting down, white on the photo, and an alarm due within the
	next hours. Nothing when there is neither.
-->
<script lang="ts">
	import { AlarmClock, Timer } from '@lucide/svelte';
	import AmbientTap from '#lib/components/dash/AmbientTap.svelte';
	import type { ConnectionInfo } from '../types';
	import { liveTimers } from './live.svelte';
	import { clockLabel, timerCaption, timerLeft } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** timers the glance shows at most */
	const MAX = 3;
	/** an alarm is shown this long before it rings */
	const ALARM_AHEAD_MS = 12 * 3_600_000;

	const live = liveTimers(() => connection.id);
	const timers = $derived(live.timers.filter((t) => timerLeft(t, live.now) > 0).slice(0, MAX));
	const alarm = $derived(
		live.nextAlarm && live.nextAlarm.next! - live.now < ALARM_AHEAD_MS ? live.nextAlarm : undefined
	);
</script>

{#if timers.length || alarm}
	<AmbientTap {connection} class="grid gap-2">
		{#each timers as t (t.id)}
			<div class="flex items-center justify-end gap-3">
				<div class="grid leading-tight">
					<span class="text-3xl font-semibold tabular-nums md:text-4xl">
						{clockLabel(timerLeft(t, live.now))}
					</span>
					<span class="text-sm text-white/80">
						{timerCaption(t)}
					</span>
				</div>
				<Timer class="size-7 shrink-0 text-white/80" />
			</div>
		{/each}
		{#if alarm}
			<div class="flex items-center justify-end gap-3">
				<div class="grid leading-tight">
					<span class="text-xl font-semibold tabular-nums md:text-2xl">{alarm.alarm.time}</span>
					<span class="text-sm text-white/80">{alarm.alarm.label || 'Alarm'}</span>
				</div>
				<AlarmClock class="size-6 shrink-0 text-white/80" />
			</div>
		{/if}
	</AmbientTap>
{/if}
