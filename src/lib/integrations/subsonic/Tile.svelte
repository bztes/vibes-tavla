<!-- Home screen: the song this server plays, on its cover. -->
<script lang="ts">
	import type { ConnectionInfo } from '../types';
	import HomeTile from '#lib/components/dash/HomeTile.svelte';
	import { player } from './player.svelte';
	import Cover from './components/Cover.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const song = $derived(player.connection === connection.id ? player.current : undefined);
	const total = $derived(player.duration || song?.duration || 0);
	const fill = $derived(total ? Math.min(100, (player.time / total) * 100) : 0);
</script>

{#if song}
	<HomeTile {connection}>
		{#snippet background()}
			<Cover connection={connection.id} cover={song.coverArt} size={600} class="size-full" />
			<span class="absolute inset-x-0 bottom-0 z-10 h-1 bg-white/25" aria-hidden="true">
				<span class="block h-full bg-primary" style:width="{fill}%"></span>
			</span>
		{/snippet}
		<span class="text-xs font-semibold tracking-wider text-white/75 uppercase">
			{player.playing ? 'Now playing' : 'Paused'}
		</span>
		<span class="truncate text-lg font-semibold">{song.title}</span>
		<span class="truncate text-sm text-white/80">{song.artist}</span>
	</HomeTile>
{:else}
	<HomeTile {connection}>
		<span class="text-sm text-muted">Nothing playing</span>
	</HomeTile>
{/if}
