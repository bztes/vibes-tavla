<!--
	Ambient screen: what is coming up today and tomorrow, white on the photo. Nothing when both
	are empty.
-->
<script lang="ts">
	import AmbientTap from '#lib/components/dash/AmbientTap.svelte';
	import type { IntegrationInfo } from '../types';
	import { liveCalendar } from './live.svelte';
	import { addDays, isNow, spanLabel, type CalendarEvent } from './types';

	let { integration }: { integration: IntegrationInfo } = $props();

	/** entries the glance shows at most */
	const MAX = 3;

	const live = liveCalendar(() => integration.id);
	const tomorrow = $derived(addDays(live.today, 1));
	const next = $derived(
		[
			// today's all-day events are there all day; of today, only what is coming up
			...live.rest.filter((e) => !e.allDay).map((e) => ({ e, day: live.today })),
			// tomorrow's all-day events are worth knowing the day before
			...(live.days.get(tomorrow) ?? []).map((e) => ({ e, day: tomorrow }))
		]
			// an event running into tomorrow is already there as one of today's
			.filter(({ e }, i, all) => all.findIndex((x) => x.e === e) === i)
			.slice(0, MAX)
	);

	function label(e: CalendarEvent, day: string) {
		const span = spanLabel(e, day);
		if (day !== live.today) return `Tomorrow · ${span}`;
		return isNow(e, live.now) ? `Now · ${span}` : span;
	}
</script>

{#if next.length}
	<AmbientTap {integration} class="grid max-w-[22rem] gap-2">
		{#each next as { e, day } (e.id)}
			<div class="flex min-w-0 items-center justify-end gap-3">
				<div class="grid min-w-0 leading-tight">
					<span class="truncate text-xl font-semibold md:text-2xl">{e.title}</span>
					<span class="text-sm text-white/80 tabular-nums">{label(e, day)}</span>
				</div>
				<span
					class="h-10 w-1.5 shrink-0 rounded-full"
					style:background-color={live.color(e.calendar)}
				></span>
			</div>
		{/each}
	</AmbientTap>
{/if}
