<script lang="ts">
	import { Blocks, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import {
		deleteConnection,
		listConnections,
		moveConnection
	} from '#lib/remote/connections.remote.js';
	import { iconFor } from '#lib/icons.js';
	import type { ConnectionInfo, IntegrationId } from '#lib/integrations/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { INTEGRATIONS, partsOf } from '#lib/integrations/registry.js';
	import { confirm } from '#lib/components/ui/confirm.svelte.js';
	import { errorMessage, toast } from '#lib/notifications.svelte.js';

	const connections = $derived(await listConnections());

	/** What the dialog shows: the choice of integration, or its settings form. */
	let open = $state(false);
	let editing = $state<{ integration: IntegrationId; id?: string; name?: string } | null>(null);

	const Settings = $derived(editing && partsOf(editing.integration)?.Settings);

	function add() {
		editing = null;
		open = true;
	}

	function edit(i: ConnectionInfo) {
		editing = { integration: i.integration, id: i.id, name: i.name };
		open = true;
	}

	function saved(name: string) {
		toast.success(editing?.id ? `Saved ${name}` : `Added ${name}`);
		open = false;
	}

	async function move(id: string, direction: 'up' | 'down') {
		await moveConnection({ id, direction }).catch((e) => toast.error('Could not move it', e));
	}

	async function remove(i: ConnectionInfo) {
		const ok = await confirm({
			title: `Remove ${i.name}?`,
			description:
				'It disappears from the dock on every tablet. Nothing is changed on the service itself.',
			confirmLabel: 'Remove',
			danger: true
		});
		if (ok) await deleteConnection(i.id).catch((e) => toast.error('Could not remove it', e));
	}
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold tracking-tight">Connections</h1>
	<Button variant="primary" size="sm" onclick={add}><Plus />Add connection</Button>
</div>

<Card class="border border-line" flush>
	{#if !connections.length}
		<EmptyState
			icon={Blocks}
			title="Nothing connected yet"
			description="Connect your smart home hub or music server. Each one gets its own view in the dock."
		/>
	{:else}
		<ul class="divide-y divide-line">
			{#each connections as i, n (i.id)}
				{@const Icon = iconFor(i.icon)}
				<li class="flex items-center gap-3 px-4 py-3">
					<span
						class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"
					>
						<Icon class="size-5" />
					</span>
					<div class="min-w-0 flex-1">
						<p class="truncate font-medium">{i.name}</p>
						<p class="truncate text-xs text-muted">
							{partsOf(i.integration)?.label ?? i.integration}
						</p>
					</div>
					<div class="flex shrink-0 items-center gap-0.5">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Move {i.name} up"
							disabled={n === 0}
							onclick={() => move(i.id, 'up')}
						>
							<ChevronUp />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Move {i.name} down"
							disabled={n === connections.length - 1}
							onclick={() => move(i.id, 'down')}
						>
							<ChevronDown />
						</Button>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Edit {i.name}"
							onclick={() => edit(i)}
						>
							<Pencil />
						</Button>
						<Button
							variant="danger-ghost"
							size="icon-sm"
							aria-label="Remove {i.name}"
							onclick={() => remove(i)}
						>
							<Trash2 />
						</Button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</Card>

<p class="text-sm text-muted">
	The first one opens when a tablet starts. Passwords and tokens stay on the dashboard server; the
	tablets never see them.
</p>

<Dialog
	bind:open
	title={editing?.id
		? `Edit ${editing.name}`
		: editing
			? `Connect ${partsOf(editing.integration)?.label ?? editing.integration}`
			: 'Add connection'}
	description={editing ? undefined : 'What do you want to connect?'}
	size="md"
	footer={editing ? undefined : cancel}
>
	{#if !editing}
		<div class="grid gap-2">
			{#each INTEGRATIONS as t (t.id)}
				{@const Icon = iconFor(t.icon)}
				<button
					class="flex items-center gap-3 rounded-2xl border border-line p-3 text-left transition-colors hover:border-muted hover:bg-raised"
					onclick={() => (editing = { integration: t.id })}
				>
					<span
						class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"
					>
						<Icon class="size-5" />
					</span>
					<span class="grid gap-0.5">
						<span class="font-medium">{t.label}</span>
						<span class="text-sm text-muted">{t.description}</span>
					</span>
				</button>
			{/each}
		</div>
	{:else if Settings}
		{#key editing}
			<svelte:boundary>
				<Settings
					id={editing.id}
					onsaved={saved}
					onback={editing.id ? undefined : () => (editing = null)}
				/>
				{#snippet pending()}
					<p class="py-8 text-center text-sm text-muted">Loading the settings…</p>
				{/snippet}
				{#snippet failed(error)}
					<p class="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
						{errorMessage(error)}
					</p>
				{/snippet}
			</svelte:boundary>
		{/key}
	{/if}
</Dialog>

{#snippet cancel()}
	<Button variant="ghost" onclick={() => (open = false)}>Cancel</Button>
{/snippet}
