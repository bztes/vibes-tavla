<!-- The countries of the directory; the pinned ones are offered under Popular on every tablet. -->
<script lang="ts">
	import { Pin } from '@lucide/svelte';
	import { getCountries } from '../radio.remote';
	import { tile } from '#lib/components/ui/tile.js';
	import { countryName } from '../types';

	interface Props {
		connection: string;
		/** the pinned countries */
		pinned: string[];
		/** filters the countries by name or code */
		query: string;
		onpin: (country: string, on: boolean) => void;
	}

	let { connection, pinned, query, onpin }: Props = $props();

	const countries = $derived(await getCountries(connection));

	const named = $derived(
		countries.map((c) => {
			const name = countryName(c.code);
			return { ...c, name, search: name.toLowerCase() };
		})
	);
	/** the pinned first, then by name; sorted once, not on every keystroke */
	const sorted = $derived.by(() => {
		const { compare } = new Intl.Collator();
		return named
			.map((c) => ({ ...c, pinned: pinned.includes(c.code) }))
			.sort((a, b) => Number(b.pinned) - Number(a.pinned) || compare(a.name, b.name));
	});
	const list = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return q ? sorted.filter((c) => c.search.includes(q) || c.code.toLowerCase() === q) : sorted;
	});
</script>

{#if list.length}
	<ul class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2">
		{#each list as c (c.code)}
			<li>
				<button
					class={tile({
						tone: c.pinned ? 'active' : 'surface',
						class: 'w-full flex-row items-center gap-3 p-3 md:p-3'
					})}
					aria-pressed={c.pinned}
					aria-label={c.pinned ? `Unpin ${c.name}` : `Pin ${c.name}`}
					onclick={() => onpin(c.code, !c.pinned)}
				>
					<span class="min-w-0 flex-1">
						<span class="block truncate font-medium">{c.name}</span>
						<span class="block text-xs text-muted">
							{c.stations.toLocaleString()} stations
						</span>
					</span>
					<Pin class={['size-5 shrink-0', c.pinned ? 'fill-current text-primary' : 'text-muted']} />
				</button>
			</li>
		{/each}
	</ul>
{:else}
	<p class="py-16 text-center text-muted">No country found for “{query.trim()}”.</p>
{/if}
