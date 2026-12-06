<script lang="ts">
	import { Blocks, CircleUser, Lock, Palette, Shield, Tablet, Users, X } from '@lucide/svelte';
	import { getMe } from '#lib/remote/login.remote.js';
	import { goHome } from '#lib/home.js';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { getAdminState, lock } from '#lib/remote/auth.remote.js';
	import PinScreen from '#lib/components/dash/PinScreen.svelte';
	import { toast } from '#lib/notifications.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const admin = $derived(await getAdminState());

	// notices when the unlock runs out while the page stays open
	$effect(() => {
		if (!admin.unlocked) return;
		const id = setInterval(() => void getAdminState().refresh(), 60_000);
		return () => clearInterval(id);
	});

	const me = $derived(await getMe());

	const sections = $derived([
		{ href: resolve('/(dash)/settings'), label: 'Appearance', icon: Palette },
		{ href: resolve('/(dash)/settings/account'), label: 'Account', icon: CircleUser },
		{ href: resolve('/(dash)/settings/connections'), label: 'Connections', icon: Blocks },
		{ href: resolve('/(dash)/settings/devices'), label: 'Devices', icon: Tablet },
		...(me.role === 'admin'
			? [{ href: resolve('/(dash)/settings/users'), label: 'Users', icon: Users }]
			: []),
		{ href: resolve('/(dash)/settings/security'), label: 'PIN and security', icon: Shield }
	]);

	async function lockNow() {
		try {
			await lock();
			await goHome();
		} catch (e) {
			toast.error('Could not lock settings', e);
		}
	}

	const link =
		'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors [&_svg]:size-4 [&_svg]:shrink-0';
</script>

{#if !admin.unlocked}
	<PinScreen pinSet={admin.pinSet} />
{:else}
	<div class="absolute inset-0 z-30 flex bg-bg max-md:flex-col">
		<nav
			class="flex shrink-0 flex-col gap-0.5 border-r border-line bg-surface p-3 max-md:flex-row max-md:overflow-x-auto max-md:border-r-0 max-md:border-b max-md:p-2 md:w-56"
			aria-label="Settings sections"
		>
			<div class="mb-3 flex items-center justify-between px-3 pt-1 max-md:hidden">
				<span class="text-xs font-semibold tracking-wider text-muted uppercase">Settings</span>
			</div>
			{#each sections as s (s.href)}
				{@const current = page.url.pathname === s.href}
				<a
					href={s.href}
					class={[
						link,
						current ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-raised hover:text-fg'
					]}
					aria-current={current ? 'page' : undefined}
				>
					<s.icon />
					{s.label}
				</a>
			{/each}
			<span class="flex-1"></span>
			<button class={[link, 'text-muted hover:bg-raised hover:text-fg']} onclick={lockNow}>
				<Lock />
				Lock settings
			</button>
			<a href={resolve('/(dash)')} class={[link, 'text-muted hover:bg-raised hover:text-fg']}>
				<X />
				Close
			</a>
		</nav>
		<main class="min-h-0 min-w-0 flex-1 scrollbar-thin overflow-y-auto">
			<div class="mx-auto grid max-w-3xl gap-6 px-4 pt-6 pb-16 md:px-8 md:pt-8">
				{@render children()}
			</div>
		</main>
	</div>
{/if}
