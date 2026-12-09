<!--
	An app's headline with its back button. The button hangs in the margin left of the headline, so
	the headline starts the page and lines up with the content below; on narrow screens, which have no
	margin for it, it sits above the headline.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { ChevronLeft } from '@lucide/svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import { goHome } from '#lib/home.js';

	let {
		onback,
		class: className,
		children
	}: {
		/** a step back within the app; without it, back goes to the home screen */
		onback?: () => void;
		class?: ClassValue;
		/** the headline */
		children: Snippet;
	} = $props();
</script>

<div class={['relative grid min-w-0 justify-items-start md:flex md:items-center', className]}>
	<Button
		variant="ghost"
		size="icon-sm"
		class="-ml-2 md:absolute md:top-1/2 md:right-full md:mr-1 md:ml-0 md:-translate-y-1/2"
		aria-label="Back"
		onclick={() => (onback ? onback() : void goHome())}
	>
		<ChevronLeft />
	</Button>
	{@render children()}
</div>
