<!-- A Vibes Materia hub: scenes, rooms (the hub's tags) and a card per device. -->
<script lang="ts">
	import { poll } from '../poll.svelte.js';
	import { CloudOff, House, RotateCw, Sparkles } from '@lucide/svelte';
	import { activateScene, getHubState, hubAct } from './vibes-materia.remote';
	import Button from '#lib/components/ui/Button.svelte';
	import AppTitle from '#lib/components/dash/AppTitle.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { errorMessage, notifier } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { allTags, tilesOf, type Endpoint, type HubAction, type Tile } from './types';
	import DeviceTile from './components/DeviceTile.svelte';
	import DeviceDialog from './components/DeviceDialog.svelte';

	let { connection }: { connection: ConnectionInfo } = $props();

	const notify = $derived(notifier(connection));

	/** How often the tiles follow changes made elsewhere (switches, automations). */
	const POLL_MS = 3000;

	const hub = $derived(getHubState(connection.id));

	poll(() => hub, POLL_MS);

	/** How long a tap's expected state wins over hub reports that don't show it yet. */
	const SETTLE_MS = 6000;

	/**
	 * What a tile shows right after a tap, until the hub reports it (or SETTLE_MS pass): the
	 * hub's state can lag behind the command, so dropping it right away would flash the old state.
	 */
	let overrides = $state<Record<string, { patch: Partial<Endpoint>; tap: number }>>({});
	let taps = 0;

	const matches = (ep: Endpoint, patch: Partial<Endpoint>) =>
		Object.entries(patch).every(([k, v]) => ep[k as keyof Endpoint] === v);

	// drop overrides once the hub reports what they expect
	$effect(() => {
		for (const n of hub.current?.nodes ?? [])
			for (const ep of n.endpoints) {
				const key = `${n.id}:${ep.id}`;
				const o = overrides[key];
				if (o && matches(ep, o.patch)) delete overrides[key];
			}
	});

	const nodes = $derived(
		(hub.current?.nodes ?? []).map((n) => ({
			...n,
			endpoints: n.endpoints.map((ep) => ({ ...ep, ...overrides[`${n.id}:${ep.id}`]?.patch }))
		}))
	);
	const scenes = $derived(hub.current?.scenes ?? []);
	const tags = $derived(allTags(nodes));

	let room = $state<string | null>(null);
	const tiles = $derived(tilesOf(room ? nodes.filter((n) => n.tags?.includes(room!)) : nodes));

	let openKey = $state<string | null>(null);
	const openTile = $derived(tiles.find((t) => t.key === openKey) ?? null);

	/** Expected state of an endpoint after an action, for instant feedback. */
	function expected(ep: Endpoint, a: HubAction): Partial<Endpoint> {
		switch (a.do) {
			case 'on':
				return { on: true };
			case 'off':
				return { on: false };
			case 'toggle':
				return { on: !ep.on };
			case 'level':
				return { on: true, level: Math.round((a.percent / 100) * 254) };
			case 'colorTemperature':
				return { colorTemperature: a.mireds };
			case 'position':
				return { closedPercent: 100 - a.openPercent };
			case 'setpoint':
				return a.which === 'heat' ? { heatingSetpoint: a.celsius } : { coolingSetpoint: a.celsius };
			case 'systemMode':
				return { systemMode: a.mode };
			case 'fanMode':
				return { fanMode: a.mode };
			default:
				return {};
		}
	}

	async function act(tile: Tile, ep: Endpoint, action: HubAction) {
		const key = `${tile.node.id}:${ep.id}`;
		const tap = ++taps;
		overrides[key] = { patch: { ...overrides[key]?.patch, ...expected(ep, action) }, tap };
		// a later tap on the same endpoint replaces the entry; only clean up our own
		const ours = () => overrides[key]?.tap === tap;
		try {
			await hubAct({ id: connection.id, node: tile.node.id, endpoint: ep.id, action });
			setTimeout(() => {
				if (ours()) delete overrides[key];
			}, SETTLE_MS);
		} catch (e) {
			if (ours()) delete overrides[key];
			notify.error(`${tile.name}: that did not work`, e, { key: `tile:${key}` });
		}
	}

	async function runScene(id: number, name: string) {
		try {
			await activateScene({ id: connection.id, scene: id });
		} catch (e) {
			notify.error(`Could not start ${name}`, e, { key: `scene:${id}` });
		}
	}
</script>

{#if hub.error && !hub.current}
	<div class="grid size-full place-items-center">
		<EmptyState
			icon={CloudOff}
			title="Could not reach {connection.name}"
			description={errorMessage(hub.error)}
		>
			<Button onclick={() => hub.refresh().catch(() => {})}><RotateCw />Try again</Button>
		</EmptyState>
	</div>
{:else if !hub.current}
	<div class="grid size-full place-items-center text-sm text-muted">
		Loading {connection.name}…
	</div>
{:else}
	<div class="size-full scrollbar-thin overflow-y-auto">
		<div class="mx-auto grid max-w-6xl gap-6 px-4 pt-6 pb-16 md:px-10 md:pt-10">
			<header class="flex flex-wrap items-end justify-between gap-3">
				<AppTitle>
					<h1 class="text-3xl font-bold tracking-tight">{room ?? connection.name}</h1>
				</AppTitle>
				{#if hub.error}
					<span class="flex items-center gap-1.5 text-sm text-warning">
						<CloudOff class="size-4" />Connection lost, showing the last state
					</span>
				{/if}
			</header>

			{#if tags.length}
				<Segmented
					label="Rooms"
					showLabel={false}
					tone="surface"
					class="w-fit max-w-full"
					options={[{ value: '', label: 'All' }, ...tags.map((t) => ({ value: t, label: t }))]}
					value={room ?? ''}
					onchange={(t: string) => (room = t || null)}
				/>
			{/if}

			{#if scenes.length}
				<section class="grid gap-2">
					<h2 class="text-sm font-semibold text-muted">Scenes</h2>
					<div class="flex flex-wrap gap-2">
						{#each scenes as s (s.id)}
							<Button
								variant={s.active ? 'primary' : 'surface'}
								onclick={() => runScene(s.id, s.name)}
							>
								<Sparkles />{s.name}
							</Button>
						{/each}
					</div>
				</section>
			{/if}

			{#if tiles.length}
				<section class="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
					{#each tiles as tile (tile.key)}
						<DeviceTile {tile} onopen={() => (openKey = tile.key)} />
					{/each}
				</section>
			{:else}
				<EmptyState
					icon={House}
					title="No devices"
					description={nodes.length
						? 'Nothing here the dashboard can show.'
						: 'Pair devices on the hub, or give the hub account grants for them.'}
				/>
			{/if}
		</div>
	</div>
{/if}

<DeviceDialog
	tile={openTile}
	onact={(ep: Endpoint, a: HubAction) => openTile && act(openTile, ep, a)}
	onclose={() => (openKey = null)}
/>
