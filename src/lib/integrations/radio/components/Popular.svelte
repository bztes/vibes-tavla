<!-- The stations most listened to now: of the whole world or of a pinned country. -->
<script lang="ts">
	import Button from '#lib/components/ui/Button.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { getPopular } from '../radio.remote';
	import { countryName, type Station } from '../types';
	import StationList from './StationList.svelte';

	interface Props {
		connection: string;
		/** the pinned countries */
		pinned: string[];
		favourites: Set<string>;
		onfavourite: (station: Station, on: boolean) => void;
		/** opens the regions to pin */
		onregions: () => void;
	}

	let { connection, pinned, favourites, onfavourite, onregions }: Props = $props();

	/** where this tablet keeps its pick, kept across tab switches */
	const key = $derived(`radio:${connection}:country`);
	/** the country this tablet picked ('' for the whole world); one no longer pinned is not shown */
	let country = $derived(globalThis.localStorage?.getItem(key) ?? undefined);
	function pick(c: string) {
		country = c;
		globalThis.localStorage?.setItem(key, c);
	}

	const options = $derived([
		...pinned.map((c) => ({ value: c, label: countryName(c) })),
		{ value: '', label: 'Whole world' }
	]);
	/** the tablet's own country, shown first when it is pinned */
	const here = new Intl.Locale(globalThis.navigator?.language ?? 'en').maximize().region;

	/** the country shown: the picked one while pinned, else a pinned one; the whole world without */
	const shown = $derived(
		country === '' || (country && pinned.includes(country))
			? country
			: here && pinned.includes(here)
				? here
				: (pinned[0] ?? '')
	);

	const stations = $derived(await getPopular({ connection, country: shown }));
</script>

<div class="grid gap-4">
	<div class="flex flex-wrap items-center gap-2">
		<Segmented
			label="Country"
			showLabel={false}
			class="min-w-0"
			{options}
			value={shown}
			onchange={pick}
		/>
		{#if !pinned.length}
			<Button variant="ghost" onclick={onregions}>Pin countries</Button>
		{/if}
	</div>

	{#if stations.length}
		<StationList {connection} {stations} {favourites} {onfavourite} />
	{:else}
		<p class="py-16 text-center text-muted">The directory has no stations here.</p>
	{/if}
</div>
