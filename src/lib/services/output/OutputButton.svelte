<!--
	Where media plays: this tablet or a target that can play `kind`. Shows nothing while there is no such
	target.
-->
<script lang="ts">
	import { Cast, Check, Tablet } from '@lucide/svelte';
	import { iconFor } from '#lib/icons.js';
	import { listConnections } from '#lib/remote/connections.remote.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import { outputTargets, sameTarget, type OutputKind, type OutputTarget } from './index';

	interface Props {
		/** what plays */
		kind: OutputKind;
		/** where it plays; null: on this tablet */
		target: OutputTarget | null;
		onpick: (target: OutputTarget | null) => void;
		/** replaces the button's look, also the one that marks a picked target */
		class?: string;
	}

	let { kind, target, onpick, class: className }: Props = $props();

	const connections = $derived(await listConnections());
	// the targets' queries start before any await of this derived: started after one, they
	// break the audio manager's state updates until a view has started them first
	const targets = $derived(await outputTargets(connections, kind));
	/** targets of several connections: each says which one it is of */
	const mixed = $derived(new Set(targets.map((t) => t.connection.id)).size > 1);
	let open = $state(false);

	function pick(t: OutputTarget | null) {
		open = false;
		if (!sameTarget(t, target)) onpick(t);
	}
</script>

{#if targets.length}
	<Button
		variant="ghost"
		size="icon"
		class={className ?? (target ? 'text-primary hover:text-primary' : undefined)}
		aria-label={target ? `Playing on ${target.name}` : 'Play elsewhere'}
		onclick={() => (open = true)}
	>
		<Cast />
	</Button>

	<Dialog bind:open title="Play on" size="sm">
		<ul class="-mx-3 -my-2 grid gap-1">
			{#each [null, ...targets] as t (t ? `${t.connection.id}/${t.id}` : 'here')}
				{const Icon = $derived(t ? iconFor(t.connection.icon) : Tablet)}
				<li>
					<button
						class="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left hover:bg-raised"
						onclick={() => pick(t)}
					>
						<Icon class="size-5 shrink-0 text-muted" />
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">{t?.name ?? 'This tablet'}</span>
							{#if t && mixed}<span class="block truncate text-xs text-muted">
									{t.connection.name}
								</span>{/if}
						</span>
						{#if sameTarget(t, target)}<Check class="size-5 text-primary" />{/if}
					</button>
				</li>
			{/each}
		</ul>
	</Dialog>
{/if}
