<script lang="ts">
	import { Blocks, Check, ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from '@lucide/svelte';
	import { deleteConnection, moveConnection } from '#lib/remote/connections.remote.js';
	import { getVisibility, setVisibility } from '#lib/remote/visibility.remote.js';
	import { iconFor } from '#lib/icons.js';
	import type { ConnectionInfo, IntegrationId } from '#lib/integrations/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import { integrationService } from '#lib/services/integration/index.js';
	import { settingsService } from '#lib/services/settings/index.js';
	import { confirm } from '#lib/components/ui/confirm.svelte.js';
	import { errorMessage, toast } from '#lib/notifications.svelte.js';
	import { placeOf, shownIn, withShown } from '#lib/visibility.js';

	const visibility = getVisibility();
	const data = $derived(await visibility);
	const connections = $derived(data.connections);

	type Device = (typeof data.devices)[number];
	type Place = { userId: string; deviceId: string };

	const devices = $derived(data.devices);
	const connectionIds = $derived(connections.map((c) => c.id));
	/** the connection, then a column per device */
	const cols = $derived(`minmax(16rem, 22rem) repeat(${devices.length}, minmax(0, 1fr))`);

	function show(ids: string[], at: Place[], shown: boolean) {
		const keys = at.map((p) => placeOf(p.userId, p.deviceId));
		setVisibility({ connectionIds: ids, places: at, shown })
			.updates(
				visibility.withOverride((v) => ({
					...v,
					choices: withShown(v.choices, ids, keys, shown)
				}))
			)
			.catch((e) => toast.error('Could not save it', e));
	}

	const allOn = (ids: string[], at: Place[]) =>
		at.every((p) => ids.every((id) => shownIn(data.choices, placeOf(p.userId, p.deviceId), id)));

	/** switches them all: on unless everything is on already */
	const toggle = (ids: string[], at: Place[]) => show(ids, at, !allOn(ids, at));

	const placesOf = (d: Device) => d.users.map((u) => ({ userId: u.userId, deviceId: d.deviceId }));

	/** What the dialog shows: the choice of integration, or its settings form. */
	let open = $state(false);
	let editing = $state<{ integration: IntegrationId; id?: string; name?: string } | null>(null);

	const Settings = $derived(editing && settingsService.of(editing.integration));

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
		await moveConnection({ id, direction })
			.updates(visibility)
			.catch((e) => toast.error('Could not move it', e));
	}

	async function remove(i: ConnectionInfo) {
		const ok = await confirm({
			title: `Remove ${i.name}?`,
			description: 'Nothing is changed on the service itself.',
			confirmLabel: 'Remove',
			danger: true
		});
		if (ok)
			await deleteConnection(i.id)
				.updates(visibility)
				.catch((e) => toast.error('Could not remove it', e));
	}

	const deviceLabel =
		'grid min-h-8 max-w-40 content-center rounded-lg px-2 py-1 text-left text-sm font-medium transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none';
	const chip =
		'inline-flex h-8 items-center gap-1 rounded-full px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-3.5 [&_svg]:-ml-0.5';
	const on = 'bg-primary text-primary-foreground hover:bg-primary-hover';
	const off = 'border border-line text-muted hover:bg-raised hover:text-fg';
</script>

{#snippet deviceName(d: Device)}
	<span class="truncate">{d.name}</span>
	{#if d.thisDevice}
		<span class="text-xs font-normal">This device</span>
	{/if}
{/snippet}

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold tracking-tight">Connections</h1>
	<Button variant="primary" size="sm" onclick={add}><Plus />Add connection</Button>
</div>

{#if !connections.length}
	<Card class="border border-line" flush>
		<EmptyState icon={Blocks} title="Nothing connected yet" />
	</Card>
{:else}
	<Card class="min-w-0 overflow-hidden border border-line text-sm" flush>
		<div style:--cols={cols} class="grid-cols-(--cols) gap-4 px-5 pt-3 pb-2 max-md:hidden md:grid">
			<span></span>
			{#each devices as d (d.deviceId)}
				<button
					class={[
						deviceLabel,
						'max-w-none justify-items-center text-center text-xs',
						d.thisDevice ? 'text-primary' : 'text-muted hover:text-fg'
					]}
					title="All on {d.name}"
					onclick={() => toggle(connectionIds, placesOf(d))}
				>
					{@render deviceName(d)}
				</button>
			{/each}
		</div>
		<ul class="divide-y divide-line border-line md:border-t">
			{#each connections as i, n (i.id)}
				{const Icon = $derived(iconFor(i.icon))}
				<li
					style:--cols={cols}
					class="grid items-center gap-3 px-5 py-3 md:grid-cols-(--cols) md:gap-4"
				>
					<div class="flex items-center gap-3">
						<span
							class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"
						>
							<Icon class="size-5" />
						</span>
						<span class="grid min-w-0 flex-1 gap-0.5">
							<span class="truncate font-medium">{i.name}</span>
							<span class="truncate text-xs text-muted">
								{integrationService.of(i.integration)?.label ?? i.integration} · {i.owner ??
									'no owner'}
							</span>
						</span>
						<span class="flex shrink-0 items-center">
							{#if data.reorder}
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
							{/if}
							{#if i.editable}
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
							{/if}
						</span>
					</div>

					{#each devices as d (d.deviceId)}
						<div
							class="grid grid-cols-[8rem_1fr] items-start gap-3 max-md:border-t max-md:border-line max-md:pt-3 md:block"
						>
							<button
								class={[deviceLabel, 'md:hidden', d.thisDevice && 'text-primary']}
								title="{i.name} for everyone on {d.name}"
								onclick={() => toggle([i.id], placesOf(d))}
							>
								{@render deviceName(d)}
							</button>
							<div class="flex flex-wrap gap-1.5 md:justify-center">
								{#each d.users as u (u.userId)}
									{const shown = $derived(
										shownIn(data.choices, placeOf(u.userId, d.deviceId), i.id)
									)}
									<button
										role="switch"
										aria-checked={shown}
										aria-label="{i.name} for {u.username} on {d.name}"
										class={[chip, shown ? on : off]}
										onclick={() => toggle([i.id], [{ userId: u.userId, deviceId: d.deviceId }])}
									>
										{#if shown}<Check />{/if}
										{u.username}
									</button>
								{/each}
							</div>
						</div>
					{/each}
				</li>
			{/each}
		</ul>
	</Card>
{/if}

<Dialog
	bind:open
	title={editing?.id
		? `Edit ${editing.name}`
		: editing
			? `Connect ${integrationService.of(editing.integration)?.label ?? editing.integration}`
			: 'Add connection'}
	description={editing ? undefined : 'What do you want to connect?'}
	size="md"
	footer={editing ? undefined : cancel}
>
	{#if !editing}
		<div class="grid gap-2">
			{#each integrationService.all as t (t.id)}
				{const Icon = $derived(iconFor(t.icon))}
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
