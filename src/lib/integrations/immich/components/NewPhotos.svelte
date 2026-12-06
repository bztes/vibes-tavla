<!--
	The new photos of the pinned albums (the "new" of the home tile), newest first, in a row. A tap
	shows only them in the viewer, at the one tapped. Nothing while there are none.
-->
<script lang="ts">
	import { getFrame } from '../immich.remote';
	import type { ConnectionInfo } from '../../types';
	import { freshAlbums, freshPhotos } from '../types';
	import { viewer } from '../viewer.svelte';
	import Thumb from './Thumb.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const frame = $derived(getFrame(connection.id).current);
	const fresh = $derived(freshPhotos(frame?.photos ?? []));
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
					onclick={() =>
						frame &&
						viewer.show({ connection, albums: freshAlbums(frame), at: [p.id], seen: true })}
				>
					<Thumb connection={connection.id} asset={p.id} class="size-28 rounded-2xl md:size-32" />
				</button>
			{/each}
		</div>
	</section>
{/if}
