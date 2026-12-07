<!-- The home screen tile of a connection: its own Tile, or just icon and name. -->
<script lang="ts">
	import HomeTile from './HomeTile.svelte';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import { tileService } from './index';

	let { connection }: { connection: ConnectionInfo } = $props();

	const Tile = $derived(tileService.of(connection.integration));
</script>

{#if Tile}
	<Tile {connection} />
{:else}
	<HomeTile {connection} />
{/if}
