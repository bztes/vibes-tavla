<!--
	A duration typed like on a phone: digits fill hours, minutes and seconds from the right,
	so 5 0 0 is 5 minutes.
-->
<script lang="ts">
	import { Delete } from '@lucide/svelte';

	/** the duration typed, ms; starts at 0 */
	let { ms = $bindable(0) }: { ms?: number } = $props();

	let digits = $state('');
	const padded = $derived(digits.padStart(6, '0'));
	const parts = $derived([0, 2, 4].map((i) => padded.slice(i, i + 2)));

	function press(key: string) {
		if (key === 'back') digits = digits.slice(0, -1);
		else digits = (digits + key).replace(/^0+/, '').slice(0, 6);
		const [h, m, s] = parts.map(Number);
		ms = ((h * 60 + m) * 60 + s) * 1000;
	}

	const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'];
</script>

<div class="grid gap-4">
	<output
		class="flex items-baseline justify-center gap-1 text-5xl font-semibold tracking-tight tabular-nums"
		aria-live="polite"
	>
		{#each ['h', 'm', 's'] as unit, i (unit)}
			<span class={[digits.length > 4 - i * 2 ? 'text-fg' : 'text-muted/50']}>{parts[i]}</span>
			<span class="mr-2 text-xl text-muted">{unit}</span>
		{/each}
	</output>
	<div class="mx-auto grid w-full max-w-xs grid-cols-3 gap-2">
		{#each KEYS as key (key)}
			<button
				type="button"
				class="grid h-14 place-items-center rounded-2xl bg-raised text-xl font-medium transition-[background-color,transform] hover:bg-line active:scale-95 disabled:opacity-40"
				disabled={key === 'back' ? !digits : digits.length >= 6}
				aria-label={key === 'back' ? 'Delete' : undefined}
				onclick={() => press(key)}
			>
				{#if key === 'back'}<Delete class="size-6" />{:else}{key}{/if}
			</button>
		{/each}
	</div>
</div>
