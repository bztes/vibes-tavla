<script lang="ts">
	import { CircleCheck, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from '@lucide/svelte';
	import { fly } from 'svelte/transition';
	import { flip } from 'svelte/animate';
	import { iconFor } from '#lib/icons.js';
	import {
		close,
		pauseToasts,
		resumeToasts,
		toasts,
		type Toast
	} from '#lib/notifications.svelte.js';

	const icons = {
		success: CircleCheck,
		error: CircleAlert,
		warning: TriangleAlert,
		info: Info,
		loading: LoaderCircle
	};
	const colors = {
		success: 'text-success',
		error: 'text-danger',
		warning: 'text-warning',
		info: 'text-muted',
		loading: 'text-muted animate-spin'
	};

	async function run(t: Toast) {
		close(t.id);
		await t.action?.run();
	}
</script>

<section
	class="pointer-events-none fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col-reverse gap-2"
	aria-label="Notifications"
	aria-live="polite"
	onpointerenter={pauseToasts}
	onpointerleave={resumeToasts}
	onfocusin={pauseToasts}
	onfocusout={resumeToasts}
>
	{#each toasts as t (t.id)}
		{const Icon = $derived(icons[t.tone])}
		{const SourceIcon = $derived(t.source?.icon ? iconFor(t.source.icon) : null)}
		<div
			animate:flip={{ duration: 200 }}
			in:fly={{ y: -12, duration: 200 }}
			out:fly={{ y: -12, duration: 150 }}
			class="pointer-events-auto relative flex items-start gap-3 rounded-2xl border border-line bg-surface/95 p-3.5 shadow-xl backdrop-blur"
		>
			{#if t.action}
				<!-- Covers the whole card so a tap anywhere runs the action. -->
				<button
					class="absolute inset-0 rounded-2xl"
					aria-label={t.action.label}
					onclick={() => run(t)}
				></button>
			{/if}
			{#if t.image}
				<img src={t.image} alt="" class="size-14 shrink-0 rounded-xl object-cover" />
			{:else}
				<Icon class={['mt-0.5 size-4 shrink-0', colors[t.tone]]} />
			{/if}
			<div class="min-w-0 flex-1">
				{#if t.source}
					<p class="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-muted">
						{#if SourceIcon}<SourceIcon class="size-3" />{/if}
						{t.source.name}
					</p>
				{/if}
				<p class="text-sm font-medium">{t.title}</p>
				{#if t.description}
					<p class="mt-0.5 text-xs break-words whitespace-pre-wrap text-muted">{t.description}</p>
				{/if}
			</div>
			{#if t.action}
				<span
					class="-my-1 shrink-0 px-2.5 py-1.5 text-sm font-medium text-primary"
					aria-hidden="true"
				>
					{t.action.label}
				</span>
			{/if}
			<button
				class="relative rounded-full p-0.5 text-muted hover:text-fg"
				onclick={() => close(t.id)}
				aria-label="Dismiss"
			>
				<X class="size-3.5" />
			</button>
		</div>
	{/each}
</section>
