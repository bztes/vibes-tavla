<!-- The stations every tablet of the connection keeps. -->
<script lang="ts">
	import { Heart } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { getFavourites } from '../radio.remote';
	import type { Station } from '../types';
	import StationList from './StationList.svelte';

	interface Props {
		connection: string;
		favourites: Set<string>;
		onfavourite: (station: Station, on: boolean) => void;
		onbrowse: () => void;
	}

	let { connection, favourites, onfavourite, onbrowse }: Props = $props();

	const stations = $derived(await getFavourites(connection));
</script>

{#if stations.length}
	<StationList {connection} {stations} {favourites} {onfavourite} />
{:else}
	<EmptyState
		icon={Heart}
		title="No favourites yet"
		description="Tap the heart of a station to keep it here, on every tablet."
	>
		<Button onclick={onbrowse}>Popular stations</Button>
	</EmptyState>
{/if}
