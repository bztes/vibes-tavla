<script lang="ts">
	import { Delete, LockKeyhole } from '@lucide/svelte';
	import { resolve } from '$app/paths';
	import { createPin, unlock } from '#lib/remote/auth.remote.js';
	import { errorMessage } from '#lib/notifications.svelte.js';

	interface Props {
		/** false until the user chooses their PIN (new user, or reset by an admin) */
		pinSet: boolean;
	}

	let { pinSet }: Props = $props();

	const MIN = 4;
	const MAX = 8;

	let pin = $state('');
	/** while choosing a PIN: the first entry, waiting to be repeated */
	let first = $state<string | null>(null);
	let message = $state('');
	let busy = $state(false);
	let shaking = $state(false);

	const title = $derived(
		pinSet ? 'Enter your PIN' : first === null ? 'Choose your PIN' : 'Repeat the PIN'
	);
	const hint = $derived(
		pinSet
			? 'Settings stay unlocked for 15 minutes after the last change.'
			: 'Use 4 to 8 digits. It unlocks your settings on every device.'
	);

	function fail(text: string) {
		message = text;
		pin = '';
		shaking = false;
		requestAnimationFrame(() => (shaking = true));
	}

	function press(digit: string) {
		if (busy || pin.length >= MAX) return;
		message = '';
		pin += digit;
	}

	function back() {
		if (!busy) pin = pin.slice(0, -1);
	}

	async function submit() {
		if (busy || pin.length < MIN) return;
		busy = true;
		try {
			if (pinSet) {
				const result = await unlock(pin);
				if (!result.ok) fail(result.message);
			} else if (first === null) {
				first = pin;
				pin = '';
			} else if (first !== pin) {
				first = null;
				fail('The PINs do not match. Choose one again.');
			} else {
				await createPin(pin);
			}
		} catch (e) {
			fail(errorMessage(e));
		} finally {
			busy = false;
		}
	}

	function onkeydown(e: KeyboardEvent) {
		if (/^\d$/.test(e.key)) press(e.key);
		else if (e.key === 'Backspace') back();
		else if (e.key === 'Enter') void submit();
		else return;
		e.preventDefault();
	}

	const key =
		'grid size-16 place-items-center rounded-full text-2xl font-medium tabular-nums transition-[background-color,transform] duration-100 active:scale-95 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-40';
</script>

<svelte:window {onkeydown} />

<div class="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-bg p-4">
	<div
		class="flex w-full max-w-xs animate-slide-up flex-col items-center gap-5 rounded-3xl border border-line bg-surface p-6 shadow-xl"
		role="dialog"
		aria-labelledby="pin-title"
	>
		<div class="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary">
			<LockKeyhole class="size-5" />
		</div>
		<div class="grid gap-1 text-center">
			<h1 id="pin-title" class="text-lg font-semibold">{title}</h1>
			<p class="text-xs text-muted">{hint}</p>
		</div>

		<div
			class={['flex h-4 items-center gap-3', shaking && 'animate-shake']}
			onanimationend={() => (shaking = false)}
			aria-live="polite"
			aria-label="{pin.length} digits entered"
		>
			{#each { length: Math.max(MIN, pin.length) }, i (i)}
				<span
					class={[
						'size-3 rounded-full border-2 transition-colors',
						i < pin.length ? 'border-primary bg-primary' : 'border-line'
					]}
				></span>
			{/each}
		</div>

		<p class="-my-2 min-h-5 text-center text-sm text-danger" role="alert">{message}</p>

		<div class="grid grid-cols-3 gap-3">
			{#each ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as d (d)}
				<button class={[key, 'bg-raised hover:bg-line']} onclick={() => press(d)}>{d}</button>
			{/each}
			<button
				class={[key, 'text-muted hover:bg-raised [&_svg]:size-6']}
				aria-label="Delete digit"
				onclick={back}
			>
				<Delete />
			</button>
			<button class={[key, 'bg-raised hover:bg-line']} onclick={() => press('0')}>0</button>
			<button
				class={[key, 'bg-primary text-base text-primary-foreground hover:bg-primary-hover']}
				disabled={pin.length < MIN || busy}
				onclick={submit}
			>
				OK
			</button>
		</div>

		<a href={resolve('/(dash)')} class="text-sm text-muted hover:text-fg">Back to apps</a>
	</div>
</div>
