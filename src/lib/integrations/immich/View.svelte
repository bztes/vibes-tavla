<!-- An Immich server: albums, the photos of one or all, smart search, and the picture frame. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { searchPhotos } from './immich.remote';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import SearchField from '#lib/components/ui/SearchField.svelte';
	import ViewState from '#lib/services/view/ViewState.svelte';
	import type { ConnectionInfo } from '../types';
	import Albums from './components/Albums.svelte';
	import AlbumPage from './components/AlbumPage.svelte';
	import PhotoGrid from './components/PhotoGrid.svelte';
	import PinnedPhotos from './components/PinnedPhotos.svelte';
	import { PINNED } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	/** the opened album and where the album list was scrolled to */
	let opened = $state<{ id: string; scroll: number } | null>(null);
	let input = $state('');
	/** searched for on Enter: smart search is too slow to run on every key */
	let query = $state('');
	const searching = $derived(query.length >= 2);

	let scroller: HTMLElement;

	function open(id: string) {
		opened = { id, scroll: scroller.scrollTop };
		scroller.scrollTo({ top: 0 });
	}

	async function back() {
		const scroll = opened?.scroll ?? 0;
		opened = null;
		await tick();
		scroller.scrollTo({ top: scroll });
	}

	const search = $derived((page: number) =>
		searchPhotos({ connection: connection.id, query, page })
	);
</script>

<div bind:this={scroller} class="size-full scrollbar-thin overflow-y-auto">
	<div class="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-10 md:px-10 md:pt-10">
		<header class="flex flex-wrap items-center gap-3">
			<AppTitle onback={opened && !searching ? back : undefined}>
				<h1 class="text-3xl font-bold tracking-tight">{connection.name}</h1>
			</AppTitle>
			<SearchField
				class="ml-auto sm:w-80"
				placeholder="Search photos, e.g. beach at sunset"
				bind:value={input}
				onsubmit={(v: string) => (query = v.trim())}
				onclear={() => (query = '')}
			/>
		</header>

		<ViewState name={connection.name}>
			{#if searching}
				<h2 class="text-lg font-semibold">Photos matching “{query}”</h2>
				<PhotoGrid connection={connection.id} load={search} empty="Nothing found." />
			{:else if opened}
				{#key opened.id}
					{#if opened.id === PINNED}
						<PinnedPhotos {connection} />
					{:else}
						<AlbumPage {connection} id={opened.id} />
					{/if}
				{/key}
			{/if}
			<!-- stays mounted under an opened album, so back keeps the list -->
			<div class="grid gap-6" hidden={!!opened || searching}>
				<Albums {connection} onopen={open} />
			</div>
		</ViewState>
	</div>
</div>
