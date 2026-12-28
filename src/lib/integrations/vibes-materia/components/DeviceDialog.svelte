<!-- All controls and readings of one device, across its endpoints. -->
<script lang="ts">
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import {
		canWrite,
		controlGroups,
		summary,
		tileReadings,
		tileWritable,
		type Endpoint,
		type HubAction,
		type Tile
	} from '../types';
	import EndpointControls from './EndpointControls.svelte';

	interface Props {
		tile: Tile | null;
		onact: (ep: Endpoint, a: HubAction) => void;
		onclose: () => void;
	}

	let { tile, onact, onclose }: Props = $props();

	let open = $state(false);
	/** the last tile, so the dialog keeps its content while it closes */
	let shown = $state<Tile | null>(null);
	$effect(() => {
		if (tile) {
			shown = tile;
			open = true;
		} else open = false;
	});

	const groups = $derived(shown ? controlGroups(shown) : []);
	const readings = $derived(shown ? tileReadings(shown) : []);
	const writable = $derived(!!shown && tileWritable(shown));
</script>

<Dialog
	bind:open
	title={shown?.name}
	description={!shown ? undefined : shown.node.online ? summary(shown.ep) : 'Offline'}
	size="sm"
	{onclose}
>
	{#if shown}
		{const node = $derived(shown.node)}
		<div class="grid gap-5 pb-1">
			{#each groups as g (g.ep.id)}
				<section class="grid gap-3">
					{#if g.title}
						<h3 class="text-sm font-semibold text-muted">{g.title}</h3>
					{/if}
					<EndpointControls
						ep={g.ep}
						writable={canWrite(node, g.ep)}
						onact={(a: HubAction) => onact(g.ep, a)}
					/>
				</section>
			{/each}

			{#if readings.length}
				<dl class="grid grid-cols-2 gap-2">
					{#each readings as r, i (i)}
						<div class="rounded-2xl bg-raised px-3 py-2">
							<dt class="text-xs text-muted">{r.label}</dt>
							<dd class={['font-semibold tabular-nums', r.warn && 'text-danger']}>
								{r.value}{r.unit ? ` ${r.unit}` : ''}
							</dd>
						</div>
					{/each}
				</dl>
			{/if}

			{#if groups.length && !writable && node.online}
				<p class="text-sm text-muted">The hub account may only watch this device.</p>
			{/if}
		</div>
	{/if}
</Dialog>
