<!-- The player bar at the bottom of the music view. -->
<script lang="ts">
	import {
		ListMusic,
		Pause,
		Play,
		SkipBack,
		SkipForward,
		Volume1,
		Volume2,
		VolumeX
	} from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { clock, player } from '../player.svelte';
	import Cover from './Cover.svelte';
	import OutputButton from '#lib/services/output/OutputButton.svelte';
	import type { OutputTarget } from '#lib/services/output/index.js';
	import { audio } from '#lib/audio/audio.svelte.js';

	interface Props {
		onqueue: () => void;
		/** opens the album of the song; only for songs from this view's server */
		onalbum?: (id: string) => void;
	}

	let { onqueue, onalbum }: Props = $props();

	const song = $derived(player.current!);
	const total = $derived(player.duration);
	const fill = $derived(total ? (player.time / total) * 100 : 0);

	const VolumeIcon = $derived(!audio.volume ? VolumeX : audio.volume < 50 ? Volume1 : Volume2);

	/** Opens the popover above its button, kept on the screen. */
	function placeVolume(e: ToggleEvent & { currentTarget: HTMLDivElement }) {
		const popover = e.currentTarget;
		const button = document.querySelector(`[popovertarget="${popover.id}"]`);
		if (e.newState !== 'open' || !button) return;
		const b = button.getBoundingClientRect();
		const width = popover.offsetWidth;
		const left = Math.min(
			Math.max(8, b.left + b.width / 2 - width / 2),
			window.innerWidth - width - 8
		);
		popover.style.left = `${left}px`;
		popover.style.bottom = `${window.innerHeight - b.top + 8}px`;
	}

	/** the volume before muting, to go back to */
	let unmuted = 50;
	function toggleMute() {
		if (audio.volume) {
			unmuted = audio.volume;
			audio.setVolume(0);
		} else audio.setVolume(unmuted);
	}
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
					{song.artist}{#if audio.output}&ensp;·&ensp;<span class="text-primary">
							on {audio.output.name}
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
			<OutputButton
				kind="audio"
				target={audio.output}
				onpick={(target: OutputTarget | null) => audio.playOn(target)}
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
			{#if audio.volume !== undefined}
				<Button variant="ghost" size="icon" aria-label="Volume" popovertarget="music-volume">
					<VolumeIcon />
				</Button>
			{/if}
		</div>
	</div>
</div>

{#if audio.volume !== undefined}
	<div
		id="music-volume"
		popover
		class="volume m-0 rounded-2xl border border-line bg-surface p-2 shadow-xl"
		ontoggle={placeVolume}
	>
		<div class="flex items-center gap-2">
			<Button
				variant="ghost"
				size="icon"
				aria-label={audio.volume ? 'Mute' : 'Unmute'}
				onclick={toggleMute}
			>
				<VolumeIcon />
			</Button>
			<input
				type="range"
				class="seek w-44"
				style:--fill="{audio.volume}%"
				min="0"
				max="100"
				step="1"
				value={audio.volume}
				aria-label="Volume"
				oninput={(e) => audio.setVolume(Number(e.currentTarget.value), false)}
				onchange={(e) => audio.setVolume(Number(e.currentTarget.value))}
			/>
			<span class="w-10 text-right text-sm text-muted tabular-nums">{audio.volume} %</span>
		</div>
	</div>
{/if}

<style>
	.volume {
		position: fixed;
		inset: auto;
	}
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
