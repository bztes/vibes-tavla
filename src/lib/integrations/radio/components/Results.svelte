<!-- Stations found by name or genre. -->
<script lang="ts">
	import { searchStations } from '../radio.remote';
	import type { Station } from '../types';
	import StationList from './StationList.svelte';

	interface Props {
		connection: string;
		query: string;
		favourites: Set<string>;
		onfavourite: (station: Station, on: boolean) => void;
	}

	let { connection, query, favourites, onfavourite }: Props = $props();

	// wait until typing pauses: the directory is a free service
	let debounced = $state('');
	$effect(() => {
		const q = query.trim();
		const t = setTimeout(() => (debounced = q), 400);
		return () => clearTimeout(t);
	});

	const stations = $derived(await searchStations({ connection, query: debounced }));
</script>

{#if stations.length}
	<StationList {connection} {stations} {favourites} {onfavourite} />
{:else if debounced.length >= 2}
	<p class="py-16 text-center text-muted">No station found for “{debounced}”.</p>
{/if}
