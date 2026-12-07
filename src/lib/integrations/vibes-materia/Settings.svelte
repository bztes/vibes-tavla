<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import {
		getMateriaSettings,
		saveMateriaSettings,
		checkMateriaSettings
	} from './vibes-materia.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SecretField from '#lib/services/settings/SecretField.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getMateriaSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Vibes Materia',
		icon: stored?.icon ?? 'house',
		url: stored?.url ?? '',
		user: stored?.user ?? '',
		/** empty keeps the stored one */
		secret: ''
	});

	const settings = () => ({ id, ...s });

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkMateriaSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveMateriaSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<Field
		label="Hub address"
		for="int-url"
		hint="The address you open the hub’s web interface with."
	>
		<Input
			id="int-url"
			type="url"
			mono
			autocomplete="off"
			placeholder="https://home.example.com"
			required
			bind:value={s.url}
		/>
	</Field>
	<Field
		label="Hub account (optional)"
		for="int-user"
		hint="Recommended: an account created under Accounts on the hub, with grants for the devices the tablets may show. Leave empty to use the device API token instead."
	>
		<Input id="int-user" autocomplete="off" placeholder="dashboard" bind:value={s.user} />
	</Field>
	<SecretField
		id="int-secret"
		label="Password or device API token"
		hint="The password of the account above, or – without an account – the device API token from Vibes Materia studio (full admin access)."
		saved={!!stored?.secretSet}
		bind:value={s.secret}
	/>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
