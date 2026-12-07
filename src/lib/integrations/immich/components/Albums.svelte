<!-- The new photos, then all albums, the pinned ones first. -->
<script lang="ts">
	import { Pin } from '@lucide/svelte';
	import { getPhotoAlbums } from '../immich.remote';
	import { liveFrame } from '../frame.svelte';
	import type { ConnectionInfo } from '../../types';
	import type { PhotoAlbum } from '../types';
	import Thumb from './Thumb.svelte';
	import NewPhotos from './NewPhotos.svelte';

	interface Props {
		connection: ConnectionInfo;
		onopen: (id: string) => void;
	}

	let { connection, onopen }: Props = $props();

	const albums = $derived(await getPhotoAlbums(connection.id));
	const pins = liveFrame(() => connection.id);
	const pinnedIds = $derived(new Set(pins.current?.pins.map((p) => p.album)));
	const pinned = $derived(albums.filter((a) => pinnedIds.has(a.id)));
	const others = $derived(albums.filter((a) => !pinnedIds.has(a.id)));
</script>

{#snippet card(a: PhotoAlbum)}
	<button
		class="grid gap-2 text-left transition-transform active:scale-[0.97]"
		onclick={() => onopen(a.id)}
	>
		<span class="relative">
			<Thumb connection={connection.id} asset={a.thumbnail} class="aspect-square rounded-2xl" />
			{#if pinnedIds.has(a.id)}
				<span
					class="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-primary text-primary-foreground"
				>
					<Pin class="size-3.5" />
				</span>
			{/if}
		</span>
		<span class="min-w-0">
			<span class="block truncate text-sm font-semibold">{a.name}</span>
			<span class="block truncate text-xs text-muted">
				{a.assetCount} items{a.owner && a.shared ? ` · ${a.owner}` : ''}
			</span>
		</span>
	</button>
{/snippet}

{#snippet grid(list: PhotoAlbum[])}
	<div
		class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4 md:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]"
	>
		{#each list as a (a.id)}
			{@render card(a)}
		{/each}
	</div>
{/snippet}

<NewPhotos {connection} />

{#if pinned.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">On the picture frame</h2>
		{@render grid(pinned)}
	</section>
{/if}

<section class="grid gap-3">
	{#if pinned.length}<h2 class="text-lg font-semibold">Albums</h2>{/if}
	{#if others.length}
		{@render grid(others)}
	{:else if !pinned.length}
		<p class="py-16 text-center text-muted">No albums yet. Create one in Immich.</p>
	{/if}
</section>

{#if !pinned.length && albums.length}
	<p class="text-center text-sm text-muted">
		Open an album and pin it to show it as a picture frame on the home screen.
	</p>
{/if}
