<script lang="ts">
	import { untrack } from 'svelte';
	import { Search, Cast } from '@lucide/svelte';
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
		name: stored?.name ?? 'Receiver',
		icon: stored?.icon ?? 'tv',
		location: stored?.location ?? '',
		udn: stored?.udn ?? '',
		base: stored?.base ?? ''
	});

	const settings = () => ({ id, ...s });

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

	function pick(receiver: FoundReceiver) {
		s.location = receiver.location;
		s.udn = receiver.udn;
		// a name of its own, unless one was given
		if (!stored && s.name === 'Receiver') s.name = receiver.name.slice(0, 40);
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
			<span class="text-sm font-medium">Receiver</span>
			<Button size="sm" variant="outline" onclick={search} loading={searching} disabled={searching}>
				{#if !searching}<Search />{/if}
				{searching ? 'Searching…' : 'Search the network'}
			</Button>
		</div>
		{#if found}
			{#if found.length}
				<ul class="grid gap-1">
					{#each found as receiver (receiver.udn)}
						<li>
							<button
								type="button"
								class={[
									'flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left',
									s.udn === receiver.udn
										? 'border-primary bg-primary/10'
										: 'border-line hover:bg-raised'
								]}
								onclick={() => pick(receiver)}
							>
								<Cast class="size-5 shrink-0 text-muted" />
								<span class="min-w-0">
									<span class="block truncate font-medium">{receiver.name}</span>
									{#if receiver.model}<span class="block truncate text-xs text-muted">
											{receiver.model}
										</span>{/if}
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="rounded-xl bg-raised px-3 py-2 text-sm text-muted">
					No receiver answered. Is it on, and is media sharing (DLNA) turned on in its settings? In
					Docker, the dashboard only sees the network with <code>network_mode: host</code>;
					otherwise enter the address below.
				</p>
			{/if}
		{/if}
	</div>
	<Field
		label="Description address"
		for="int-location"
		hint="Filled in when you pick a receiver above. Without a search, the address of the receiver’s UPnP description, e.g. http://192.168.1.50:9197/dmr."
	>
		<Input
			id="int-location"
			type="url"
			mono
			autocomplete="off"
			placeholder="http://192.168.1.50:9197/dmr"
			required
			bind:value={s.location}
			oninput={() => (s.udn = '')}
		/>
	</Field>
	<Field
		label="Dashboard address for the receiver (optional)"
		for="int-base"
		hint="The receiver fetches the media from the dashboard itself. Leave empty to use the address the tablet uses; set it if the receiver cannot open that one, e.g. http://192.168.1.10:3000."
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
