<!-- Every artist, A–Z, with a letter bar to jump. -->
<script lang="ts">
	import { UserRound } from '@lucide/svelte';
	import { getArtists } from '../subsonic.remote';
	import Cover from './Cover.svelte';

	interface Props {
		connection: string;
		onopen: (id: string) => void;
	}

	let { connection, onopen }: Props = $props();

	const groups = $derived((await getArtists(connection)).filter((g) => g.artists.length));
	const total = $derived(groups.reduce((n, g) => n + g.artists.length, 0));

	const anchors: Record<string, HTMLElement> = $state({});
</script>

<div class="flex flex-wrap items-baseline gap-3">
	<h2 class="mr-auto text-lg font-semibold">All artists</h2>
	<span class="text-sm text-muted">{total} artists</span>
</div>

{#if groups.length}
	<nav
		class="sticky top-0 z-10 -mx-4 scrollbar-none flex justify-between overflow-x-auto bg-bg/85 px-4 py-2 backdrop-blur-xl md:-mx-10 md:px-10"
		aria-label="Jump to letter"
	>
		{#each groups as g (g.letter)}
			<button
				class="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-fg"
				onclick={() => anchors[g.letter]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
			>
				{g.letter}
			</button>
		{/each}
	</nav>

	{#each groups as g (g.letter)}
		<section class="grid scroll-mt-16 gap-2" bind:this={anchors[g.letter]}>
			<h3 class="text-2xl font-bold text-muted">{g.letter}</h3>
			<div class="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2">
				{#each g.artists as a (a.id)}
					<button
						class="flex items-center gap-3 rounded-2xl bg-surface p-2 text-left transition-colors hover:bg-raised"
						onclick={() => onopen(a.id)}
					>
						{#if a.coverArt}
							<Cover
								{connection}
								cover={a.coverArt}
								size={120}
								class="size-12 shrink-0 rounded-full"
							/>
						{:else}
							<span
								class="grid size-12 shrink-0 place-items-center rounded-full bg-raised text-muted"
							>
								<UserRound class="size-5" />
							</span>
						{/if}
						<span class="min-w-0">
							<span class="block truncate font-medium">{a.name}</span>
							<span class="block text-xs text-muted">
								{a.albumCount ?? 0}
								{a.albumCount === 1 ? 'album' : 'albums'}
							</span>
						</span>
					</button>
				{/each}
			</div>
		</section>
	{/each}
{:else}
	<p class="py-16 text-center text-muted">No artists yet.</p>
{/if}
