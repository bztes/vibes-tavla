<!-- One timer: what is left, how far it has run, and its buttons. -->
<script lang="ts">
	import { Pause, Play, Plus, RotateCcw, X } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { clockLabel, durationLabel, timerLeft, type Timer } from '../types';
	import type { timerActions } from '../actions';

	interface Props {
		timer: Timer;
		now: number;
		act: ReturnType<typeof timerActions>;
	}

	let { timer: t, now, act }: Props = $props();

	const left = $derived(timerLeft(t, now));
	const done = $derived(left <= 0);
	const paused = $derived(t.endsAt === null);
	/** how much has run, 0 … 1 */
	const progress = $derived(Math.min(1, Math.max(0, 1 - left / t.duration)));
</script>

<article
	class={['grid gap-4 rounded-3xl p-5', done ? 'bg-danger/10' : 'bg-surface']}
	aria-label={t.label || `${durationLabel(t.duration)} timer`}
>
	<header class="flex items-start justify-between gap-3">
		<div class="grid min-w-0">
			<span class="truncate font-semibold">{t.label || 'Timer'}</span>
			<span class="text-sm text-muted">
				{durationLabel(t.duration)}{paused ? ' · paused' : ''}
			</span>
		</div>
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Remove timer"
			onclick={() => act.timer(t.id, 'cancel')}
		>
			<X />
		</Button>
	</header>

	<div class="grid gap-3">
		<span
			class={[
				'text-5xl font-semibold tracking-tight tabular-nums md:text-6xl',
				paused && 'text-muted',
				done && 'text-danger'
			]}
		>
			{done ? `−${clockLabel(-left)}` : clockLabel(left)}
		</span>
		<div class="h-1.5 overflow-hidden rounded-full bg-raised">
			<div
				class={['h-full rounded-full', done ? 'bg-danger' : paused ? 'bg-muted' : 'bg-primary']}
				style:width="{progress * 100}%"
			></div>
		</div>
	</div>

	<div class="flex flex-wrap gap-2">
		{#if done}
			<Button variant="primary" onclick={() => act.timer(t.id, 'cancel')}>Done</Button>
		{:else if paused}
			<Button variant="primary" onclick={() => act.timer(t.id, 'resume')}><Play />Resume</Button>
		{:else}
			<Button onclick={() => act.timer(t.id, 'pause')}><Pause />Pause</Button>
		{/if}
		<Button onclick={() => act.timer(t.id, { add: 60_000 })}><Plus />1 min</Button>
		<Button variant="ghost" onclick={() => act.timer(t.id, 'restart')}>
			<RotateCcw />Restart
		</Button>
	</div>
</article>
