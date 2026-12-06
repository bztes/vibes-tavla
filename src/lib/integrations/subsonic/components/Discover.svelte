<script lang="ts">
	import { getMusicHome } from '../subsonic.remote';
	import Cover from './Cover.svelte';
	import AlbumCard from './AlbumCard.svelte';
	import type { Album } from '../types';

	interface Props {
		connection: string;
		onopen: (kind: 'album' | 'playlist', id: string) => void;
	}

	let { connection, onopen }: Props = $props();

	const data = $derived(await getMusicHome(connection));
	const shelves = $derived(
		[
			{ title: 'Recently played', albums: data.recent },
			{ title: 'Newest', albums: data.newest }
		].filter((s) => s.albums.length)
	);
</script>

{#snippet shelf(title: string, albums: Album[])}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">{title}</h2>
		<div class="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:-mx-10 md:px-10">
			{#each albums as a (a.id)}
				<AlbumCard
					{connection}
					album={a}
					class="w-36 shrink-0 snap-start md:w-44"
					onopen={(id: string) => onopen('album', id)}
				/>
			{/each}
		</div>
	</section>
{/snippet}

{#each shelves as s (s.title)}
	{@render shelf(s.title, s.albums)}
{/each}

{#if data.playlists.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">Playlists</h2>
		<div class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
			{#each data.playlists as p (p.id)}
				<button
					class="flex items-center gap-3 rounded-2xl bg-surface p-2 text-left transition-colors hover:bg-raised"
					onclick={() => onopen('playlist', p.id)}
				>
					<Cover {connection} cover={p.coverArt} size={120} class="size-14 shrink-0 rounded-xl" />
					<span class="min-w-0">
						<span class="block truncate font-medium">{p.name}</span>
						<span class="block text-xs text-muted">{p.songCount ?? 0} songs</span>
					</span>
				</button>
			{/each}
		</div>
	</section>
{/if}

{#if !shelves.length && !data.playlists.length}
	<p class="py-16 text-center text-muted">The library is empty.</p>
{/if}
