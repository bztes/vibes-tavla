<!-- The new photos, then all photos and the albums, the pinned ones first. -->
<script lang="ts">
	import { getPhotoAlbum, getPhotoAlbums } from '../immich.remote';
	import { liveFrame } from '../frame.svelte';
	import type { ConnectionInfo } from '../../types';
	import { ALL_PHOTOS, PINNED, count, type PhotoAlbum } from '../types';
	import Thumb from './Thumb.svelte';
	import NewPhotos from './NewPhotos.svelte';
	import PinBadge from './PinBadge.svelte';

	interface Props {
		connection: ConnectionInfo;
		/** with an album's id, or `ALL_PHOTOS` or `PINNED` */
		onopen: (id: string) => void;
	}

	let { connection, onopen }: Props = $props();

	const [inAlbums, allPhotos] = $derived(
		await Promise.all([
			getPhotoAlbums(connection.id),
			getPhotoAlbum({ connection: connection.id, album: ALL_PHOTOS })
		])
	);
	const pins = liveFrame(() => connection.id);
	const pinnedIds = $derived(new Set(pins.current?.pins.map((p) => p.album)));
	// without a cover there are none
	const albums = $derived(
		allPhotos.thumbnail || pinnedIds.has(ALL_PHOTOS) ? [allPhotos, ...inAlbums] : inAlbums
	);
	const single = $derived(pins.current?.single ?? []);
	const pinned = $derived.by(() => {
		const list = albums.filter((a) => pinnedIds.has(a.id));
		if (single.length)
			list.unshift({
				id: PINNED,
				name: 'Pinned photos',
				assetCount: single.length,
				thumbnail: single[0].id,
				shared: false
			});
		return list;
	});
	const others = $derived(albums.filter((a) => !pinnedIds.has(a.id)));

	const details = (a: PhotoAlbum) =>
		[
			a.assetCount === undefined ? '' : count(a.assetCount, 'item', 'items'),
			a.shared && a.owner ? a.owner : ''
		]
			.filter(Boolean)
			.join(' · ');
</script>

{#snippet grid(list: PhotoAlbum[], isPinned: boolean)}
	<div
		class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4 md:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]"
	>
		{#each list as a (a.id)}
			{const detail = $derived(details(a))}
			<button
				class="grid content-start gap-2 text-left transition-transform active:scale-[0.97]"
				onclick={() => onopen(a.id)}
			>
				<span class="relative">
					<Thumb connection={connection.id} asset={a.thumbnail} class="aspect-square rounded-2xl" />
					{#if isPinned}<PinBadge class="top-2 right-2 size-7" />{/if}
				</span>
				<span class="min-w-0">
					<span class="block truncate text-sm font-semibold">{a.name}</span>
					{#if detail}<span class="block truncate text-xs text-muted">{detail}</span>{/if}
				</span>
			</button>
		{/each}
	</div>
{/snippet}

<NewPhotos {connection} />

{#if pinned.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">On the picture frame</h2>
		{@render grid(pinned, true)}
	</section>
{/if}

<section class="grid gap-3">
	{#if pinned.length}<h2 class="text-lg font-semibold">Albums</h2>{/if}
	{#if others.length}
		{@render grid(others, false)}
	{:else if !albums.length}
		<p class="py-16 text-center text-muted">No albums yet. Create one in Immich.</p>
	{/if}
</section>

{#if !pinned.length && albums.length}
	<p class="text-center text-sm text-muted">
		Pin an album, or a photo opened full screen, to show it as a picture frame on the home screen.
	</p>
{/if}
