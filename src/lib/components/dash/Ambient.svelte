<!--
	The ambient screen, over everything but a ringing timer and the black screen (dialogs and popovers
	make way for it, see <Dialog>): a slideshow of the photos the
	connections offer (the pinned albums of Immich), the clock, and the
	glances of the connections. A tap on a glance does what it says (see <AmbientTap>); a tap
	elsewhere or a key closes it, onto what is behind it: the open app, or the home screen once the
	layout went back to it (setting `homeAfter`). Back closes it too.
-->
<script lang="ts">
	import { fade } from 'svelte/transition';
	import { clock } from '#lib/clock.svelte.js';
	import { ambient } from '#lib/ambient.svelte.js';
	import { screen } from '#lib/screen.svelte.js';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import Wallpapers from '#lib/services/wallpaper/Wallpapers.svelte';
	import Glances from '#lib/services/glance/Glances.svelte';

	let { connections }: { connections: ConnectionInfo[] } = $props();

	// popovers live in the browser's top layer, above any z-index
	$effect(() => {
		if (!ambient.open) return;
		for (const p of document.querySelectorAll<HTMLElement>(':popover-open')) p.hidePopover();
	});
</script>

<svelte:window
	onkeydown={() => {
		// while the screen is off, the key only turns it on (<ScreenOff>)
		if (ambient.open && !screen.off) void ambient.close();
	}}
/>

{#if ambient.open}
	<div
		class="fixed inset-0 z-[52] bg-black text-white select-none"
		transition:fade={{ duration: 600 }}
	>
		<Wallpapers {connections} class="absolute inset-0" />

		<button
			class="absolute inset-0 cursor-none"
			aria-label="Back to the home screen"
			onclick={() => void ambient.close()}
		></button>

		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 bg-linear-to-t from-black/70 via-black/30 to-transparent p-8 pt-40 md:p-12 md:pt-48"
		>
			<div class="min-w-0 drop-shadow-lg">
				<p class="text-7xl font-semibold tracking-tight tabular-nums md:text-9xl">{clock.time}</p>
				<p class="mt-1 text-xl text-white/85 md:text-2xl">{clock.date}</p>
			</div>
			<div class="flex shrink-0 flex-col items-end gap-4 drop-shadow-lg">
				<Glances {connections} />
			</div>
		</div>
	</div>
{/if}
