<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { Search, Cast, Check, Plus, X } from '@lucide/svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import {
		checkDlnaSettings,
		getDlnaSettings,
		saveDlnaSettings,
		searchReceivers
	} from './dlna.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';
	import type { FoundReceiver } from './types';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getDlnaSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Receivers',
		icon: stored?.icon ?? 'tv',
		base: stored?.base ?? ''
	});

	/** One row per receiver; `id` is none for one just added. */
	let nextKey = 0;
	const row = (r: { id?: string; name: string; location: string; udn: string }) => ({
		key: nextKey++,
		...r
	});
	let receivers = $state((stored?.receivers ?? []).map(row));
	let names = $state<HTMLInputElement[]>([]);

	const settings = () => ({
		id,
		...s,
		receivers: receivers.map(({ id, name, location, udn }) => ({ id, name, location, udn }))
	});

	let status = $state<Status | null>(null);
	let checking = $state(false);
	let searching = $state(false);
	let found = $state<FoundReceiver[] | null>(null);

	async function search() {
		searching = true;
		status = null;
		try {
			found = await searchReceivers();
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			searching = false;
		}
	}

	const added = (f: FoundReceiver) => receivers.findIndex((r) => r.udn === f.udn);

	/** Adds a receiver found, or removes it again. */
	function toggle(f: FoundReceiver) {
		const i = added(f);
		if (i >= 0) receivers.splice(i, 1);
		else receivers.push(row({ name: f.name.slice(0, 40), location: f.location, udn: f.udn }));
	}

	async function addByAddress() {
		receivers.push(row({ name: '', location: '', udn: '' }));
		await tick();
		names[receivers.length - 1]?.focus();
	}

	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkDlnaSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveDlnaSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<div class="grid gap-2">
		<div class="flex items-center justify-between gap-3">
			<span class="text-sm font-medium">Receivers</span>
			<Button size="sm" variant="outline" onclick={search} loading={searching} disabled={searching}>
				{#if !searching}<Search />{/if}
				{searching ? 'Searching…' : 'Search the network'}
			</Button>
		</div>
		{#if found}
			{#if found.length}
				<ul class="grid gap-1">
					{#each found as receiver (receiver.udn)}
						{const on = $derived(added(receiver) >= 0)}
						<li>
							<button
								type="button"
								class={[
									'flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left',
									on ? 'border-primary bg-primary/10' : 'border-line hover:bg-raised'
								]}
								aria-pressed={on}
								onclick={() => toggle(receiver)}
							>
								<Cast class="size-5 shrink-0 text-muted" />
								<span class="min-w-0 flex-1">
									<span class="block truncate font-medium">{receiver.name}</span>
									{#if receiver.model}<span class="block truncate text-xs text-muted">
											{receiver.model}
										</span>{/if}
								</span>
								{#if on}<Check class="size-5 shrink-0 text-primary" />{:else}<Plus
										class="size-5 shrink-0 text-muted"
									/>{/if}
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="rounded-xl bg-raised px-3 py-2 text-sm text-muted">
					No receiver answered. Is it on, and is media sharing (DLNA) turned on in its settings? In
					Docker, the dashboard only sees the network with <code>network_mode: host</code>;
					otherwise add it by its address below.
				</p>
			{/if}
		{/if}
	</div>
	<Field
		label="Added receivers"
		for="int-receiver-0"
		hint="Pick receivers in the search, or add one by the address of its UPnP description, e.g. http://192.168.1.50:9197/dmr."
	>
		{#if receivers.length}
			<ul class="grid gap-2">
				{#each receivers as receiver, i (receiver.key)}
					<li class="flex items-start gap-2 rounded-2xl border border-line p-2">
						<div class="grid min-w-0 flex-1 gap-2">
							<Input
								id="int-receiver-{i}"
								autocomplete="off"
								aria-label="Name of receiver {i + 1}"
								placeholder="Living room TV"
								required
								bind:ref={names[i]}
								bind:value={receiver.name}
							/>
							<Input
								type="url"
								mono
								autocomplete="off"
								aria-label="Description address of receiver {i + 1}"
								placeholder="http://192.168.1.50:9197/dmr"
								required
								bind:value={receiver.location}
								oninput={() => (receiver.udn = '')}
							/>
						</div>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Remove {receiver.name || `receiver ${i + 1}`}"
							onclick={() => receivers.splice(i, 1)}
						>
							<X />
						</Button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-sm text-muted">None yet.</p>
		{/if}
		<Button variant="ghost" size="sm" class="justify-self-start" onclick={addByAddress}>
			<Plus /> Add by address
		</Button>
	</Field>
	<Field
		label="Dashboard address for the receivers (optional)"
		for="int-base"
		hint="The receivers fetch the media from the dashboard themselves. Leave empty to use the address the tablet uses; set it if a receiver cannot open that one, e.g. http://192.168.1.10:3000."
	>
		<Input
			id="int-base"
			type="url"
			mono
			autocomplete="off"
			placeholder="http://192.168.1.10:3000"
			bind:value={s.base}
		/>
	</Field>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
