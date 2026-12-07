<script module lang="ts">
	// every integration (an installed plugin too) registers itself with the services as it loads:
	// each folder's index.ts, loaded by glob so a new integration only adds its folder
	import.meta.glob(['/src/lib/integrations/*/index.ts', '/src/lib/plugins/*/index.ts'], {
		eager: true
	});
</script>

<script lang="ts">
	import { page, updated } from '$app/state';
	import { listConnections } from '#lib/remote/connections.remote.js';
	import { getDeviceSettings } from '#lib/remote/settings.remote.js';
	import { offerAppUpdate } from '#lib/app-update.js';
	import { toast } from '#lib/notifications.svelte.js';
	import { screen } from '#lib/screen.svelte.js';
	import { ambient } from '#lib/ambient.svelte.js';
	import { goHome, trackHistory } from '#lib/home.js';
	import Ambient from '#lib/components/dash/Ambient.svelte';
	import HomeScreen from '#lib/components/dash/HomeScreen.svelte';
	import ScreenOff from '#lib/components/dash/ScreenOff.svelte';
	import Notifications from '#lib/components/dash/Notifications.svelte';
	import ConnectionView from '#lib/services/view/ConnectionView.svelte';
	import Residents from '#lib/services/resident/Residents.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const connections = $derived(await listConnections());
	const { ambientAfter, screenOffAfter } = $derived(await getDeviceSettings());

	const onSettings = $derived(page.route.id?.startsWith('/(dash)/settings') ?? false);
	const requestedId = $derived(page.params.id);
	const active = $derived(onSettings ? undefined : connections.find((a) => a.id === requestedId));
	const onHome = $derived(!onSettings && !active);

	// back from an app is the home screen, and the app stays as it was (album, tab, scrolled to):
	// apps opened since the tablet was last idle stay mounted, out of sight
	let kept = $state<string[]>([]);
	const mounted = $derived(connections.filter((i) => i.id === active?.id || kept.includes(i.id)));
	$effect(() => {
		if (active && !kept.includes(active.id)) kept.push(active.id);
	});

	// going home clears the history, so back on the home screen leads nowhere
	trackHistory();

	// the ambient screen when nobody touched the tablet for a while
	let idle: ReturnType<typeof setTimeout> | undefined;

	function waitForIdle() {
		clearTimeout(idle);
		if (!ambientAfter || ambient.open) return;
		idle = setTimeout(() => ambient.show(), ambientAfter * 1000);
	}

	/** how long the ambient screen shows before the home screen replaces the app behind it */
	const HOME_BEHIND_MS = 5000;

	// behind the ambient screen, the app makes way for the home screen and every app starts afresh
	// next time; a tap before that is back in the app
	$effect(() => {
		if (!ambient.open) return;
		const id = setTimeout(() => {
			void (onHome ? Promise.resolve() : goHome()).then(() => (kept = []));
		}, HOME_BEHIND_MS);
		return () => clearTimeout(id);
	});

	function touched() {
		screen.touched();
		waitForIdle();
	}

	// every navigation, change of the setting and closing of the ambient screen starts the wait anew
	$effect(() => {
		void [page.url.pathname, ambientAfter, ambient.open];
		waitForIdle();
		return () => clearTimeout(idle);
	});

	// the screen goes off after a longer while, and on again with a touch or a notification
	$effect(() => {
		screen.setTimeout(screenOffAfter);
		return () => screen.setTimeout(0);
	});

	// a new version of Tavla on the server loads after a short notice
	$effect(() => {
		if (!updated.current) return;
		toast.info('Updating Tavla', 'A new version loads in a few seconds.', {
			key: 'reload',
			duration: 0
		});
		const id = setTimeout(() => location.reload(), 5000);
		return () => clearTimeout(id);
	});

	// in the Android app: offer its update once the server has a newer APK
	$effect(() => {
		void offerAppUpdate();
	});
</script>

<svelte:window onpointerdowncapture={touched} onkeydowncapture={touched} onwheelcapture={touched} />

<svelte:head>
	<title>{onSettings ? 'Settings' : (active?.name ?? 'Home')}</title>
</svelte:head>

<!-- once the screen is dark, the browser skips drawing the dashboard; everything stays loaded -->
<div
	class={[
		'relative h-dvh w-full overflow-hidden bg-bg',
		screen.dark && '[content-visibility:hidden]'
	]}
>
	{#each mounted as connection (connection.id)}
		{@const shown = connection.id === active?.id}
		<div
			class={['absolute inset-0', !shown && 'pointer-events-none [content-visibility:hidden]']}
			inert={!shown}
		>
			<ConnectionView {connection} shown={shown && !ambient.open} />
		</div>
	{/each}
	{#if onHome}
		<HomeScreen {connections} />
	{/if}

	{@render children()}
</div>

<Residents {connections} />

<Notifications {connections} />

<Ambient {connections} />

<ScreenOff />
