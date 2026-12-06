<!--
	Photos full screen in the <Lightbox>: whole albums or only some of their photos, album after
	album, opened at the first of `at`. Showing the new photos marks them seen, on all tablets.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { getAlbumAssets, markPhotosSeen } from '../immich.remote';
	import { viewer, type ViewerRequest } from '../viewer.svelte';
	import Lightbox from './Lightbox.svelte';

	let { request }: { request: ViewerRequest } = $props();

	/** each with the name of its album */
	const photos = $derived(
		(
			await Promise.all(
				request.albums.map(async (a) => {
					const all = await getAlbumAssets({ connection: request.connection.id, album: a.album });
					const only = a.only && new Set(a.only);
					// a photo removed from the album since is gone
					return (only ? all.filter((p) => only.has(p.id)) : all).map((p) => ({
						...p,
						album: a.name
					}));
				})
			)
		).flat()
	);

	onMount(() => {
		if (request.seen) void markPhotosSeen(request.connection.id).catch(() => {});
	});

	const at = $derived(new Set(request.at));
	// overridden by the Lightbox while going through the photos
	let index = $derived(
		Math.max(
			0,
			photos.findIndex((p) => at.has(p.id))
		)
	);
</script>

{#if photos.length}
	<Lightbox
		connection={request.connection.id}
		{photos}
		album={photos[index]?.album}
		bind:index
		onclose={() => viewer.close()}
	/>
{:else}
	<button
		class="fixed inset-0 z-[45] grid place-items-center bg-black text-white/70"
		onclick={() => viewer.close()}
	>
		The photos are no longer there.
	</button>
{/if}
