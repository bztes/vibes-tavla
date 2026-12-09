<!--
	A glance on the ambient screen as something to tap: it closes the ambient screen and opens the
	connection, or runs `onclick` instead.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { ambient } from '#lib/ambient.svelte.js';
	import type { ConnectionInfo } from '#lib/integrations/types.js';

	interface Props {
		connection: ConnectionInfo;
		/** instead of opening the connection */
		onclick?: () => void;
		class?: ClassValue;
		children: Snippet;
	}

	let { connection, onclick, class: cls, children }: Props = $props();

	const href = $derived(resolve('/(dash)/app/[id]', { id: connection.id }));

	const style = $derived([
		'pointer-events-auto -m-3 cursor-none rounded-2xl p-3 text-right transition-colors active:bg-white/10',
		cls
	]);
</script>

{#if onclick}
	<button
		class={style}
		onclick={() => {
			// its layer goes first, so back from what opens does not land on it
			void ambient.close().then(onclick);
		}}
	>
		{@render children()}
	</button>
{:else}
	<a
		{href}
		class={style}
		onclick={(e) => {
			// its layer goes first, so back from the app does not land on it
			e.preventDefault();
			void ambient.close().then(() => goto(href));
		}}
	>
		{@render children()}
	</a>
{/if}
