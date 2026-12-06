<script lang="ts">
	import { untrack } from 'svelte';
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

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getCalendarSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Calendar',
		icon: stored?.icon ?? 'calendar',
		url: stored?.url ?? '',
		user: stored?.user ?? '',
		/** empty keeps the stored one */
		password: ''
	});

	const settings = () => ({ id, ...s });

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
		for="int-url"
		hint="An ICS link (webcal:// too, e.g. the secret address of a Google calendar), or a CalDAV address: a calendar, or the server to show all of the account’s calendars. Several, separated by spaces, are shown together."
	>
		<Input
			id="int-url"
			autocomplete="off"
			placeholder="https://cloud.example.com/remote.php/dav"
			required
			bind:value={s.url}
		/>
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
