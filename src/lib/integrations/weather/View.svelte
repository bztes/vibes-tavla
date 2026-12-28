<!-- The weather of one place: now, the next 24 hours and 7 days. -->
<script lang="ts">
	import {
		CloudOff,
		Droplet,
		Droplets,
		RotateCw,
		Sun,
		Sunrise,
		Sunset,
		Thermometer,
		Wind
	} from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { SKY, condition, type SkyKind } from './codes';
	import { liveWeather } from './live.svelte';
	import { degrees, hourLabel, placeTime, unitLabels } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const live = liveWeather(() => connection.id);
	const weather = $derived(live.query);
	const w = $derived(live.w);
	const now = $derived(live.now);
	const today = $derived(live.today);
	const units = $derived(w && unitLabels(w.units));

	/** the kinds of weather the week has, for the legend */
	const kinds = $derived.by(() => {
		const seen = new Set(w?.days.flatMap((d) => d.hours.map((h) => condition(h.code, h.day).kind)));
		return (Object.keys(SKY) as SkyKind[]).filter((k) => seen.has(k));
	});
	/** the hours whose temperatures are written on a day's strip, each where its hour begins;
	 * narrow screens only have room for those at 6, 12 and 18 o'clock */
	const LABELLED = [3, 6, 9, 12, 15, 18, 21];

	/** where now is on today's strip, in %, if it is on it */
	const nowAt = $derived.by(() => {
		if (!w || !today?.hours.length) return null;
		const at = ((w.current.time - today.date) / (today.hours.length * 3_600_000)) * 100;
		return at >= 0 && at <= 100 ? at : null;
	});

	const dayLabel = (date: number, i: number) =>
		i === 0 ? 'Today' : placeTime(w!, date, { weekday: 'short' });
</script>

