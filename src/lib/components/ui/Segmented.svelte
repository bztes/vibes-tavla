<!--
	Pick one of a few options: a thermostat mode, a sort order, the tabs of a view, a room.
	`tone` follows what it sits on: raised inside a card, surface right on the page.
	Options share the width; when they do not fit, the row scrolls.
-->
<script module lang="ts">
	import { tv } from 'tailwind-variants';

	const segmented = tv({
		slots: {
			track: 'flex scrollbar-none gap-1 overflow-x-auto rounded-full p-1',
			item: 'h-10 flex-1 shrink-0 rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-50'
		},
		variants: {
			tone: { raised: { track: 'bg-raised' }, surface: { track: 'bg-surface' } },
			selected: { true: { item: 'text-fg shadow-sm' }, false: { item: 'text-muted hover:text-fg' } }
		},
		compoundVariants: [
			{ tone: 'raised', selected: true, class: { item: 'bg-surface' } },
			{ tone: 'surface', selected: true, class: { item: 'bg-raised' } }
		],
		defaultVariants: { tone: 'raised', selected: false }
	});
</script>

<script lang="ts" generics="T extends string | number">
	interface Props {
		label: string;
		/** show the label above the options; otherwise it only names them for screen readers */
		showLabel?: boolean;
		options: readonly { value: T; label: string }[];
		value: T | null | undefined;
		disabled?: boolean;
		tone?: 'raised' | 'surface';
		/** `tab` for switching the view below, `radio` for a setting */
		role?: 'radio' | 'tab';
		class?: string;
		onchange: (v: T) => void;
	}

	let {
		label,
		showLabel = true,
		options,
		value,
		disabled = false,
		tone = 'raised',
		role = 'radio',
		class: className,
		onchange
	}: Props = $props();

	const styles = $derived(segmented({ tone }));
</script>

{#snippet track()}
	<div
		class={styles.track({ class: showLabel ? undefined : className })}
		role={role === 'tab' ? 'tablist' : 'radiogroup'}
		aria-label={label}
	>
		{#each options as o (o.value)}
			{const selected = $derived(o.value === value)}
			<button
				type="button"
				{role}
				aria-checked={role === 'radio' ? selected : undefined}
				aria-selected={role === 'tab' ? selected : undefined}
				{disabled}
				class={segmented({ tone, selected }).item()}
				onclick={() => onchange(o.value)}
			>
				{o.label}
			</button>
		{/each}
	</div>
{/snippet}

{#if showLabel}
	<div class={['grid gap-2', className]}>
		<span class="text-sm font-medium">{label}</span>
		{@render track()}
	</div>
{:else}
	{@render track()}
{/if}
