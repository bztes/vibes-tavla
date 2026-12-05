<!--
	The calendars of an integration: a month to page through and tap a day in, and the agenda
	from that day on.
-->
<script lang="ts">
	import { ChevronLeft, ChevronRight, CloudOff, MapPin, RotateCw } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { timeLabel } from '#lib/clock.svelte.js';
	import { errorMessage } from '#lib/notifications.svelte.js';
	import type { IntegrationInfo } from '../types';
	import { liveCalendar } from './live.svelte';
	import {
		addDays,
		addMonths,
		dayKey,
		dayStart,
		isNow,
		monthStart,
		relativeDay,
		spanLabel,
		type CalendarEvent
	} from './types';

	let { integration }: { integration: IntegrationInfo } = $props();

	const live = liveCalendar(() => integration.id);
	const query = $derived(live.query);
	const data = $derived(live.data);

	/** days the agenda shows from the picked one on */
	const AGENDA_DAYS = 30;
	/** events a day of the month shows before "+n" */
	const PER_DAY = 3;

	/** the first day of the week in the tablet's locale: 1 Monday … 7 Sunday */
	const firstWeekday = (() => {
		try {
			const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
				getWeekInfo?: () => { firstDay: number };
				weekInfo?: { firstDay: number };
			};
			return (locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1;
		} catch {
			return 1;
		}
	})();

	/** the picked day; today until one is tapped */
	let picked = $state<string>();
	const selected = $derived(picked ?? live.today);
	/** the month shown, as its first day; follows the picked day */
	let month = $state<string>();
	const shownMonth = $derived(month ?? monthStart(selected));

	const fullDate = new Intl.DateTimeFormat([], { dateStyle: 'full' });
	const weekdayFormat = new Intl.DateTimeFormat([], { weekday: 'short' });
	/** a month can be shown when the events cover all of it */
	const covered = (first: string) =>
		!!data && dayStart(first) >= data.from && dayStart(addMonths(first, 1)) <= data.to;

	/** the weeks of the month shown, each seven YYYY-MM-DD */
	const weeks = $derived.by(() => {
		const start = new Date(dayStart(shownMonth));
		const lead = (start.getDay() - (firstWeekday % 7) + 7) % 7;
		let d = addDays(shownMonth, -lead);
		const next = addMonths(shownMonth, 1);
		const rows: string[][] = [];
		while (rows.length < 6 && (rows.length === 0 || d < next)) {
			const row: string[] = [];
			for (let i = 0; i < 7; i++, d = addDays(d, 1)) row.push(d);
			rows.push(row);
		}
		return rows;
	});
	const weekdays = $derived(weeks[0].map((d) => weekdayFormat.format(dayStart(d))));
	const monthTitle = $derived(
		new Date(dayStart(shownMonth)).toLocaleDateString([], { month: 'long', year: 'numeric' })
	);

	/** the days with events from the picked one on */
	const agenda = $derived.by(() => {
		const out: { day: string; events: CalendarEvent[] }[] = [];
		for (let i = 0, d = selected; i < AGENDA_DAYS; i++, d = addDays(d, 1)) {
			let events = live.days.get(d) ?? [];
			// of today, what is over is not on the agenda any more
			if (d === live.today) events = live.rest;
			if (events.length || d === selected) out.push({ day: d, events });
		}
		return out;
	});

	const color = live.color;
	const pick = (day: string) => {
		picked = day === live.today ? undefined : day;
		if (monthStart(day) !== shownMonth) month = monthStart(day);
	};
	const page = (n: number) => (month = addMonths(shownMonth, n));
</script>

