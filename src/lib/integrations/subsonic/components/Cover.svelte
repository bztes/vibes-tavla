<script lang="ts">
	import { Disc3 } from '@lucide/svelte';
	import { coverUrl } from '../types';

	interface Props {
		connection: string;
		cover?: string;
		size?: number;
		class?: string;
	}

	let { connection, cover, size = 300, class: className }: Props = $props();

	let failed = $state(false);
	const src = $derived(failed ? undefined : coverUrl(connection, cover, size));
</script>

<span
	class={['grid aspect-square place-items-center overflow-hidden bg-raised text-muted', className]}
>
	{#if src}
		<img
			{src}
			alt=""
			loading="lazy"
			class="size-full object-cover"
			onerror={() => (failed = true)}
		/>
	{:else}
		<Disc3 class="size-1/3" />
	{/if}
</span>
