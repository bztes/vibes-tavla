<!-- Marks what is pinned to the picture frame, in the corner of its picture; `class` sets place and size. -->
<script lang="ts">
	import { Pin } from '@lucide/svelte';

	let { class: klass }: { class?: string } = $props();
</script>

<span
	class="absolute grid place-items-center rounded-full bg-primary text-primary-foreground {klass}"
>
	<Pin class="size-1/2" />
</span>
