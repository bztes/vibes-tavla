<!-- A receiver: what plays on it, and play, pause, stop, position and volume. -->
<script lang="ts">
	import { CloudOff, Pause, Play, RotateCw, Square, Cast } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Slider from '#lib/components/ui/Slider.svelte';
	import { errorMessage, notifier } from '#lib/notifications.svelte.js';
	import { poll } from '../poll.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { controlReceiver, getReceiverStatus } from './dlna.remote';
	import type { CastAction } from '#lib/services/cast/index.js';

	let { connection }: { connection: ConnectionInfo } = $props();

	const notify = $derived(notifier(connection));
	const status = $derived(getReceiverStatus(connection.id));
	poll(() => status, 2000);

	const s = $derived(status.current);
	const playing = $derived(s?.state === 'playing' || s?.state === 'loading');
	const stopped = $derived(s?.state === 'stopped');
	let busy = $state(false);

	async function act(action: CastAction) {
		busy = true;
		try {
			await controlReceiver({ receiver: connection.id, action });
		} catch (e) {
			notify.error('The receiver did not do that', e, { key: 'control' });
		} finally {
			busy = false;
		}
	}

	const clock = (seconds: number) => {
		const t = Math.max(0, Math.floor(seconds));
		const h = Math.floor(t / 3600);
		const mm = String(Math.floor(t / 60) % 60);
		const ss = String(t % 60).padStart(2, '0');
		return h ? `${h}:${mm.padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
	};
</script>

{#if status.error && !s}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={CloudOff}
			title="Could not reach {connection.name}"
			description={errorMessage(status.error)}
		>
			<Button onclick={() => status.refresh()}><RotateCw />Try again</Button>
		</EmptyState>
	</div>
{:else if !s}
	<div class="grid size-full place-items-center text-sm text-muted">
		Connecting to the receiver…
	</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-xl gap-8 px-4 pt-6 pb-10 md:px-10 md:pt-16">
			<header class="flex items-center gap-4">
				<div class="grid size-16 shrink-0 place-items-center rounded-3xl bg-raised text-muted">
					<Cast class="size-8" />
				</div>
				<div class="min-w-0">
					<h1 class="truncate text-3xl font-bold tracking-tight">{connection.name}</h1>
					<p class="truncate text-muted">
						{#if stopped}Nothing playing{:else}{s.title ?? 'Playing'}{/if}
						{#if s.media?.artist && !stopped}· {s.media.artist}{/if}
					</p>
				</div>
			</header>

			{#if !stopped && s.duration}
				<Slider
					label="Position"
					value={s.time}
					max={s.duration}
					format={(v: number) => `${clock(v)} / ${clock(s.duration)}`}
					onchange={(seconds: number) => act({ do: 'seek', seconds })}
				/>
			{/if}

			<div class="flex items-center justify-center gap-3">
				<Button
					variant="primary"
					size="icon-lg"
					aria-label={playing ? 'Pause' : 'Play'}
					disabled={busy || stopped}
					onclick={() => act({ do: playing ? 'pause' : 'play' })}
				>
					{#if playing}<Pause />{:else}<Play />{/if}
				</Button>
				<Button
					size="icon-lg"
					aria-label="Stop"
					disabled={busy || stopped}
					onclick={() => act({ do: 'stop' })}
				>
					<Square />
				</Button>
			</div>

			{#if s.volume !== undefined}
				<Slider
					label="Volume"
					value={s.volume}
					format={(v: number) => `${v} %`}
					onchange={(percent: number) => act({ do: 'volume', percent })}
				/>
			{/if}

			{#if stopped}
				<p class="text-center text-sm text-muted">
					Play music or photos on this receiver with the <span class="font-medium">Play on</span> button
					in their views.
				</p>
			{/if}
		</div>
	</div>
{/if}
