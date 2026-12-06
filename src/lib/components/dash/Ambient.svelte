<!--
	The ambient screen, over everything but the black screen: a slideshow of the photos the
	connections offer (the pinned albums of Immich), the clock, and the
	glances of the connections. A tap on a glance does what it says (see <AmbientTap>); a tap
	elsewhere or a key closes it, onto the home screen (the layout puts it behind the ambient screen
	a few seconds after it opened).
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { clock } from '#lib/clock.svelte.js';
	import { ambient } from '#lib/ambient.svelte.js';
	import { screen } from '#lib/screen.svelte.js';
	import { partsOf } from '#lib/integrations/registry.js';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import Slideshow from './Slideshow.svelte';

	let { connections }: { connections: ConnectionInfo[] } = $props();

	/** while it is open, the photo list is asked for again this often */
	const RELOAD_MS = 5 * 60_000;

	let photos = $state<string[]>([]);

	// asks the connections for their photos when it opens, and again now and then
	$effect(() => {
		if (!ambient.open) return;
		const list = connections;
		let gone = false;
		const photosOf = async (connection: ConnectionInfo) => {
			try {
				return (await partsOf(connection.integration)?.ambientPhotos?.(connection)) ?? [];
			} catch {
				return []; // away for a moment: the next load catches up
			}
		};
		const load = async () => {
			const lists = await Promise.all(list.map(photosOf));
			if (!gone) photos = lists.flat();
		};
		void untrack(load);
		const id = setInterval(() => void load(), RELOAD_MS);
		return () => {
			gone = true;
			clearInterval(id);
		};
	});
	const glances = $derived(
		connections.flatMap((connection) => {
			const Glance = partsOf(connection.integration)?.Glance;
			return Glance ? [{ connection, Glance }] : [];
		})
	);
</script>

<svelte:window
	onkeydown={() => {
		// while the screen is off, the key only turns it on (<ScreenOff>)
		if (ambient.open && !screen.off) ambient.close();
	}}
/>

{#if ambient.open}
	<div
		class="fixed inset-0 z-44 bg-black text-white select-none"
		transition:fade={{ duration: 600 }}
	>
		{#if photos.length}
			<Slideshow {photos} seconds={30} class="absolute inset-0" />
		{/if}

		<button
			class="absolute inset-0 cursor-none"
			aria-label="Back to the home screen"
			onclick={() => ambient.close()}
		></button>

		<div
			class="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 bg-linear-to-t from-black/70 via-black/30 to-transparent p-8 pt-40 md:p-12 md:pt-48"
		>
			<div class="min-w-0 drop-shadow-lg">
				<p class="text-7xl font-semibold tracking-tight tabular-nums md:text-9xl">{clock.time}</p>
				<p class="mt-1 text-xl text-white/85 md:text-2xl">{clock.date}</p>
			</div>
			<div class="flex shrink-0 flex-col items-end gap-4 drop-shadow-lg">
				{#each glances as { connection, Glance } (connection.id)}
					<svelte:boundary><Glance {connection} />{#snippet failed()}{/snippet}</svelte:boundary>
				{/each}
			</div>
		</div>
	</div>
{/if}
