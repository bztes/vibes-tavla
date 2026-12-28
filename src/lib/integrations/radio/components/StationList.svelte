<!-- Stations to tune in to, each with its heart to keep it among the favourites. -->
<script lang="ts">
	import { AudioLines, Heart } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { player } from '../player.svelte';
	import { describe, type Station } from '../types';
	import StationLogo from './StationLogo.svelte';

	interface Props {
		connection: string;
		stations: Station[];
		/** the ids of the favourites */
		favourites: Set<string>;
		onfavourite: (station: Station, on: boolean) => void;
	}

	let { connection, stations, favourites, onfavourite }: Props = $props();
</script>

<ul class="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-2">
	{#each stations as s (s.id)}
		{const on = $derived(player.isOn(connection, s.id))}
		{const loved = $derived(favourites.has(s.id))}
		<li
			class={[
				'flex items-center gap-1 rounded-2xl bg-surface pr-1 transition-colors hover:bg-raised',
				on && 'ring-2 ring-primary'
			]}
		>
			<button
				class="flex min-w-0 flex-1 items-center gap-3 p-2 text-left"
				aria-label="Play {s.name}"
				onclick={() => player.play(connection, s)}
			>
				<StationLogo {connection} station={s} class="size-14 shrink-0 rounded-xl" />
				<span class="min-w-0">
					<span class="flex items-center gap-1.5 font-medium">
						{#if on && player.playing}<AudioLines class="size-4 shrink-0 text-primary" />{/if}
						<span class="truncate">{s.name}</span>
					</span>
					<span class="block truncate text-xs text-muted">{describe(s)}</span>
					{#if s.tags.length}
						<span class="block truncate text-xs text-muted">{s.tags.join(', ')}</span>
					{/if}
				</span>
			</button>
			<Button
				variant="ghost"
				size="icon"
				class={loved ? 'text-primary hover:text-primary' : undefined}
				aria-label={loved
					? `Remove ${s.name} from the favourites`
					: `Add ${s.name} to the favourites`}
				aria-pressed={loved}
				onclick={() => onfavourite(s, !loved)}
			>
				<Heart class={loved ? 'fill-current' : undefined} />
			</Button>
		</li>
	{/each}
</ul>
