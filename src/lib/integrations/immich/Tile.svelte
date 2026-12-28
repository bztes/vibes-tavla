<!--
	Home screen: the pinned albums and photos as a small slideshow, and how many new photos were not looked at
	yet. Just the tile while nothing is pinned.
-->
<script lang="ts">
	import { liveFrame } from './frame.svelte';
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/services/tile/HomeTile.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Slideshow from '#lib/components/dash/Slideshow.svelte';
	import { count, hasPhotos, unseenPhotos } from './types';
	import { tilePhotos } from './ambient';

	let { connection }: { connection: ConnectionInfo } = $props();

	const query = liveFrame(() => connection.id);
	const frame = $derived(query.current);
	const fresh = $derived(frame ? unseenPhotos(frame).length : 0);
	const label = $derived.by(() => {
		const names = frame?.pins.map((p) => p.name) ?? [];
		const single = frame?.single.length;
		if (single) names.push(count(single, 'pinned photo', 'pinned photos'));
		return names.join(', ');
	});
	const photos = $derived(tilePhotos(connection));
</script>

{#if frame && hasPhotos(frame)}
	<HomeTile {connection}>
		{#snippet background()}
			<Slideshow {photos} seconds={15} class="absolute inset-0" />
		{/snippet}
		{#snippet badge()}
			{#if fresh}
				<Badge tone="solid">{fresh} new</Badge>
			{/if}
		{/snippet}
		<span class="truncate text-sm text-white/85">{label}</span>
	</HomeTile>
{:else}
	<HomeTile {connection}>
		<span class="text-sm text-muted">Nothing pinned</span>
	</HomeTile>
{/if}
