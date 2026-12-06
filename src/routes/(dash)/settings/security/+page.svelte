<script lang="ts">
	import { goHome } from '#lib/home.js';
	import { changePin, lockEverywhere } from '#lib/remote/auth.remote.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { confirm } from '#lib/components/ui/confirm.svelte.js';
	import { toast } from '#lib/notifications.svelte.js';
	import { UNLOCK_MINUTES } from '#lib/types.js';

	const change = changePin.enhance(async (form) => {
		if (!(await form.submit())) return;
		if (!form.result?.success) return;
		toast.success('PIN changed', 'Your other devices have to enter the new PIN.');
		form.element.reset();
	});

	async function lockAll() {
		const ok = await confirm({
			title: 'Lock settings everywhere?',
			description: 'Every device you use, this one included, has to enter your PIN again.',
			confirmLabel: 'Lock everywhere'
		});
		if (!ok) return;
		try {
			await lockEverywhere();
			await goHome();
		} catch (e) {
			toast.error('Could not lock settings', e);
		}
	}

	const pinInput = { inputmode: 'numeric', autocomplete: 'off', maxlength: 8 } as const;
</script>

<h1 class="text-2xl font-bold tracking-tight">PIN and security</h1>

<Card
	class="border border-line"
	title="Change PIN"
	description="Your own PIN: everyone has one, and it unlocks only your settings."
>
	<form class="grid max-w-sm gap-4" {...change}>
		<Field label="Current PIN" for="pin-current" issues={changePin.fields._current.issues()}>
			<Input
				id="pin-current"
				{...changePin.fields._current.as('password')}
				{...pinInput}
				required
			/>
		</Field>
		<Field
			label="New PIN"
			for="pin-new"
			hint="4 to 8 digits"
			issues={changePin.fields._new.issues()}
		>
			<Input id="pin-new" {...changePin.fields._new.as('password')} {...pinInput} required />
		</Field>
		<Field label="Repeat new PIN" for="pin-confirm" issues={changePin.fields._confirm.issues()}>
			<Input
				id="pin-confirm"
				{...changePin.fields._confirm.as('password')}
				{...pinInput}
				required
			/>
		</Field>
		<div>
			<Button variant="primary" type="submit" loading={!!changePin.pending}>Change PIN</Button>
		</div>
	</form>
</Card>

<Card class="border border-line" title="Locking">
	<div class="grid gap-4">
		<dl class="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
			<dt class="text-muted">Settings lock again after</dt>
			<dd>{UNLOCK_MINUTES} minutes without a change</dd>
			<dt class="text-muted">After 5 wrong PINs</dt>
			<dd>the PIN pad waits 1 minute</dd>
		</dl>
		<div>
			<Button variant="outline" onclick={lockAll}>Lock my settings on every device</Button>
		</div>
	</div>
</Card>
