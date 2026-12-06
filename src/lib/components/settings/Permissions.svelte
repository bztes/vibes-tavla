<!-- The permissions a credential needs, listed under its field. -->
<script lang="ts">
	let { permissions }: { permissions: { name: string; why: string }[] } = $props();
</script>

<div class="grid gap-1 rounded-2xl border border-line p-2.5 text-xs">
	<p class="font-medium">Required permissions</p>
	<ul class="grid gap-1">
		{#each permissions as p (p.name)}
			<li class="flex flex-wrap items-baseline gap-x-2">
				<code class="rounded bg-raised px-1.5 py-0.5 font-mono">{p.name}</code>
				<span class="text-muted">{p.why}</span>
			</li>
		{/each}
	</ul>
</div>
