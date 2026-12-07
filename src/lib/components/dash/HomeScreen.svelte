<!--
	The home screen: clock, buttons for the ambient screen and settings, and one tile per
	connection, all the same size. Every app opens from here; the browser's (or Android's) back
	goes back here.
-->
<script lang="ts">
	import { clock } from '#lib/clock.svelte.js';
	import { Blocks, EyeOff, Images, SlidersVertical } from '@lucide/svelte';
	import { hasConnections } from '#lib/remote/connections.remote.js';
	import { ambient } from '#lib/ambient.svelte.js';
	import { setShown } from '#lib/shown.svelte.js';
	import { resolve } from '$app/paths';
	import AppTile from '#lib/services/tile/AppTile.svelte';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';

	let { connections }: { connections: ConnectionInfo[] } = $props();

	// behind the ambient screen the tiles wait
	setShown(() => !ambient.open);
</script>

<div class="absolute inset-0 scrollbar-thin overflow-y-auto px-4 pt-6 pb-10 md:px-10 md:py-8">
	<header class="mb-6 flex items-start justify-between gap-4 md:mb-8">
		<div class="min-w-0 px-1">
			<p class="text-6xl font-semibold tracking-tight tabular-nums md:text-8xl">{clock.time}</p>
			<p class="mt-1 truncate text-lg text-muted md:text-xl">{clock.date}</p>
		</div>
		<div class="flex shrink-0 gap-1">
			<Button
				variant="ghost"
				size="icon-lg"
				aria-label="Show the ambient screen"
				class="text-muted"
				onclick={() => ambient.show()}
			>
				<Images />
			</Button>
			<Button
				variant="ghost"
				size="icon-lg"
				href={resolve('/(dash)/settings')}
				aria-label="Settings"
				class="text-muted"
			>
				<SlidersVertical />
			</Button>
		</div>
	</header>

	{#if connections.length}
		<div class="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3 md:gap-4">
			{#each connections as i (i.id)}
				<AppTile connection={i} />
			{/each}
		</div>
	{:else if await hasConnections()}
		<div class="grid h-80 place-items-center">
			<EmptyState icon={EyeOff} title="Nothing shown here">
				<Button variant="primary" href={resolve('/(dash)/settings/connections')}>
					Choose connections
				</Button>
			</EmptyState>
		</div>
	{:else}
		<div class="grid h-80 place-items-center">
			<EmptyState
				icon={Blocks}
				title="Nothing connected yet"
				description="Connect your smart home hub or music server in the settings."
			>
				<Button variant="primary" href={resolve('/(dash)/settings/connections')}>
					Add a connection
				</Button>
			</EmptyState>
		</div>
	{/if}
</div>
