<!-- Home screen: what is left of today, or the next day with events. -->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/services/tile/HomeTile.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import { liveCalendar } from './live.svelte';
	import { relativeDay, spanLabel } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const live = liveCalendar(() => connection.id);
	const shown = $derived(live.rest.slice(0, 3));
	const color = live.color;
</script>

<HomeTile {connection}>
	{#snippet badge()}
		{#if live.todays.length}
			<Badge tone="primary">{live.todays.length} today</Badge>
		{/if}
	{/snippet}
	{#if live.data}
		{#if shown.length}
			<ul class="grid gap-1.5">
				{#each shown as e (e.id)}
					<li class="flex min-w-0 items-stretch gap-2">
						<span class="w-1 shrink-0 rounded-full" style:background-color={color(e.calendar)}
						></span>
						<span class="grid min-w-0 leading-tight">
							<span class="truncate text-sm font-semibold">{e.title}</span>
							<span class="truncate text-xs text-muted tabular-nums">
								{spanLabel(e, live.today)}
							</span>
						</span>
					</li>
				{/each}
			</ul>
			{#if live.rest.length > shown.length}
				<span class="text-xs text-muted">and {live.rest.length - shown.length} more</span>
			{/if}
		{:else}
			<span class="text-sm text-muted">Nothing more today</span>
			{#if live.later}
				{const e = $derived(live.later.event)}
				<span class="flex min-w-0 items-stretch gap-2">
					<span class="w-1 shrink-0 rounded-full" style:background-color={color(e.calendar)}></span>
					<span class="grid min-w-0 leading-tight">
						<span class="truncate text-sm font-semibold">{e.title}</span>
						<span class="truncate text-xs text-muted tabular-nums">
							{relativeDay(live.later.day, live.today)}{e.allDay
								? ''
								: ` · ${spanLabel(e, live.later.day)}`}
						</span>
					</span>
				</span>
			{/if}
		{/if}
	{/if}
</HomeTile>
