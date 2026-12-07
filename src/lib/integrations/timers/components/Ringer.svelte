<!--
	Keeps a connection's timers fresh on this tablet, and rings: beeps and a full screen card over
	everything, the ambient screen too, with the screen held on. Stopping on one tablet stops all.
-->
<script lang="ts">
	import { AlarmClock, BellOff, Plus, Timer } from '@lucide/svelte';
	import { fade } from 'svelte/transition';
	import { SvelteSet } from 'svelte/reactivity';
	import Button from '#lib/components/ui/Button.svelte';
	import { playNotes, type Note } from '#lib/notification-sound.js';
	import { screen } from '#lib/screen.svelte.js';
	import { refreshOn } from '#lib/server-events.js';
	import { poll } from '../../poll.svelte';
	import type { ConnectionInfo } from '../../types';
	import { timerActions } from '../actions';
	import { liveTimers, type Ringing } from '../live.svelte';
	import { clockLabel, durationLabel } from '../types';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** in case an event of the server was missed; the events bring other tablets' changes at once */
	const POLL_MS = 60_000;
	const BEEP_EVERY_MS = 1500;
	const BEEPS: Note[] = [0, 0.18, 0.36, 0.54].map((at) => [988, at, 0.12]);

	const live = liveTimers(() => connection.id);
	const act = timerActions(() => connection);

	/** rings stopped here, quiet before the server answers */
	const stopped = new SvelteSet<string>();
	const shown = $derived(live.ringing.filter((r) => !stopped.has(r.key)));
	const ringing = $derived(shown.length > 0);

	// while the screen is off too: a timer set on another tablet has to ring here
	poll(() => live.query, POLL_MS, { background: true });
	$effect(() => {
		const id = connection.id;
		return refreshOn(id, () => live.query, `timers:${id}`);
	});

	$effect(() => {
		if (ringing) return screen.hold();
	});

	// louder the longer nobody comes
	$effect(() => {
		if (!ringing) return;
		let n = 0;
		const beep = () => playNotes(BEEPS, 'square', Math.min(0.06 + n++ * 0.01, 0.25));
		beep();
		const id = setInterval(beep, BEEP_EVERY_MS);
		return () => clearInterval(id);
	});

	function stop(r: Ringing) {
		stopped.add(r.key);
		void (r.kind === 'timer' ? act.timer(r.timer.id, 'cancel') : act.alarm(r.alarm.id, 'stop'));
	}

	function later(r: Ringing) {
		stopped.add(r.key);
		void (r.kind === 'timer'
			? act.timer(r.timer.id, { add: 60_000 })
			: act.alarm(r.alarm.id, 'snooze'));
	}
</script>

{#if ringing}
	<div
		class="fixed inset-0 z-[55] grid place-items-center overflow-y-auto bg-bg/90 p-6 backdrop-blur-md"
		role="alertdialog"
		aria-label="{connection.name} ringing"
		transition:fade={{ duration: 200 }}
	>
		<div class="grid w-full max-w-lg gap-4">
			{#each shown as r (r.key)}
				{@const Icon = r.kind === 'timer' ? Timer : AlarmClock}
				<section class="grid gap-6 rounded-3xl bg-surface p-6 text-center shadow-2xl md:p-8">
					<div class="grid justify-items-center gap-3">
						<span
							class="grid size-16 animate-pulse place-items-center rounded-full bg-primary/15 text-link"
						>
							<Icon class="size-8" />
						</span>
						{#if r.kind === 'timer'}
							<h2 class="text-3xl font-bold tracking-tight md:text-4xl">
								{r.timer.label || 'Time’s up'}
							</h2>
							<p class="text-muted tabular-nums">
								{durationLabel(r.timer.duration)} timer · done {clockLabel(
									live.now - (r.timer.endsAt ?? live.now)
								)} ago
							</p>
						{:else}
							<h2 class="text-6xl font-bold tracking-tight tabular-nums md:text-7xl">
								{r.alarm.time}
							</h2>
							<p class="text-lg text-muted">{r.alarm.label || 'Alarm'}</p>
						{/if}
					</div>
					<div class="grid grid-cols-2 gap-3">
						<Button size="lg" onclick={() => later(r)}>
							{#if r.kind === 'timer'}
								<Plus />1 min
							{:else}
								Snooze {live.data?.snoozeMinutes} min
							{/if}
						</Button>
						<Button size="lg" variant="primary" onclick={() => stop(r)}>
							<BellOff />Stop
						</Button>
					</div>
				</section>
			{/each}
		</div>
	</div>
{/if}
