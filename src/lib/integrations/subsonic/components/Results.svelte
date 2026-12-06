<script lang="ts">
	import { searchMusic } from '../subsonic.remote';
	import { UserRound } from '@lucide/svelte';
	import Cover from './Cover.svelte';
	import AlbumGrid from './AlbumGrid.svelte';
	import SongList from './SongList.svelte';

	interface Props {
		connection: string;
		query: string;
		onopen: (kind: 'album' | 'artist', id: string) => void;
	}

	let { connection, query, onopen }: Props = $props();

	// wait until typing pauses
	let debounced = $state('');
	$effect(() => {
		const q = query.trim();
		const t = setTimeout(() => (debounced = q), 300);
		return () => clearTimeout(t);
	});

	const results = $derived(await searchMusic({ connection, query: debounced }));
</script>

{#if results.artists.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">Artists</h2>
		<div class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
			{#each results.artists as a (a.id)}
				<button
					class="flex items-center gap-3 rounded-2xl bg-surface p-2 text-left transition-colors hover:bg-raised"
					onclick={() => onopen('artist', a.id)}
				>
					{#if a.coverArt}
						<Cover
							{connection}
							cover={a.coverArt}
							size={120}
							class="size-12 shrink-0 rounded-full"
						/>
					{:else}
						<span
							class="grid size-12 shrink-0 place-items-center rounded-full bg-raised text-muted"
						>
							<UserRound class="size-5" />
						</span>
					{/if}
					<span class="min-w-0">
						<span class="block truncate font-medium">{a.name}</span>
						<span class="block text-xs text-muted">{a.albumCount ?? 0} albums</span>
					</span>
				</button>
			{/each}
		</div>
	</section>
{/if}

{#if results.albums.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">Albums</h2>
		<AlbumGrid {connection} albums={results.albums} onopen={(id: string) => onopen('album', id)} />
	</section>
{/if}

{#if results.songs.length}
	<section class="grid gap-2">
		<h2 class="text-lg font-semibold">Songs</h2>
		<SongList {connection} songs={results.songs} withAlbum />
	</section>
{/if}

{#if debounced.length >= 2 && !results.artists.length && !results.albums.length && !results.songs.length}
	<p class="py-16 text-center text-muted">Nothing found for “{debounced}”.</p>
{/if}
