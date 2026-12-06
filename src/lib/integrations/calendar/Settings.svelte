<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { SettingsProps } from '../registry';
	import {
		getCalendarSettings,
		saveCalendarSettings,
		checkCalendarSettings
	} from './calendar.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SecretField from '#lib/components/settings/SecretField.svelte';
	import SettingsForm from '#lib/components/settings/SettingsForm.svelte';
	import type { Status } from '#lib/components/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';
	import { Plus, X } from '@lucide/svelte';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getCalendarSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Calendar',
		icon: stored?.icon ?? 'calendar',
		user: stored?.user ?? '',
		/** empty keeps the stored one */
		password: ''
	});

	/** One row per address; the server takes them separated by spaces. */
	let nextKey = 0;
	const row = (url = '') => ({ key: nextKey++, url });
	let addresses = $state((stored?.url.split(/\s+/).filter(Boolean) ?? []).map((u) => row(u)));
	if (!addresses.length) addresses.push(row());

	let inputs = $state<HTMLInputElement[]>([]);

	const url = () =>
		addresses
			.map((a) => a.url.trim())
			.filter(Boolean)
			.join(' ');

	const settings = () => ({ id, ...s, url: url() });

	async function addRow(at = addresses.length, value = '') {
		addresses.splice(at, 0, row(value));
		await tick();
		inputs[at]?.focus();
	}

	function removeRow(i: number) {
		addresses.splice(i, 1);
		if (!addresses.length) addresses.push(row());
		inputs[Math.min(i, addresses.length - 1)]?.focus();
	}

	/** Several addresses pasted at once become a row each. */
	function paste(e: ClipboardEvent, i: number) {
		const parts = e.clipboardData?.getData('text').split(/\s+/).filter(Boolean) ?? [];
		if (parts.length < 2) return;
		e.preventDefault();
		const rows = parts.map((u) => row(u));
		addresses.splice(i, addresses[i].url.trim() ? 0 : 1, ...rows);
		if (addresses[i + rows.length]?.url.trim() === '') addresses.splice(i + rows.length, 1);
	}

	function keydown(e: KeyboardEvent, i: number) {
		if (e.key === 'Enter' && addresses[i].url.trim()) {
			e.preventDefault();
			void addRow(i + 1);
		} else if (e.key === 'Backspace' && !addresses[i].url && addresses.length > 1) {
			e.preventDefault();
			removeRow(i);
		}
	}

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkCalendarSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveCalendarSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<Field
		label="Calendar addresses"
		for="int-url-0"
		hint="An ICS link (webcal:// too, e.g. the secret address of a Google calendar), or a CalDAV address: a calendar, or the server to show all of the account’s calendars. Each address is shown together with the others."
	>
		<ul class="grid gap-2">
			{#each addresses as address, i (address.key)}
				<li class="flex items-center gap-2">
					<Input
						id="int-url-{i}"
						type="url"
						autocomplete="off"
						mono
						aria-label="Calendar address {i + 1}"
						placeholder={i === 0 ? 'https://cloud.example.com/remote.php/dav' : 'https://…'}
						required={i === 0}
						bind:ref={inputs[i]}
						bind:value={address.url}
						onpaste={(e) => paste(e, i)}
						onkeydown={(e) => keydown(e, i)}
					/>
					{#if addresses.length > 1}
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Remove address {i + 1}"
							onclick={() => removeRow(i)}
						>
							<X />
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
		<Button variant="ghost" size="sm" class="justify-self-start" onclick={() => addRow()}>
			<Plus /> Add calendar
		</Button>
	</Field>
	<Field label="User name (optional)" for="int-user" hint="For CalDAV, or a feed behind a login.">
		<Input id="int-user" autocomplete="off" bind:value={s.user} />
	</Field>
	<SecretField
		id="int-password"
		label="Password"
		optional
		hint="Preferably an app password (Nextcloud, iCloud, Fastmail)."
		saved={!!stored?.passwordSet}
		bind:value={s.password}
	/>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
