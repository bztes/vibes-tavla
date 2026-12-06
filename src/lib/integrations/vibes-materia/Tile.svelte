<!-- Home screen: how many devices are on, and the active scene. -->
<script lang="ts">
	import { poll } from '../poll.svelte.js';
	import { getHubState } from './vibes-materia.remote';
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/components/dash/HomeTile.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** Slower than the hub view: the tile only needs a rough picture. */
	const POLL_MS = 15_000;

	const hub = $derived(getHubState(connection.id));

	poll(() => hub, POLL_MS);

	const state = $derived(hub.current);
	const on = $derived(
		state?.nodes.flatMap((n) => n.endpoints).filter((ep) => ep.on === true).length ?? 0
	);
	const offline = $derived(state?.nodes.filter((n) => !n.online).length ?? 0);
	const scene = $derived(state?.scenes.find((s) => s.active));
</script>

<HomeTile {connection}>
	{#if state}
		<span class="text-4xl font-semibold tracking-tight tabular-nums md:text-5xl">{on}</span>
		<span class="truncate text-sm text-muted">
			{on === 1 ? 'device on' : 'devices on'}{#if offline}&ensp;·&ensp;{offline} offline{/if}
		</span>
		{#if scene}
			<span class="truncate text-sm font-medium text-primary">{scene.name}</span>
		{/if}
	{/if}
</HomeTile>
