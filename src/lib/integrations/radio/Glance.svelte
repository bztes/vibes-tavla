<!-- Ambient screen: the station playing, white on the photo. Nothing while nothing plays. -->
<script lang="ts">
	import AmbientTap from '#lib/services/glance/AmbientTap.svelte';
	import type { ConnectionInfo } from '../types';
	import { player } from './player.svelte';
	import StationLogo from './components/StationLogo.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const station = $derived(
		player.connection === connection.id && player.playing ? player.station : null
	);
</script>

{#if station}
	<AmbientTap {connection} class="flex max-w-80 items-center gap-3">
		<div class="grid min-w-0 text-right">
			<span class="truncate font-semibold">{station.name}</span>
			<span class="truncate text-sm text-white/80">{connection.name}</span>
		</div>
		<StationLogo
			connection={connection.id}
			{station}
			class="size-12 shrink-0 rounded-xl shadow-lg"
		/>
	</AmbientTap>
{/if}
