<!-- The player bar at the bottom of the music view. -->
<script lang="ts">
	import { ListMusic, Pause, Play, SkipBack, SkipForward } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { clock, player } from '../player.svelte';
	import Cover from './Cover.svelte';
	import CastButton from '#lib/services/cast/CastButton.svelte';
	import type { ConnectionInfo } from '#lib/integrations/types.js';

	interface Props {
		onqueue: () => void;
		/** opens the album of the song; only for songs from this view's server */
		onalbum?: (id: string) => void;
	}

	let { onqueue, onalbum }: Props = $props();

	const song = $derived(player.current!);
	const total = $derived(player.duration || song?.duration || 0);
	const fill = $derived(total ? (player.time / total) * 100 : 0);
</script>

<div
	class="border-t border-line bg-surface/90 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-xl md:px-10"
>
	<div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2">
		<button
			class="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left disabled:cursor-default"
			disabled={!onalbum || !song.albumId}
			aria-label="Open the album {song.album ?? ''}"
			onclick={() => song.albumId && onalbum?.(song.albumId)}
		>
			<Cover
				connection={player.connection ?? ''}
				cover={song.coverArt}
				size={120}
				class="size-14 shrink-0 rounded-xl"
			/>
			<span class="min-w-0">
				<span class="block truncate font-semibold">{song.title}</span>
				<span class="block truncate text-sm text-muted">
					{song.artist}{#if player.receiver}&ensp;·&ensp;<span class="text-primary">
							on {player.receiver.name}
						</span>{/if}
				</span>
			</span>
		</button>

		<div class="flex items-center gap-1">
			<Button variant="ghost" size="icon" aria-label="Previous" onclick={() => player.previous()}>
				<SkipBack />
			</Button>
			<Button
				variant="primary"
				size="icon-lg"
				aria-label={player.playing ? 'Pause' : 'Play'}
				onclick={() => player.toggle()}
			>
				{#if player.playing}<Pause />{:else}<Play />{/if}
			</Button>
			<Button
				variant="ghost"
				size="icon"
				aria-label="Next"
				disabled={player.index >= player.queue.length - 1}
				onclick={() => player.next()}
			>
				<SkipForward />
			</Button>
			<Button variant="ghost" size="icon" aria-label="Playing queue" onclick={onqueue}>
				<ListMusic />
			</Button>
			<CastButton
				target={player.receiver}
				onpick={(receiver: ConnectionInfo | null) => player.playOn(receiver)}
			/>
		</div>

		<div class="flex w-full items-center gap-3 text-xs text-muted tabular-nums md:w-auto md:flex-1">
			<span class="w-10 text-right">{clock(player.time)}</span>
			<input
				type="range"
				class="seek flex-1"
				style:--fill="{fill}%"
				min="0"
				max={total || 1}
				step="1"
				value={player.time}
				aria-label="Position"
				onchange={(e) => player.seek(Number(e.currentTarget.value))}
			/>
			<span class="w-10">{clock(total)}</span>
		</div>
	</div>
</div>

<style>
	.seek {
		appearance: none;
		height: 0.375rem;
		border-radius: 999px;
		background: linear-gradient(
			90deg,
			var(--color-primary) 0 var(--fill),
			var(--color-line) var(--fill) 100%
		);
		cursor: pointer;
	}
	.seek::-webkit-slider-thumb {
		appearance: none;
		width: 1rem;
		height: 1rem;
		border-radius: 999px;
		background: var(--color-primary);
	}
	.seek::-moz-range-thumb {
		width: 1rem;
		height: 1rem;
		border: 0;
		border-radius: 999px;
		background: var(--color-primary);
	}
</style>