{#if weather.error && !w}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={CloudOff}
			title="Could not load the weather"
			description={errorMessage(weather.error)}
		>
			<Button onclick={() => weather.refresh()}><RotateCw />Try again</Button>
		</EmptyState>
	</div>
{:else if !w || !now || !units}
	<div class="grid size-full place-items-center text-sm text-muted">Loading the weather…</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-5xl gap-6 px-4 pt-6 pb-10 md:px-10 md:pt-10">
			<header class="grid gap-1">
				<AppTitle>
					<h1 class="text-3xl font-bold tracking-tight">{w.place.split(',')[0]}</h1>
				</AppTitle>
				<p class="text-sm text-muted">
					{w.place.split(',').slice(1).join(',').trim()}
					{#if w.place.includes(',')}·{/if}
					updated {hourLabel(w, w.fetchedAt)}
				</p>
			</header>

			<section
				class="grid gap-6 rounded-3xl bg-surface p-6 md:grid-cols-[auto_1fr] md:items-center"
			>
				<div class="flex items-center gap-5">
					<now.icon class={['size-24 shrink-0 md:size-32', now.tone]} />
					<div class="grid">
						<span class="text-7xl font-semibold tracking-tight tabular-nums md:text-8xl">
							{degrees(w.current.temp)}
						</span>
						<span class="text-lg text-muted">{now.label}</span>
					</div>
				</div>
				<dl class="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 md:justify-self-end">
					{@render stat(Thermometer, 'Feels like', degrees(w.current.feels))}
					{#if today}
						{@render stat(
							Thermometer,
							'High · low',
							`${degrees(today.max)} · ${degrees(today.min)}`
						)}
						{#if today.rain !== null}
							{@render stat(Droplet, 'Chance of rain', `${today.rain}%`)}
						{/if}
					{/if}
					{@render stat(Wind, 'Wind', `${Math.round(w.current.wind)} ${units.wind}`)}
					{@render stat(Droplets, 'Humidity', `${w.current.humidity}%`)}
					{#if today?.uv != null}
						{@render stat(Sun, 'UV index', String(Math.round(today.uv)))}
					{/if}
					{#if today}
						{@render stat(Sunrise, 'Sunrise', hourLabel(w, today.sunrise))}
						{@render stat(Sunset, 'Sunset', hourLabel(w, today.sunset))}
					{/if}
				</dl>
			</section>

			<section class="grid gap-3">
				<h2 class="text-lg font-semibold">Next 24 hours</h2>
				<div class="scrollbar-thin overflow-x-auto rounded-3xl bg-surface">
					<ol class="flex w-max gap-1 p-3">
						{#each w.hours as h, i (h.time)}
							{const c = $derived(condition(h.code, h.day))}
							<li class="grid w-16 justify-items-center gap-2 rounded-2xl py-3 text-sm">
								<span class="text-muted tabular-nums">
									{i === 0 ? 'Now' : placeTime(w, h.time, { hour: '2-digit' })}
								</span>
								<c.icon class={['size-7', c.tone]} aria-label={c.label} />
								<span class="font-semibold tabular-nums">{degrees(h.temp)}</span>
								<span
									class={[
										'flex items-center gap-0.5 text-xs tabular-nums',
										h.rain && h.rain >= 30 ? 'text-sky-500' : 'text-muted'
									]}
								>
									<Droplet class="size-3" />{h.rain ?? '–'}%
								</span>
							</li>
						{/each}
					</ol>
				</div>
			</section>

			<section class="grid gap-3">
				<h2 class="text-lg font-semibold">7 days</h2>
				<div class="rounded-3xl bg-surface px-3 sm:px-5">
					<ol class="divide-y divide-line">
						{#each w.days as d, i (d.date)}
							{const c = $derived(condition(d.code))}
							<li
								class="grid grid-cols-[2.75rem_1.75rem_2rem_1fr_2rem] items-center gap-2 py-2.5 tabular-nums sm:grid-cols-[4.5rem_2rem_2.5rem_1fr_2.5rem] sm:gap-3"
							>
								<span class="font-medium">{dayLabel(d.date, i)}</span>
								<c.icon class={['size-6', c.tone]} aria-label={c.label} />
								<span class="text-right text-muted" title="Low">{degrees(d.min)}</span>
								<span class="relative h-7">
									{#if d.hours.length}
										<span
											class="absolute inset-0 grid overflow-hidden rounded-md"
											style:grid-template-columns="repeat({d.hours.length}, 1fr)"
										>
											{#each d.hours as h (h.time)}
												<span class={SKY[condition(h.code, h.day).kind].bg}></span>
											{/each}
										</span>
										{#each LABELLED as n (n)}
											{const h = $derived(d.hours[n])}
											{#if h}
												<span
													class={[
														'pointer-events-none absolute top-1/2 -translate-1/2 rounded bg-surface/80 px-1 text-xs leading-4 font-medium tabular-nums',
														n % 6 && 'max-sm:hidden'
													]}
													style:left="{(n / d.hours.length) * 100}%"
												>
													{degrees(h.temp)}
												</span>
											{/if}
										{/each}
										{#if i === 0 && nowAt !== null}
											<span
												class="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-fg ring-2 ring-surface"
												style:left="{nowAt}%"
												title="Now"
											></span>
										{/if}
									{/if}
								</span>
								<span class="font-semibold" title="High">{degrees(d.max)}</span>
							</li>
						{/each}
					</ol>
					{#if kinds.length}
						<ul
							class="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line py-3 text-xs text-muted"
						>
							{#each kinds as k (k)}
								<li class="flex items-center gap-1.5">
									<span class={['size-3 rounded-sm', SKY[k].bg]}></span>{SKY[k].label}
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</section>

			<p class="text-xs text-muted">
				Weather data by Open-Meteo.com (CC BY 4.0) · temperatures in {units.temp}
			</p>
		</div>
	</div>
{/if}

{#snippet stat(icon: typeof Sun, label: string, value: string)}
	{const StatIcon = $derived(icon)}
	<div class="flex items-center gap-2.5 rounded-2xl bg-raised px-3 py-2.5">
		<StatIcon class="size-4 shrink-0 text-muted" />
		<div class="grid min-w-0">
			<dt class="truncate text-xs text-muted">{label}</dt>
			<dd class="font-semibold tabular-nums">{value}</dd>
		</div>
	</div>
{/snippet}
