<!-- Photos loaded page by page while scrolling; a tap opens them full screen. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { LoaderCircle, Play, Star } from '@lucide/svelte';
	import { closeLayer, layers, openLayer } from '#lib/layers.svelte.js';
	import { Pager } from '#lib/pager.svelte.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { liveFrame } from '../frame.svelte';
	import Lightbox from './Lightbox.svelte';
	import PinBadge from './PinBadge.svelte';
	import Thumb from './Thumb.svelte';
	import type { Photo, PhotoPage } from '../types';

	interface Props {
		connection: string;
		/** a new function starts over */
		load: (page: number) => Promise<PhotoPage>;
		empty?: string;
		/** the album's name, shown full screen */
		album?: string;
	}

	let { connection, load, album, empty = 'No photos here.' }: Props = $props();

	const frame = liveFrame(() => connection);
	const pinned = $derived(new Set(frame.current?.single.map((p) => p.id)));

	const photos = new Pager<Photo, number>('1200px');
	// full screen is a layer: back closes it
	const key = $props.id();
	const viewing = $derived(layers('photo').includes(key));
	let index = $state(0);

	$effect(() => {
		const l = load;
		untrack(() =>
			photos.reset(1, async (n) => {
				const page = await l(n);
				return { items: page.items, next: page.items.length ? page.next : null };
			})
		);
	});

	const duration = (d?: string) => d?.replace(/^0:/, '').replace(/\.\d+$/, '');
</script>

<div
	class="grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-1 md:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]"
>
	{#each photos.items as p, i (p.id)}
		<button
			class="relative aspect-square overflow-hidden rounded-xl transition-transform active:scale-[0.97]"
			aria-label={p.name ?? 'Photo'}
			onclick={() => {
				index = i;
				void openLayer('photo', key);
			}}
		>
			<Thumb {connection} asset={p.id} class="size-full" />
			{#if p.video}
				<span
					class="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded-full bg-black/50 px-1.5 py-0.5 text-[0.65rem] font-medium text-white tabular-nums"
				>
					<Play class="size-3 fill-current" />{duration(p.duration)}
				</span>
			{/if}
			{#if p.favorite}
				<Star class="absolute top-1.5 left-1.5 size-4 fill-white text-white drop-shadow" />
			{/if}
			{#if pinned.has(p.id)}
				<PinBadge class="top-1.5 right-1.5 size-6" />
			{/if}
		</button>
	{/each}
</div>

<div {@attach photos.sentinel} class="grid place-items-center py-6 text-sm text-muted">
	{#if photos.failure}
		<div class="grid justify-items-center gap-3">
			<p>Could not load more photos: {photos.failure}</p>
			<Button onclick={photos.more}>Try again</Button>
		</div>
	{:else if photos.loading}
		<LoaderCircle class="size-5 animate-spin" />
	{:else if photos.done && !photos.items.length}
		<p class="py-10">{empty}</p>
	{/if}
</div>

{#if viewing}
	<Lightbox
		{connection}
		photos={photos.items}
		{album}
		bind:index
		onclose={() => closeLayer('photo', (v) => v === key)}
		onnearend={() => void photos.more()}
	/>
{/if}
