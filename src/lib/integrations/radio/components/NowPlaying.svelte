<!-- The player bar at the bottom of the radio view. -->
<script lang="ts">
	import {
		Heart,
		LoaderCircle,
		Pause,
		Play,
		Square,
		Volume1,
		Volume2,
		VolumeX
	} from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Slider from '#lib/components/ui/Slider.svelte';
	import OutputButton from '#lib/services/output/OutputButton.svelte';
	import type { OutputTarget } from '#lib/services/output/index.js';
	import { audio } from '#lib/audio/audio.svelte.js';
	import { player } from '../player.svelte';
	import { describe, type Station } from '../types';
	import StationLogo from './StationLogo.svelte';

	interface Props {
		/** whether the station is a favourite of this view's connection; undefined: of another */
		loved: boolean | undefined;
		onfavourite: (station: Station, on: boolean) => void;
	}

	let { loved, onfavourite }: Props = $props();

	const station = $derived(player.station!);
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
</script>

<div
	class="border-t border-line bg-surface/90 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] backdrop-blur-xl md:px-10"
>
	<div class="mx-auto flex max-w-6xl items-center gap-4">
		<div class="flex min-w-0 flex-1 items-center gap-3">
			<StationLogo
				connection={player.connection ?? ''}
				{station}
				class="size-14 shrink-0 rounded-xl"
			/>
			<span class="min-w-0">
				<span class="block truncate font-semibold">{station.name}</span>
				<span class="block truncate text-sm text-muted">
					{#if player.loading}Tuning in…{:else}{describe(
							station
						)}{/if}{#if audio.output}&ensp;·&ensp;<span class="text-primary">
							on {audio.output.name}
						</span>{/if}
				</span>
			</span>
		</div>

		<div class="flex items-center gap-1">
			{#if loved !== undefined}
				<Button
					variant="ghost"
					size="icon"
					class={loved ? 'text-primary hover:text-primary' : undefined}
					aria-label={loved ? 'Remove from the favourites' : 'Add to the favourites'}
					aria-pressed={loved}
					onclick={() => onfavourite(station, !loved)}
				>
					<Heart class={loved ? 'fill-current' : undefined} />
				</Button>
			{/if}
			<Button
				variant="primary"
				size="icon-lg"
				aria-label={player.playing ? 'Pause' : 'Play'}
				onclick={() => player.toggle()}
			>
				{#if player.playing && player.loading}<LoaderCircle class="animate-spin" />
				{:else if player.playing}<Pause />{:else}<Play />{/if}
			</Button>
			<Button variant="ghost" size="icon" aria-label="Stop" onclick={() => player.stop()}>
				<Square />
			</Button>
			<OutputButton
				kind="audio"
				target={audio.output}
				onpick={(target: OutputTarget | null) => audio.playOn(target)}
			/>
			{#if audio.volume !== undefined}
				<Button variant="ghost" size="icon" aria-label="Volume" popovertarget="radio-volume">
					<VolumeIcon />
				</Button>
			{/if}
		</div>
	</div>
</div>

{#if audio.volume !== undefined}
	<div
		id="radio-volume"
		popover
		class="volume m-0 w-64 rounded-2xl border border-line bg-surface p-3 shadow-xl"
		ontoggle={placeVolume}
	>
		<Slider
			label="Volume"
			value={audio.volume}
			format={(v: number) => `${v} %`}
			onchange={(v: number) => audio.setVolume(v)}
		/>
	</div>
{/if}

<style>
	.volume {
		position: fixed;
		inset: auto;
	}
</style>
