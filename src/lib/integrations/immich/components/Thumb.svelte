<script lang="ts">
	import { ImageOff } from '@lucide/svelte';
	import { photoUrl } from '../types';

	interface Props {
		connection: string;
		asset?: string;
		size?: 'thumb' | 'preview';
		class?: string;
	}

	let { connection, asset, size = 'thumb', class: className }: Props = $props();

	let failed = $state(false);
	const src = $derived(asset && !failed ? photoUrl(connection, asset, size) : undefined);
</script>

<span class={['grid place-items-center overflow-hidden bg-raised text-muted', className]}>
	{#if src}
		<img
			{src}
			alt=""
			loading="lazy"
			decoding="async"
			class="size-full object-cover"
			onerror={() => (failed = true)}
		/>
	{:else}
		<ImageOff class="size-1/4 max-w-8" />
	{/if}
</span>
