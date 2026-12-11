<!-- Home screen: the station this radio plays. -->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/services/tile/HomeTile.svelte';
	import { player } from './player.svelte';
	import { describe } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const station = $derived(player.connection === connection.id ? player.station : null);
</script>

<HomeTile {connection}>
	{#if station}
		<span class="text-xs font-semibold tracking-wider text-muted uppercase">
			{player.playing ? (player.receiver ? `On ${player.receiver.name}` : 'On air') : 'Paused'}
		</span>
		<span class="truncate text-lg font-semibold">{station.name}</span>
		<span class="truncate text-sm text-muted">{describe(station)}</span>
	{:else}
		<span class="text-sm text-muted">Nothing playing</span>
	{/if}
</HomeTile>
