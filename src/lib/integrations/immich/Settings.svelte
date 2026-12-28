<script lang="ts">
	import { untrack } from 'svelte';
	import type { SettingsProps } from '#lib/services/settings/index.js';
	import { getImmichSettings, saveImmichSettings, checkImmichSettings } from './immich.remote';
	import { MAX_IN_ROUND, roundOf } from './types';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Permissions from '#lib/services/settings/Permissions.svelte';
	import SecretField from '#lib/services/settings/SecretField.svelte';
	import SettingsForm from '#lib/services/settings/SettingsForm.svelte';
	import type { Status } from '#lib/services/settings/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { errorMessage } from '#lib/notifications.svelte.js';

	let { id, onsaved, onback }: SettingsProps = $props();

	// a new form is mounted for each connection, so `id` is read once
	const stored = await untrack(() => (id ? getImmichSettings(id) : undefined));

	let s = $state({
		name: stored?.name ?? 'Photos',
		icon: stored?.icon ?? 'image',
		url: stored?.url ?? '',
		/** empty keeps the stored one */
		apiKey: '',
		...roundOf(stored)
	});

	const settings = () => ({ id, ...s });

	let status = $state<Status | null>(null);
	let checking = $state(false);

	/** Tries the settings without saving them. */
	async function checkConnection() {
		checking = true;
		status = null;
		try {
			status = { ok: true, text: await checkImmichSettings(settings()) };
		} catch (e) {
			status = { ok: false, text: errorMessage(e) };
		} finally {
			checking = false;
		}
	}

	async function save() {
		await saveImmichSettings(settings());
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
			placeholder="https://photos.example.com"
			required
			bind:value={s.url}
		/>
	</Field>
	<SecretField
		id="int-apiKey"
		label="API key"
		hint="Immich: Account settings → API keys → New API key. Tick only the permissions below."
		saved={!!stored?.apiKeySet}
		bind:value={s.apiKey}
	>
		<Permissions
			permissions={[
				{ name: 'album.read', why: 'list albums, own and shared' },
				{ name: 'asset.read', why: 'all photos and those of an album, smart search' },
				{ name: 'asset.view', why: 'thumbnails, photos and videos' }
			]}
		/>
	</SecretField>
	<Field
		label="Newest photos on the picture frame"
		for="int-newest"
		hint="The latest of all pinned albums together. Photos pinned on their own always show."
	>
		<Input
			id="int-newest"
			type="number"
			min={1}
			max={MAX_IN_ROUND}
			step={1}
			required
			bind:value={s.newest}
		/>
	</Field>
	<Field
		label="Older photos on the picture frame"
		for="int-older"
		hint="Picked at random from the rest, others each round. 0 shows none."
	>
		<Input
			id="int-older"
			type="number"
			min={0}
			max={MAX_IN_ROUND}
			step={1}
			required
			bind:value={s.older}
		/>
	</Field>
	{#snippet actions()}
		<Button variant="outline" onclick={checkConnection} loading={checking} disabled={checking}>
			Check connection
		</Button>
	{/snippet}
</SettingsForm>
