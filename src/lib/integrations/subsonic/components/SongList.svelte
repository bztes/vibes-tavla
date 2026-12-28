<script lang="ts">
	import { AudioLines } from '@lucide/svelte';
	import { clock, player } from '../player.svelte';
	import type { Song } from '../types';

	interface Props {
		connection: string;
		songs: Song[];
		/** show the album next to the artist (search, playlists) */
		withAlbum?: boolean;
	}

	let { connection, songs, withAlbum = false }: Props = $props();

	const isCurrent = (s: Song) => player.connection === connection && player.current?.id === s.id;
</script>

<ol class="grid">
	{#each songs as s, i (`${i}:${s.id}`)}
		{const current = $derived(isCurrent(s))}
		<li>
			<button
				class={[
					'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-surface',
					current && 'bg-surface'
				]}
				onclick={() => player.play(connection, songs, i)}
			>
				<span class="w-6 shrink-0 text-right text-sm text-muted tabular-nums">
					{#if current}<AudioLines class="ml-auto size-4 text-primary" />{:else}{withAlbum
							? i + 1
							: (s.track ?? i + 1)}{/if}
				</span>
				<span class="min-w-0 flex-1">
					<span class={['block truncate font-medium', current && 'text-primary']}>{s.title}</span>
					<span class="block truncate text-xs text-muted">
						{s.artist}{withAlbum && s.album ? ` · ${s.album}` : ''}
					</span>
				</span>
				<span class="shrink-0 text-sm text-muted tabular-nums">{clock(s.duration)}</span>
			</button>
		</li>
	{/each}
</ol>
