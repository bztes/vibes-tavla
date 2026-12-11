<!-- A station's logo, or a radio where it has none or it does not load. -->
<script lang="ts">
	import { Radio } from '@lucide/svelte';
	import { logoUrl, type Station } from '../types';

	interface Props {
		connection: string;
		station: Station;
		class?: string;
	}

	let { connection, station, class: className }: Props = $props();

	let failed = $state(false);
	const src = $derived(failed ? undefined : logoUrl(connection, station));
</script>

<span
	class={[
		'grid aspect-square place-items-center overflow-hidden bg-white text-neutral-400',
		className
	]}
>
	{#if src}
		<img
			{src}
			alt=""
			loading="lazy"
			class="size-full object-contain p-1"
			onerror={() => (failed = true)}
		/>
	{:else}
		<Radio class="size-1/2" />
	{/if}
</span>
