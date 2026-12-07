<!-- A Subsonic server: albums, artists, playlists, search, and the tablet's player. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { ChevronLeft, ListMusic } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import SearchField from '#lib/components/ui/SearchField.svelte';
	import ViewState from '#lib/services/view/ViewState.svelte';
	import type { ConnectionInfo } from '../types';
	import { player } from './player.svelte';
	import Discover from './components/Discover.svelte';
	import Albums from './components/Albums.svelte';
	import Artists from './components/Artists.svelte';
	import ArtistDetail from './components/ArtistDetail.svelte';
	import Detail from './components/Detail.svelte';
	import Results from './components/Results.svelte';
	import NowPlaying from './components/NowPlaying.svelte';
	import Queue from './components/Queue.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	type Tab = 'discover' | 'albums' | 'artists';
	/** `scroll`: where the page below it was scrolled to */
	type Page = { kind: 'album' | 'playlist' | 'artist'; id: string; scroll: number };

	const tabs: { value: Tab; label: string }[] = [
		{ value: 'discover', label: 'Discover' },
		{ value: 'albums', label: 'Albums' },
		{ value: 'artists', label: 'Artists' }
	];

	let tab = $state<Tab>('discover');
	/** pages opened on top of the tab; back goes one down */
	let stack = $state<Page[]>([]);
	const page = $derived(stack.at(-1));
	let query = $state('');
	const searching = $derived(query.trim().length >= 2);
	let queueOpen = $state(false);

	let scroller: HTMLElement;

	function show(kind: Page['kind'], id: string) {
		if (page?.kind === kind && page.id === id) return;
		stack.push({ kind, id, scroll: scroller.scrollTop });
		scroller.scrollTo({ top: 0 });
	}

	async function back() {
		const top = stack.pop();
		await tick();
		if (top) scroller.scrollTo({ top: top.scroll });
	}

	function pick(t: Tab) {
		tab = t;
		stack = [];
		scroller.scrollTo({ top: 0 });
	}
</script>

<div class="flex size-full flex-col">
	<div bind:this={scroller} class="min-h-0 flex-1 scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-10 md:px-10 md:pt-10">
			<header class="flex flex-wrap items-center gap-3">
				{#if page && !searching}
					<Button variant="ghost" size="icon" aria-label="Back" onclick={back}>
						<ChevronLeft />
					</Button>
					<h1 class="mr-auto text-3xl font-bold tracking-tight">{connection.name}</h1>
				{:else}
					<h1 class="text-3xl font-bold tracking-tight">{connection.name}</h1>
					<Segmented
						label="Library"
						showLabel={false}
						role="tab"
						tone="surface"
						class="mr-auto"
						options={tabs}
						value={!page && !searching ? tab : null}
						onchange={(t: Tab) => {
							query = '';
							pick(t);
						}}
					/>
				{/if}
				<SearchField
					class="sm:w-72"
					placeholder="Search artists, albums, songs"
					bind:value={query}
				/>
			</header>

			<ViewState name={connection.name}>
				{#if searching}
					<Results
						connection={connection.id}
						{query}
						onopen={(kind: 'album' | 'artist', id: string) => {
							query = '';
							show(kind, id);
						}}
					/>
				{:else if page}
					{#key `${page.kind}:${page.id}`}
						{#if page.kind === 'artist'}
							<ArtistDetail
								connection={connection.id}
								id={page.id}
								onopen={(id: string) => show('album', id)}
							/>
						{:else}
							<Detail
								connection={connection.id}
								kind={page.kind}
								id={page.id}
								onartist={(id: string) => show('artist', id)}
							/>
						{/if}
					{/key}
				{/if}
				<!-- stays mounted under an opened page, so back keeps the loaded albums -->
				<div class="grid gap-6" hidden={!!page || searching}>
					{#if tab === 'albums'}
						<Albums connection={connection.id} onopen={(id: string) => show('album', id)} />
					{:else if tab === 'artists'}
						<Artists connection={connection.id} onopen={(id: string) => show('artist', id)} />
					{:else}
						<Discover connection={connection.id} onopen={show} />
					{/if}
				</div>
			</ViewState>
		</div>
	</div>

	{#if player.current}
		<NowPlaying
			onqueue={() => (queueOpen = true)}
			onalbum={player.connection === connection.id
				? (id: string) => {
						query = '';
						show('album', id);
					}
				: undefined}
		/>
	{:else}
		<div
			class="flex items-center justify-center gap-2 border-t border-line py-3 text-sm text-muted"
		>
			<ListMusic class="size-4" />Pick an album or playlist to start
		</div>
	{/if}
</div>

<Queue bind:open={queueOpen} />
