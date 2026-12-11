<!-- A receiver: what plays on it, and play, pause, stop, position and volume. -->
<script lang="ts">
	import { CloudOff, Pause, Play, RotateCw, Square, Cast } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Slider from '#lib/components/ui/Slider.svelte';
	import { everySecond } from '#lib/clock.svelte.js';
	import { errorMessage, notifier } from '#lib/notifications.svelte.js';
	import { refreshOn } from '#lib/server-events.js';
	import type { ConnectionInfo } from '../../types';
	import { controlReceiver, getReceiverStatus } from '../dlna.remote';
	import { remote, type RemoteAction, type RemoteStatus } from '#lib/services/output/index.js';
	import { receiverTopic, type ReceiverInfo } from '../types';

	let { connection, receiver }: { connection: ConnectionInfo; receiver: ReceiverInfo } = $props();

	const notify = $derived(notifier(connection));
	const target = $derived({ connection: connection.id, receiver: receiver.id });
	const status = $derived(getReceiverStatus(target));
	// the server tells when the receiver changed
	$effect(() =>
		refreshOn(
			receiverTopic(target.connection, target.receiver),
			() => status,
			`dlna:${target.connection}/${target.receiver}:status`
		)
	);

	const s = $derived(status.current);
	/** when `s` came: the position is counted on from there */
	const heardAt = $derived.by(() => {
		void s;
		return Date.now();
	});
	const time = $derived.by(() => {
		if (!s) return 0;
		if (s.state === 'playing') everySecond();
		return remote.position(s, heardAt);
	});
	const playing = $derived(s?.state === 'playing' || s?.state === 'loading');
	const stopped = $derived(s?.state === 'stopped');
	let busy = $state(false);

	/** What the receiver will show once it did `action`. */
	function expected(s: RemoteStatus, action: RemoteAction): RemoteStatus {
		if (action.do === 'seek') return { ...s, time: action.seconds };
		if (action.do === 'volume') return { ...s, volume: action.percent };
		return s;
	}

	async function act(action: RemoteAction) {
		busy = true;
		try {
			// shown at once; the status the command brings back replaces it
			await controlReceiver({ ...target, action }).updates(
				status.withOverride((s) => (s ? expected(s, action) : s))
			);
		} catch (e) {
			notify.error(`${receiver.name} did not do that`, e, { key: `control:${receiver.id}` });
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

<section class="grid gap-5 rounded-3xl bg-surface p-5">
	<header class="flex items-center gap-4">
		<div class="grid size-12 shrink-0 place-items-center rounded-2xl bg-raised text-muted">
			{#if status.error && !s}<CloudOff class="size-6" />{:else}<Cast class="size-6" />{/if}
		</div>
		<div class="min-w-0 flex-1">
			<h2 class="truncate text-lg font-semibold">{receiver.name}</h2>
			<p class="truncate text-sm text-muted">
				{#if status.error && !s}
					{errorMessage(status.error)}
				{:else if !s}
					Connecting…
				{:else if stopped}
					Nothing playing
				{:else}
					{s.title ?? 'Playing'}{#if s.media?.artist}&ensp;·&ensp;{s.media.artist}{/if}
				{/if}
			</p>
		</div>
		{#if status.error && !s}
			<Button size="icon" aria-label="Try {receiver.name} again" onclick={() => status.refresh()}>
				<RotateCw />
			</Button>
		{:else if s && !stopped}
			<Button
				variant="primary"
				size="icon"
				aria-label={playing ? `Pause ${receiver.name}` : `Play ${receiver.name}`}
				disabled={busy}
				onclick={() => act({ do: playing ? 'pause' : 'play' })}
			>
				{#if playing}<Pause />{:else}<Play />{/if}
			</Button>
			<Button
				size="icon"
				aria-label="Stop {receiver.name}"
				disabled={busy}
				onclick={() => act({ do: 'stop' })}
			>
				<Square />
			</Button>
		{/if}
	</header>

	{#if s && !stopped && s.duration}
		<Slider
			label="Position"
			value={time}
			max={s.duration}
			format={(v: number) => `${clock(v)} / ${clock(s.duration)}`}
			onchange={(seconds: number) => act({ do: 'seek', seconds })}
		/>
	{/if}

	{#if s?.volume !== undefined}
		<Slider
			label="Volume"
			value={s.volume}
			format={(v: number) => `${v} %`}
			onchange={(percent: number) => act({ do: 'volume', percent })}
		/>
	{/if}
</section>
