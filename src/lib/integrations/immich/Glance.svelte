<!--
	Ambient screen: the new photos of the pinned albums added since they were last seen,
	on any tablet. A tap opens the connection, which shows them. Nothing while there are none.
-->
<script lang="ts">
	import AmbientTap from '#lib/services/glance/AmbientTap.svelte';
	import { liveFrame } from './frame.svelte';
	import type { ConnectionInfo } from '../types';
	import { count, photoUrl, unseenPhotos } from './types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const query = liveFrame(() => connection.id);
	const frame = $derived(query.current);
	/** newest first */
	const unseen = $derived(frame ? unseenPhotos(frame) : []);
	const albums = $derived.by(() => {
		const pins = new Set(unseen.map((p) => p.pin));
		return (frame?.pins ?? []).filter((pin) => pins.has(pin.id));
	});
</script>

{#if unseen.length}
	<AmbientTap {connection} class="flex max-w-96 items-center gap-3">
		<span class="grid min-w-0">
			<span class="truncate font-semibold">{count(unseen.length, 'new photo', 'new photos')}</span>
			<span class="truncate text-sm text-white/80">
				{albums.length === 1 ? albums[0].name : `In ${count(albums.length, 'album', 'albums')}`}
			</span>
		</span>
		<span class="flex shrink-0">
			{#each unseen.slice(0, 3).toReversed() as p, i (p.id)}
				<img
					src={photoUrl(connection.id, p.id)}
					alt=""
					class={[
						'size-12 rounded-full object-cover shadow-lg ring-2 ring-white/90',
						i > 0 && '-ml-5'
					]}
				/>
			{/each}
		</span>
	</AmbientTap>
{/if}
