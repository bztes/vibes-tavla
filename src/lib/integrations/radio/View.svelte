<!-- Internet radio: the favourites, popular stations, search, and the tablet's radio. -->
<script lang="ts">
	import { Radio } from '@lucide/svelte';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import SearchField from '#lib/components/ui/SearchField.svelte';
	import ViewState from '#lib/services/view/ViewState.svelte';
	import { notifier } from '#lib/notifications.svelte.js';
	import { refreshOn } from '#lib/server-events.js';
	import type { ConnectionInfo } from '../types';
	import { favourite, getFavourites, getRegions, pin } from './radio.remote';
	import { player } from './player.svelte';
	import { regionsTopic, type Station } from './types';
	import Favourites from './components/Favourites.svelte';
	import Popular from './components/Popular.svelte';
	import Regions from './components/Regions.svelte';
	import Results from './components/Results.svelte';
	import NowPlaying from './components/NowPlaying.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	type Tab = 'favourites' | 'popular' | 'regions';
	const tabs: { value: Tab; label: string }[] = [
		{ value: 'favourites', label: 'Favourites' },
		{ value: 'popular', label: 'Popular' },
		{ value: 'regions', label: 'Regions' }
	];

	// another tablet changed the favourites or the pinned regions
	$effect(() =>
		refreshOn(connection.id, () => getFavourites(connection.id), `radio:${connection.id}`)
	);
	$effect(() => refreshOn(regionsTopic(connection.id), () => getRegions(connection.id)));
	const regionsQuery = $derived(getRegions(connection.id));
	const pinned = $derived(regionsQuery.current ?? []);

	// the query is held by itself, so it stays the one a refresh updates
	const favouritesQuery = $derived(getFavourites(connection.id));
	const loaded = $derived(favouritesQuery.current);
	const favourites = $derived(new Set(loaded?.map((s) => s.id)));

	/** picked; null: the favourites, or the popular stations while there are none */
	let picked = $state<Tab | null>(null);
	const tab = $derived(picked ?? (loaded && !loaded.length ? 'popular' : 'favourites'));
	let query = $state('');
	// under Regions the field filters the countries
	const searching = $derived(tab !== 'regions' && query.trim().length >= 2);

	const notify = $derived(notifier(connection));

	async function onfavourite(station: Station, on: boolean) {
		try {
			await favourite({ connection: connection.id, station: station.id, on });
		} catch (e) {
			notify.error(on ? 'Could not add the favourite' : 'Could not remove the favourite', e);
		}
	}

	async function onpin(country: string, on: boolean) {
		try {
			await pin({ connection: connection.id, country, on });
		} catch (e) {
			notify.error(on ? 'Could not pin the country' : 'Could not unpin the country', e);
		}
	}
</script>

<div class="flex size-full flex-col">
	<div class="min-h-0 flex-1 scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-10 md:px-10 md:pt-10">
			<header class="flex flex-wrap items-center gap-3">
				<AppTitle>
					<h1 class="text-3xl font-bold tracking-tight">{connection.name}</h1>
				</AppTitle>
				<Segmented
					label="Stations"
					showLabel={false}
					role="tab"
					tone="surface"
					class="mr-auto"
					options={tabs}
					value={searching ? null : tab}
					onchange={(t: Tab) => {
						query = '';
						picked = t;
					}}
				/>
				<SearchField
					class="sm:w-72"
					placeholder={tab === 'regions' ? 'Search countries' : 'Search stations or genres'}
					bind:value={query}
				/>
			</header>

			<ViewState name={connection.name}>
				{#if searching}
					<Results connection={connection.id} {query} {favourites} {onfavourite} />
				{:else if tab === 'favourites'}
					<Favourites
						connection={connection.id}
						{favourites}
						{onfavourite}
						onbrowse={() => (picked = 'popular')}
					/>
				{:else if tab === 'regions'}
					<Regions connection={connection.id} {pinned} {query} {onpin} />
				{:else}
					<Popular
						connection={connection.id}
						{pinned}
						{favourites}
						{onfavourite}
						onregions={() => (picked = 'regions')}
					/>
				{/if}
			</ViewState>
		</div>
	</div>

	{#if player.station}
		<NowPlaying
			loved={player.connection === connection.id && loaded
				? favourites.has(player.station.id)
				: undefined}
			{onfavourite}
		/>
	{:else}
		<div
			class="flex items-center justify-center gap-2 border-t border-line py-3 text-sm text-muted"
		>
			<Radio class="size-4" />Pick a station to listen
		</div>
	{/if}
</div>
