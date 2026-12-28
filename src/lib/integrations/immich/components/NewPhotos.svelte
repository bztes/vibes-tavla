<!--
	The new photos of the pinned albums (the "new" of the home tile), newest first, in a row. A tap
	shows only them full screen, album after album, at the one tapped. Shown, they are seen, on all
	tablets. Nothing while there are none.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { closeLayer, layers, openLayer } from '#lib/layers.svelte.js';
	import { getAlbumAssets, markPhotosSeen } from '../immich.remote';
	import { liveFrame } from '../frame.svelte';
	import type { ConnectionInfo } from '../../types';
	import { freshAlbums, freshPhotos, unseenPhotos, type Frame } from '../types';
	import FullscreenBoundary from './FullscreenBoundary.svelte';
	import Lightbox from './Lightbox.svelte';
	import Thumb from './Thumb.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const query = liveFrame(() => connection.id);
	const frame = $derived(query.current);
	const fresh = $derived(freshPhotos(frame?.photos ?? []));

	// full screen is a layer: back closes it
	const key = $props.id();
	const viewing = $derived(
		layers<{ key: string; at: string }>('photo').findLast((v) => v.key === key)
	);
	const close = () => closeLayer('photo', (v) => (v as { key?: string }).key === key);
	/** the photo shown full screen, once gone through; at the one tapped before */
	let current = $state<string>();

	/** the new photos, each with the name of its album; one removed from the album since is gone */
	async function load(frame: Frame) {
		const albums = await Promise.all(
			freshAlbums(frame).map(async (a) => {
				const all = await getAlbumAssets({ connection: connection.id, album: a.album });
				const only = new Set(a.only);
				return all.filter((p) => only.has(p.id)).map((p) => ({ ...p, album: a.name }));
			})
		);
		return albums.flat();
	}

	$effect(() => {
		if (!frame || !unseenPhotos(frame).length) return;
		const { id } = connection;
		// untracked: a command reads and changes its own count of pending calls, which would run this again
		untrack(() => void markPhotosSeen(id).catch(() => {}));
	});
</script>

{#if fresh.length}
	<section class="grid gap-3">
		<h2 class="text-lg font-semibold">
			New photos <span class="font-normal text-muted">{fresh.length}</span>
		</h2>
		<div class="-mx-4 flex scrollbar-thin gap-3 overflow-x-auto px-4 pb-1 md:-mx-10 md:px-10">
			{#each fresh as p (p.id)}
				<button
					class="shrink-0 transition-transform active:scale-[0.97]"
					aria-label="Show new photo"
					onclick={() => {
						current = undefined;
						void openLayer('photo', { key, at: p.id });
					}}
				>
					<Thumb connection={connection.id} asset={p.id} class="size-28 rounded-2xl md:size-32" />
				</button>
			{/each}
		</div>
	</section>
{/if}

{#if viewing && frame}
	{#key viewing}
		<FullscreenBoundary onclose={close}>
			{const photos = $derived(await load(frame))}
			{const index = $derived(
				Math.max(
					0,
					photos.findIndex((p) => p.id === (current ?? viewing.at))
				)
			)}
			{#if photos.length}
				<Lightbox
					connection={connection.id}
					{photos}
					album={photos[index].album}
					bind:index={() => index, (i: number) => (current = photos[i]?.id)}
					onclose={close}
				/>
			{:else}
				<button
					class="fixed inset-0 z-[45] grid place-items-center bg-black text-white/70"
					onclick={close}
				>
					The photos are no longer there.
				</button>
			{/if}
		</FullscreenBoundary>
	{/key}
{/if}
