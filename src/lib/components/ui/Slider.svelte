<!-- A touch-friendly range: shows the value while dragging, reports it when let go. -->
<script lang="ts">
	interface Props {
		label: string;
		value: number;
		min?: number;
		max?: number;
		step?: number;
		disabled?: boolean;
		format?: (v: number) => string;
		/** CSS background of the track, e.g. a gradient */
		track?: string;
		onchange: (v: number) => void;
	}

	let {
		label,
		value,
		min = 0,
		max = 100,
		step = 1,
		disabled = false,
		format = String,
		track,
		onchange
	}: Props = $props();

	/** while dragging: the value under the finger */
	let dragging = $state<number | null>(null);
	const shown = $derived(dragging ?? value);
	const fraction = $derived(Math.min(1, Math.max(0, (shown - min) / (max - min || 1))));
	/** the handle's left edge: inset 0.25rem, 1.25rem wide, travelling the rest */
	const x = $derived(`calc(0.25rem + (100% - 1.75rem) * ${fraction})`);
</script>

<label class="grid gap-2">
	<span class="flex items-baseline justify-between text-sm">
		<span class="font-medium">{label}</span>
		<span class="text-muted tabular-nums">{format(shown)}</span>
	</span>
	<!-- The visuals are drawn here, so the fill and the handle share one geometry.
	     The native input lies invisibly on top; its thumb is as wide as the handle
	     plus its inset (w-7 = w-5 + 2 × 1), so pointer positions map to the same values. -->
	<span
		class="relative block h-11 touch-pan-y overflow-hidden rounded-2xl bg-raised ring-1 ring-line ring-inset has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50"
		style:background={track}
	>
		{#if !track}
			<span
				class="absolute inset-y-0 left-0 rounded-2xl bg-primary"
				style:width="calc({x} + 1.5rem)"
			></span>
		{/if}
		<span
			class="pointer-events-none absolute inset-y-1 w-5 rounded-xl bg-white shadow"
			style:left={x}
		></span>
		<input
			type="range"
			class="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed [&::-moz-range-thumb]:h-11 [&::-moz-range-thumb]:w-7 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-11 [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:appearance-none"
			{min}
			{max}
			{step}
			{disabled}
			value={shown}
			aria-label={label}
			oninput={(e) => (dragging = Number(e.currentTarget.value))}
			onchange={(e) => {
				const v = Number(e.currentTarget.value);
				onchange(v);
				dragging = null;
			}}
		/>
	</span>
</label>