{#if query.error && !data}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={CloudOff}
			title="Could not load the calendar"
			description={errorMessage(query.error)}
		>
			<Button onclick={() => query.refresh()}><RotateCw />Try again</Button>
		</EmptyState>
	</div>
{:else if !data}
	<div class="grid size-full place-items-center text-sm text-muted">Loading the calendar…</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div
			class="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-10 md:px-10 md:pt-10 lg:grid-cols-[1fr_22rem] lg:items-start"
		>
			<section class="grid gap-3">
				<header class="flex items-center gap-2">
					<h1 class="mr-auto text-3xl font-bold tracking-tight first-letter:uppercase">
						{monthTitle}
					</h1>
					{#if shownMonth !== monthStart(live.today) || picked}
						<Button
							variant="surface"
							size="sm"
							onclick={() => {
								picked = undefined;
								month = undefined;
							}}
						>
							Today
						</Button>
					{/if}
					<Button
						variant="surface"
						size="icon"
						aria-label="Previous month"
						disabled={!covered(addMonths(shownMonth, -1))}
						onclick={() => page(-1)}
					>
						<ChevronLeft />
					</Button>
					<Button
						variant="surface"
						size="icon"
						aria-label="Next month"
						disabled={!covered(addMonths(shownMonth, 1))}
						onclick={() => page(1)}
					>
						<ChevronRight />
					</Button>
				</header>

				<div class="overflow-hidden rounded-3xl bg-surface">
					<div class="grid grid-cols-7 border-b border-line text-center text-xs text-muted">
						{#each weekdays as w, i (i)}
							<span class="py-2 font-medium">{w}</span>
						{/each}
					</div>
					<div class="grid grid-cols-7">
						{#each weeks.flat() as d (d)}
							{@const events = live.days.get(d) ?? []}
							{@const inMonth = monthStart(d) === shownMonth}
							<button
								class={[
									'grid min-h-14 content-start gap-1 border-line p-1 text-left transition-colors not-nth-[7n]:border-r not-nth-last-[-n+7]:border-b hover:bg-raised sm:min-h-24 sm:p-1.5',
									d === selected && 'bg-raised',
									!inMonth && 'text-muted/60'
								]}
								aria-label={fullDate.format(dayStart(d))}
								aria-pressed={d === selected}
								onclick={() => pick(d)}
							>
								<span
									class={[
										'grid size-7 place-items-center rounded-full text-sm tabular-nums',
										d === live.today && 'bg-primary font-semibold text-primary-foreground'
									]}
								>
									{Number(d.slice(8))}
								</span>
								<!-- narrow: a dot per calendar with events; wide: the first few events -->
								<span class="flex flex-wrap gap-0.5 px-1 sm:hidden">
									{#each [...new Set(events.map((e) => e.calendar))] as c (c)}
										<span class="size-1.5 rounded-full" style:background-color={color(c)}></span>
									{/each}
								</span>
								<span class="grid min-w-0 gap-0.5 max-sm:hidden">
									{#each events.slice(0, PER_DAY) as e (e.id)}
										{@render chip(e, d, inMonth)}
									{/each}
									{#if events.length > PER_DAY}
										<span class="px-1 text-xs text-muted">+{events.length - PER_DAY}</span>
									{/if}
								</span>
							</button>
						{/each}
					</div>
				</div>

				{#if data.calendars.length > 1}
					<ul class="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
						{#each data.calendars as c, i (i)}
							<li class="flex items-center gap-1.5">
								<span class="size-2.5 rounded-full" style:background-color={c.color}></span>
								{c.name}
							</li>
						{/each}
					</ul>
				{/if}
			</section>

			<section class="grid gap-4 lg:pt-1">
				{#each agenda as { day, events } (day)}
					<div class="grid gap-2">
						<h2 class="text-lg font-semibold first-letter:uppercase">
							{relativeDay(day, live.today, { weekday: 'long', day: 'numeric', month: 'long' })}
						</h2>
						{#if events.length}
							<ol class="grid gap-2">
								{#each events as e (e.id)}
									<li class="flex gap-3 rounded-2xl bg-surface p-3">
										<span
											class="w-1 shrink-0 rounded-full"
											style:background-color={color(e.calendar)}
										></span>
										<div class="grid min-w-0 gap-0.5">
											<span class="text-sm text-muted tabular-nums">
												{isNow(e, live.now) ? 'Now · ' : ''}{spanLabel(e, day)}
											</span>
											<span class="font-semibold break-words">{e.title}</span>
											{#if e.location}
												<span class="flex items-center gap-1 text-sm text-muted">
													<MapPin class="size-3.5 shrink-0" /><span class="truncate">
														{e.location}
													</span>
												</span>
											{/if}
											{#if e.description}
												<p class="line-clamp-2 text-sm whitespace-pre-line text-muted">
													{e.description}
												</p>
											{/if}
										</div>
									</li>
								{/each}
							</ol>
						{:else}
							<p class="text-sm text-muted">
								{day === live.today && live.todays.length
									? 'Nothing more today'
									: agenda.length === 1
										? `Nothing planned in the next ${AGENDA_DAYS} days`
										: 'Nothing planned'}
							</p>
						{/if}
					</div>
				{/each}
				<p class="text-xs text-muted">Updated {timeLabel(data.fetchedAt)}</p>
			</section>
		</div>
	</div>
{/if}

{#snippet chip(e: CalendarEvent, day: string, inMonth: boolean)}
	{#if e.allDay}
		<span
			class={[
				'truncate rounded px-1 text-xs leading-5 font-medium text-white',
				!inMonth && 'opacity-60'
			]}
			style:background-color={color(e.calendar)}
		>
			{e.title}
		</span>
	{:else}
		<span class="flex min-w-0 items-center gap-1 px-1 text-xs leading-5">
			<span class="size-1.5 shrink-0 rounded-full" style:background-color={color(e.calendar)}
			></span>
			<span class="truncate">
				<!-- the time only where there is room for the title next to it -->
				{#if dayKey(e.start) === day}<span class="text-muted tabular-nums max-xl:hidden">
						{timeLabel(e.start)}
					</span>{/if}
				{e.title}
			</span>
		</span>
	{/if}
{/snippet}
