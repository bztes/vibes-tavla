<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import { getRadioSettings, saveRadioSettings, checkRadioSettings } from './radio.remote';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getRadioSettings(id) : undefined));

	/** the tablet's own country, as a first guess */
	const here = new Intl.Locale(globalThis.navigator?.language ?? 'en').maximize().region ?? '';

	let s = $state({
		name: stored?.name ?? 'Radio',
		icon: stored?.icon ?? 'radio',
		country: stored ? stored.country : here
	});

	const settings = () => ({ id, ...s });

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkRadioSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveRadioSettings(settings());
		onsaved(s.name);
	}
</script>

<SettingsForm bind:name={s.name} bind:icon={s.icon} bind:status {save} isNew={!id} {onback}>
	<Field
		label="Country"
		for="int-country"
		hint="Two letters (DE, US, GB …) for the popular stations of a country; empty for the whole world. Stations come from radio-browser.info."
	>
		<Input
			id="int-country"
			autocomplete="off"
			maxlength={2}
			class="uppercase"
			placeholder="DE"
			bind:value={s.country}
		/>
	</Field>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
