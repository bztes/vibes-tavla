<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import {
		getSubsonicSettings,
		saveSubsonicSettings,
		checkSubsonicSettings
	} from './subsonic.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SecretField from '#lib/services/settings/SecretField.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getSubsonicSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Music',
		icon: stored?.icon ?? 'music',
		url: stored?.url ?? '',
		/** empty keeps the stored one */
		apiKey: ''
	});

	const settings = () => ({ id, ...s });

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkSubsonicSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveSubsonicSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<Field label="Server address" for="int-url">
		<Input
			id="int-url"
			type="url"
			mono
			autocomplete="off"
			placeholder="https://stream.example.com"
			required
			bind:value={s.url}
		/>
	</Field>
	<SecretField
		id="int-apiKey"
		label="App password"
		hint="vibes-stream: Account → App password. The server needs the OpenSubsonic API key extension."
		saved={!!stored?.apiKeySet}
		bind:value={s.apiKey}
	/>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
