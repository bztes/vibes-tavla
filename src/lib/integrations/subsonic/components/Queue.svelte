<!-- What the player plays: the current song and what comes before and after it. -->
<script lang="ts">
	import { AudioLines, X } from '@lucide/svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { clock, player } from '../player.svelte';
	import Cover from './Cover.svelte';

	let { open = $bindable() }: { open: boolean } = $props();

	const left = $derived(player.queue.length - player.index - 1);

	/** opens at the song that plays, not at the top of a long queue */
	function current(node: HTMLElement) {
		requestAnimationFrame(() => node.scrollIntoView({ block: 'center' }));
	}
</script>

<Dialog
	bind:open
	title="Playing queue"
	description="{player.queue.length} {player.queue.length === 1
		? 'song'
		: 'songs'} · {left} still to come"
	size="lg"
>
	<ol class="-mx-3 grid grid-cols-1">
		{#each player.queue as s, i (`${i}:${s.id}`)}
			{const playing = $derived(i === player.index)}
			<li class={['group flex items-center gap-1 rounded-2xl', playing && 'bg-raised']}>
				<button
					{@attach (node: HTMLElement) => {
						if (playing) current(node);
					}}
					class={[
						'flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors',
						!playing && 'hover:bg-raised',
						i < player.index && 'opacity-60'
					]}
					onclick={() => player.go(i)}
				>
					<Cover
						connection={player.connection ?? ''}
						cover={s.coverArt}
						size={120}
						class="size-11 shrink-0 rounded-xl"
					/>
					<span class="min-w-0 flex-1">
						<span class={['block truncate font-medium', playing && 'text-primary']}>{s.title}</span>
						<span class="block truncate text-xs text-muted">
							{[s.artist, s.album].filter(Boolean).join(' · ')}
						</span>
					</span>
					{#if playing}
						<AudioLines class="size-4 shrink-0 text-primary" />
					{:else}
						<span class="shrink-0 text-sm text-muted tabular-nums">{clock(s.duration)}</span>
					{/if}
				</button>
				{#if !playing}
					<Button
						variant="ghost"
						size="icon-sm"
						class="mr-1"
						aria-label="Remove {s.title} from the queue"
						onclick={() => player.remove(i)}
					>
						<X />
					</Button>
				{:else}
					<span class="w-9"></span>
				{/if}
			</li>
		{/each}
	</ol>
</Dialog>
