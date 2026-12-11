<!-- The stations most listened to now, in the connection's country. -->
<script lang="ts">
	import { getPopular } from '../radio.remote';
	import type { Station } from '../types';
	import StationList from './StationList.svelte';

	interface Props {
		connection: string;
		favourites: Set<string>;
		onfavourite: (station: Station, on: boolean) => void;
	}

	let { connection, favourites, onfavourite }: Props = $props();

	const stations = $derived(await getPopular(connection));
</script>

{#if stations.length}
	<StationList {connection} {stations} {favourites} {onfavourite} />
{:else}
	<p class="py-16 text-center text-muted">The directory has no stations here.</p>
{/if}
