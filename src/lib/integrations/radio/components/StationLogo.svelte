<!-- A station's logo, or a radio where it has none and until it is loaded. -->
<script lang="ts">
	import { Radio } from '@lucide/svelte';
	import { loadLogo } from '../logos';
	import { logoUrl, type Station } from '../types';

	interface Props {
		connection: string;
		station: Station;
		class?: string;
	}

	let { connection, station, class: className }: Props = $props();

	const src = $derived(logoUrl(connection, station));
	let loaded = $state(false);
</script>

<span
	class={[
		'relative grid aspect-square place-items-center overflow-hidden bg-white text-neutral-400',
		className
	]}
>
	{#if src}
		<img
			{@attach loadLogo(src, (l) => (loaded = l))}
			alt=""
			class="absolute inset-0 size-full object-contain p-1"
		/>
	{/if}
	{#if !src || !loaded}
		<Radio class="size-1/2" />
	{/if}
</span>
