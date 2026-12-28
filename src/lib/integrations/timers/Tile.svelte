<!-- Home screen: the timers counting down, or the next alarm. -->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/services/tile/HomeTile.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import { liveTimers } from './live.svelte';
	import { clockLabel, timerCaption, timerLeft, untilLabel } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** timers the tile shows at most */
	const MAX = 2;

	const live = liveTimers(() => connection.id);
	const shown = $derived(live.timers.slice(0, MAX));
</script>

<HomeTile {connection}>
	{#snippet badge()}
		{#if live.ringing.length}
			<Badge tone="danger">Ringing</Badge>
		{:else if live.timers.length > MAX}
			<Badge tone="primary">{live.timers.length} timers</Badge>
		{/if}
	{/snippet}
	{#if live.data}
		{#if shown.length}
			<ul class="grid gap-1.5">
				{#each shown as t (t.id)}
					{const left = $derived(timerLeft(t, live.now))}
					<li class="grid min-w-0 leading-tight">
						<span
							class={[
								'text-2xl font-semibold tracking-tight tabular-nums',
								t.endsAt === null && 'text-muted',
								left <= 0 && 'text-danger'
							]}
						>
							{left <= 0 ? 'Done' : clockLabel(left)}
						</span>
						<span class="truncate text-xs text-muted">
							{timerCaption(t)}
						</span>
					</li>
				{/each}
			</ul>
		{:else if live.nextAlarm}
			{const { alarm, next } = $derived(live.nextAlarm)}
			<span class="text-3xl font-semibold tracking-tight tabular-nums">
				{next === alarm.snoozeUntil ? clockLabel(next! - live.now) : alarm.time}
			</span>
			<span class="truncate text-xs text-muted">
				{next === alarm.snoozeUntil ? 'Snoozed' : alarm.label || 'Alarm'} · {untilLabel(
					next! - live.now
				)}
			</span>
		{:else}
			<span class="text-sm text-muted">No timers or alarms</span>
		{/if}
	{/if}
</HomeTile>
