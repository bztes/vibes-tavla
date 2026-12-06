<!-- A password or token of a connection's settings: once saved, empty keeps the stored one. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';

	interface Props {
		id: string;
		label: string;
		hint?: string;
		optional?: boolean;
		/** a value is stored: the field may stay empty */
		saved: boolean;
		value: string | undefined;
		/** under the input, also while editing */
		children?: Snippet;
	}

	let { id, label, hint, optional, saved, value = $bindable(), children }: Props = $props();
</script>

<Field
	label={optional ? `${label} (optional)` : label}
	for={id}
	hint={saved ? 'Saved. Leave empty to keep it.' : hint}
>
	<Input
		{id}
		type="password"
		mono
		autocomplete="off"
		placeholder={saved ? '••••••••' : undefined}
		required={!optional && !saved}
		bind:value
	/>
	{@render children?.()}
</Field>
