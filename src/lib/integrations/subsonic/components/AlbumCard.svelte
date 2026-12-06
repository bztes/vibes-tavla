<script lang="ts">
	import Cover from './Cover.svelte';
	import type { Album } from '../types';

	interface Props {
		connection: string;
		album: Album;
		/** what to show below the name; the artist by default */
		detail?: string;
		class?: string;
		onopen: (id: string) => void;
	}

	let { connection, album, detail, class: className, onopen }: Props = $props();
</script>

<button
	class={['grid gap-2 text-left transition-transform active:scale-[0.97]', className]}
	onclick={() => onopen(album.id)}
>
	<Cover {connection} cover={album.coverArt} class="rounded-2xl" />
	<span class="min-w-0">
		<span class="block truncate text-sm font-semibold">{album.name}</span>
		<span class="block truncate text-xs text-muted">{detail ?? album.artist}</span>
	</span>
</button>
