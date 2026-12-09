<!--
	Timers and alarms: the timers counting down and quick ways to start one; the alarms to switch
	on and off, and to change.
-->
<script lang="ts">
	import { AlarmClock, CloudOff, Plus, RotateCw, Timer, X } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Switch from '#lib/components/ui/Switch.svelte';
	import { firstWeekday } from '#lib/clock.svelte.js';
	import { errorMessage } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { timerActions } from './actions';
	import AlarmDialog from './components/AlarmDialog.svelte';
	import DurationPad from './components/DurationPad.svelte';
	import TimerCard from './components/TimerCard.svelte';
	import { liveTimers } from './live.svelte';
	import { MAX_DURATION, daysLabel, durationLabel, untilLabel, type Alarm } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const QUICK = [1, 3, 5, 10, 15, 30, 60].map((min) => min * 60_000);

	const live = liveTimers(() => connection.id);
	const act = timerActions(() => connection);
	const query = $derived(live.query);
	const data = $derived(live.data);
	const firstDay = firstWeekday();

	// a timer of its own
	let custom = $state(false);
	let customMs = $state(0);
	let customLabel = $state('');
	let starting = $state(false);
	const customOk = $derived(customMs >= 1000 && customMs <= MAX_DURATION);

	function newTimer() {
		customMs = 0;
		customLabel = '';
		custom = true;
	}

	async function startCustom(e: SubmitEvent) {
		e.preventDefault();
		if (!customOk) return;
		starting = true;
		if (await act.start(customLabel.trim(), customMs)) custom = false;
		starting = false;
	}

	// an alarm to add or change
	let editing = $state(false);
	let edited = $state<Alarm>();

	function editAlarm(alarm?: Alarm) {
		edited = alarm;
		editing = true;
	}

	async function switchAlarm(alarm: Alarm, input: HTMLInputElement, was: boolean) {
		const { id, label, time, days } = alarm;
		const ok = await act.saveAlarm({ alarm: id, label, time, days, enabled: input.checked });
		if (!ok) input.checked = was;
	}
</script>

{#if query.error && !data}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={CloudOff}
			title="Could not load the timers"
			description={errorMessage(query.error)}
		>
			<Button onclick={() => query.refresh()}><RotateCw />Try again</Button>
		</EmptyState>
	</div>
{:else if !data}
	<div class="grid size-full place-items-center text-sm text-muted">Loading the timers…</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div
			class="mx-auto grid max-w-6xl content-start gap-10 px-4 pt-6 pb-10 md:px-10 md:pt-10 lg:grid-cols-[3fr_2fr]"
		>
			<section class="grid content-start gap-4" aria-labelledby="timers-heading">
				<header class="flex items-center justify-between gap-4">
					<AppTitle>
						<h2 id="timers-heading" class="text-2xl font-bold tracking-tight">Timers</h2>
					</AppTitle>
					<Button variant="surface" onclick={newTimer}><Plus />Timer</Button>
				</header>

				{#if live.timers.length}
					<div class="grid gap-3 sm:grid-cols-2">
						{#each live.timers as timer (timer.id)}
							<TimerCard {timer} now={live.now} {act} />
						{/each}
					</div>
				{/if}

				<div class="grid gap-4 rounded-3xl bg-surface p-5">
					{#if !live.timers.length}
						<div class="flex items-center gap-3 text-muted">
							<Timer class="size-5 shrink-0" />
							<span class="text-sm">No timer running. Tap one to start it.</span>
						</div>
					{/if}
					<div class="flex flex-wrap gap-2">
						{#each QUICK as ms (ms)}
							<Button onclick={() => act.start('', ms)}>{durationLabel(ms)}</Button>
						{/each}
					</div>
					{#if data.recent.length}
						<div class="grid gap-2">
							<span class="text-sm font-medium text-muted">Recent</span>
							<div class="flex flex-wrap gap-2">
								{#each data.recent as preset (preset.label)}
									<span class="inline-flex items-center rounded-full bg-raised">
										<button
											type="button"
											class="h-11 rounded-l-full pr-2 pl-5 text-sm font-medium transition-colors hover:bg-line"
											onclick={() => act.start(preset.label, preset.duration)}
										>
											{preset.label}
											<span class="text-muted">· {durationLabel(preset.duration)}</span>
										</button>
										<button
											type="button"
											class="grid h-11 place-items-center rounded-r-full pr-3 pl-1.5 text-muted transition-colors hover:bg-line hover:text-fg"
											aria-label="Remove {preset.label}"
											onclick={() => act.forget(preset.label)}
										>
											<X class="size-4" />
										</button>
									</span>
								{/each}
							</div>
						</div>
					{/if}
				</div>
			</section>

			<section class="grid content-start gap-4" aria-labelledby="alarms-heading">
				<header class="flex items-center justify-between gap-4">
					<h2 id="alarms-heading" class="text-2xl font-bold tracking-tight">Alarms</h2>
					<Button variant="surface" onclick={() => editAlarm()}><Plus />Alarm</Button>
				</header>

				{#if live.alarms.length}
					<ul class="grid gap-2">
						{#each live.alarms as { alarm, on, next } (alarm.id)}
							<li class="flex items-center gap-4 rounded-3xl bg-surface py-4 pr-5 pl-5">
								<button
									type="button"
									class="grid min-w-0 flex-1 text-left"
									onclick={() => editAlarm(alarm)}
								>
									<span
										class={[
											'text-4xl font-semibold tracking-tight tabular-nums',
											!on && 'text-muted'
										]}
									>
										{alarm.time}
									</span>
									<span class="truncate text-sm text-muted">
										{alarm.label || 'Alarm'} · {daysLabel(alarm.days, firstDay)}
									</span>
									{#if on && next !== null}
										<span class="text-xs text-link">
											{next === alarm.snoozeUntil ? 'Snoozed, rings ' : 'Rings '}{untilLabel(
												next - live.now
											)}
										</span>
									{/if}
								</button>
								<Switch
									checked={on}
									aria-label="{alarm.label || `Alarm at ${alarm.time}`} on"
									onchange={(e: Event & { currentTarget: HTMLInputElement }) =>
										switchAlarm(alarm, e.currentTarget, on)}
								/>
							</li>
						{/each}
					</ul>
				{:else}
					<div class="flex items-center gap-3 rounded-3xl bg-surface p-5 text-muted">
						<AlarmClock class="size-5 shrink-0" />
						<span class="text-sm">No alarms yet.</span>
					</div>
				{/if}
			</section>
		</div>
	</div>
{/if}

<Dialog bind:open={custom} title="New timer" size="sm">
	<form id="new-timer" class="grid gap-5" onsubmit={startCustom}>
		<DurationPad bind:ms={customMs} />
		<Field label="Name (optional)" for="new-timer-label">
			<Input id="new-timer-label" maxlength={40} placeholder="Pasta" bind:value={customLabel} />
		</Field>
	</form>
	{#snippet footer()}
		<Button variant="ghost" onclick={() => (custom = false)}>Cancel</Button>
		<Button
			type="submit"
			form="new-timer"
			variant="primary"
			loading={starting}
			disabled={!customOk || starting}
		>
			Start
		</Button>
	{/snippet}
</Dialog>

<AlarmDialog bind:open={editing} alarm={edited} {firstDay} {act} />
