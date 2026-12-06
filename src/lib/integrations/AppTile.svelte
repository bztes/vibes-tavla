<!-- The home screen tile of a connection: its own Tile, or just icon and name. -->
<script lang="ts">
	import HomeTile from '#lib/components/dash/HomeTile.svelte';
	import type { ConnectionInfo } from './types';
	import { partsOf } from './registry';

	let { connection }: { connection: ConnectionInfo } = $props();

	const Tile = $derived(partsOf(connection.integration)?.Tile);
</script>

{#if Tile}
	<Tile {connection} />
{:else}
	<HomeTile {connection} />
{/if}
