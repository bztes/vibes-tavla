<!--
	Where media plays: this tablet or a connection that casts (a receiver). Shows nothing while there is no
	such connection on this device.
-->
<script lang="ts">
	import { Cast, Check, Tablet } from '@lucide/svelte';
	import { iconFor } from '#lib/icons.js';
	import { listConnections } from '#lib/remote/connections.remote.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import type { ConnectionInfo } from '#lib/integrations/types.js';
	import { castTargets } from './index';

	interface Props {
		/** where it plays; null: on this tablet */
		target: ConnectionInfo | null;
		onpick: (target: ConnectionInfo | null) => void;
		/** replaces the button's look, also the one that marks a picked target */
		class?: string;
	}

	let { target, onpick, class: className }: Props = $props();

	const targets = $derived(castTargets(await listConnections()));
	let open = $state(false);

	function pick(t: ConnectionInfo | null) {
		open = false;
		if (t?.id !== target?.id) onpick(t);
	}
</script>

{#if targets.length}
	<Button
		variant="ghost"
		size="icon"
		class={className ?? (target ? 'text-primary hover:text-primary' : undefined)}
		aria-label={target ? `Playing on ${target.name}` : 'Play on a receiver'}
		onclick={() => (open = true)}
	>
		<Cast />
	</Button>

	<Dialog bind:open title="Play on" size="sm">
		<ul class="-mx-3 -my-2 grid gap-1">
			{#each [null, ...targets] as t (t?.id ?? 'here')}
				{@const Icon = t ? iconFor(t.icon) : Tablet}
				<li>
					<button
						class="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-raised"
						onclick={() => pick(t)}
					>
						<Icon class="size-5 shrink-0 text-muted" />
						<span class="flex-1 truncate font-medium">{t?.name ?? 'This tablet'}</span>
						{#if t?.id === target?.id}<Check class="size-5 text-primary" />{/if}
					</button>
				</li>
			{/each}
		</ul>
	</Dialog>
{/if}
