<script lang="ts">
	import { Lock, Tablet, Trash2 } from '@lucide/svelte';
	import { getMe } from '#lib/remote/login.remote.js';
	import {
		forgetDevice,
		getDevices,
		lockDevice,
		renameDevice,
		setDeviceSettings
	} from '#lib/remote/devices.remote.js';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import EmptyState from '#lib/components/ui/EmptyState.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Select from '#lib/components/ui/Select.svelte';
	import { confirm } from '#lib/components/ui/confirm.svelte.js';
	import { toast } from '#lib/notifications.svelte.js';
	import {
		AMBIENT_AFTER,
		afterLabel,
		HOME_AFTER,
		SCHEMES,
		SCREEN_OFF_AFTER,
		type AmbientAfter,
		type HomeAfter,
		type SchemeId,
		type ScreenOffAfter,
		type ThemeChoice
	} from '#lib/types.js';

	type Row = Awaited<ReturnType<typeof getDevices>>[number];

	const me = $derived(await getMe());
	const all = $derived(await getDevices());

	/** one group per device, a row in it for each user who logged in there; latest used first */
	const devices = $derived(
		[...Map.groupBy(all, (d) => d.deviceId).values()].map((users) => ({
			...users[0],
			users: users.toSorted((a, b) => a.username.localeCompare(b.username))
		}))
	);

	const ambientOptions = AMBIENT_AFTER.map((s) => ({ value: String(s), label: afterLabel(s) }));
	const homeOptions = HOME_AFTER.map((s) => ({ value: String(s), label: afterLabel(s) }));
	const screenOptions = SCREEN_OFF_AFTER.map((s) => ({ value: String(s), label: afterLabel(s) }));
	const themeOptions = [
		{ value: 'system', label: 'System' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	] satisfies { value: ThemeChoice; label: string }[];
	const schemeOptions = SCHEMES.map((s) => ({ value: s.id, label: s.label }));

	const relative = new Intl.RelativeTimeFormat([], { numeric: 'auto' });
	function seen(date: Date) {
		const minutes = Math.round((date.getTime() - Date.now()) / 60_000);
		if (minutes > -60) return 'in the last hour';
		const hours = Math.round(minutes / 60);
		if (hours > -24) return relative.format(hours, 'hour');
		return relative.format(Math.round(hours / 24), 'day');
	}

	async function run(action: Promise<unknown>, failed: string) {
		try {
			await action;
		} catch (e) {
			toast.error(failed, e);
		}
	}

	const picked = (e: Event) => (e.currentTarget as HTMLSelectElement).value;

	function save(
		d: Row,
		patch: Omit<Parameters<typeof setDeviceSettings>[0], 'device'>,
		failed: string
	) {
		return run(
			setDeviceSettings({ device: { userId: d.userId, deviceId: d.deviceId }, ...patch }),
			failed
		);
	}

	function rename(d: { deviceId: string; name: string }, e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const name = input.value.trim();
		if (!name || name === d.name) {
			input.value = d.name;
			return;
		}
		void run(renameDevice({ deviceId: d.deviceId, name }), 'Could not rename the device');
	}

	async function forget(d: Row) {
		const ok = await confirm({
			title: `Forget ${d.username} on ${d.name}?`,
			description:
				'Its settings go back to the defaults. If it is still in use, it shows up again with its next request.',
			confirmLabel: 'Forget'
		});
		if (ok)
			await run(
				forgetDevice({ userId: d.userId, deviceId: d.deviceId }),
				'Could not forget the device'
			);
	}
</script>

<h1 class="text-2xl font-bold tracking-tight">Devices</h1>

<p class="-mt-3 text-sm text-muted">
	{me.role === 'admin'
		? 'The tablets and browsers each user logged in on.'
		: 'The tablets and browsers you logged in on.'}
	Timers, theme, color scheme and PIN unlock are your own on each of them; the name is shared{me.role ===
	'admin'
		? ''
		: ' and set by an admin'}.
</p>
<Card class="min-w-0 overflow-hidden border border-line" flush>
	{#if !devices.length}
		<EmptyState icon={Tablet} title="Not logged in on any device yet" />
	{:else}
		<div class="scrollbar-thin overflow-x-auto">
			<table class="w-full border-separate border-spacing-0 text-sm">
				<thead>
					<tr class="text-left text-xs font-medium text-muted">
						<th class="sticky left-0 z-10 bg-surface px-5 pt-3 pb-2 font-medium">User</th>
						<th class="px-1 pt-3 pb-2 font-medium">Ambient after</th>
						<th class="px-1 pt-3 pb-2 font-medium">Home screen after</th>
						<th class="px-1 pt-3 pb-2 font-medium">Screen off after</th>
						<th class="px-1 pt-3 pb-2 font-medium">Theme</th>
						<th class="px-1 pt-3 pb-2 font-medium">Color scheme</th>
						<th class="pt-3 pr-5 pb-2"><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each devices as g (g.deviceId)}
						<tr>
							<th
								scope="rowgroup"
								colspan="6"
								class="border-t border-line bg-raised py-3 text-left font-normal"
							>
								<div class="sticky left-0 flex w-max items-center gap-3 px-5">
									<span
										class="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary"
									>
										<Tablet class="size-5" />
									</span>
									{#if me.role === 'admin'}
										<Input
											size="sm"
											class="w-56"
											aria-label="Name"
											value={g.name}
											maxlength={60}
											onchange={(e: Event) => rename(g, e)}
										/>
									{:else}
										<span class="font-medium">{g.name}</span>
									{/if}
									{#if g.thisDevice}<Badge>This device</Badge>{/if}
									<span class="text-xs text-muted">last used {seen(g.lastSeenAt)}</span>
								</div>
							</th>
						</tr>
						{#each g.users as d (d.userId)}
							{const key = $derived(`${d.deviceId}-${d.userId}`)}
							<tr>
								<th
									scope="row"
									class="sticky left-0 z-10 border-t border-line bg-surface py-3 pr-2 pl-5 text-left font-normal"
								>
									<div class="grid min-w-44 gap-0.5 pl-13">
										<span class="truncate font-medium">{d.username}</span>
										<span class="flex flex-wrap items-center gap-1 text-xs text-muted">
											<span>last used {seen(d.lastSeenAt)}</span>
											{#if d.current}<Badge tone="primary">You here</Badge>{/if}
											{#if d.unlocked}<Badge>Unlocked</Badge>{/if}
										</span>
									</div>
								</th>
								<td class="border-t border-line px-1 py-3">
									<Select
										size="sm"
										class="min-w-28"
										aria-label="Ambient screen after"
										id="ambient-{key}"
										options={ambientOptions}
										value={String(d.ambientAfter)}
										onchange={(e: Event) =>
											save(
												d,
												{ ambientAfter: Number(picked(e)) as AmbientAfter },
												'Could not save the ambient screen setting'
											)}
									/>
								</td>
								<td class="border-t border-line px-1 py-3">
									<Select
										size="sm"
										class="min-w-28"
										aria-label="Home screen after"
										id="home-{key}"
										options={homeOptions}
										value={String(d.homeAfter)}
										onchange={(e: Event) =>
											save(
												d,
												{ homeAfter: Number(picked(e)) as HomeAfter },
												'Could not save the home screen setting'
											)}
									/>
								</td>
								<td class="border-t border-line px-1 py-3">
									<Select
										size="sm"
										class="min-w-28"
										aria-label="Screen off after"
										id="screen-{key}"
										options={screenOptions}
										value={String(d.screenOffAfter)}
										onchange={(e: Event) =>
											save(
												d,
												{ screenOffAfter: Number(picked(e)) as ScreenOffAfter },
												'Could not save the screen setting'
											)}
									/>
								</td>
								<td class="border-t border-line px-1 py-3">
									<Select
										size="sm"
										class="min-w-24"
										aria-label="Theme"
										id="theme-{key}"
										options={themeOptions}
										value={d.theme}
										onchange={(e: Event) =>
											save(d, { theme: picked(e) as ThemeChoice }, 'Could not save the theme')}
									/>
								</td>
								<td class="border-t border-line px-1 py-3">
									<Select
										size="sm"
										class="min-w-28"
										aria-label="Color scheme"
										id="scheme-{key}"
										options={schemeOptions}
										value={d.scheme}
										onchange={(e: Event) =>
											save(d, { scheme: picked(e) as SchemeId }, 'Could not save the color scheme')}
									/>
								</td>
								<td class="border-t border-line py-3 pr-5 pl-1">
									<span class="flex justify-end">
										{#if d.unlocked && !d.current}
											<Button
												size="icon-sm"
												variant="ghost"
												aria-label="Lock settings for {d.username} on {d.name}"
												title="Lock settings"
												onclick={() =>
													run(
														lockDevice({ userId: d.userId, deviceId: d.deviceId }),
														'Could not lock the device'
													)}
											>
												<Lock />
											</Button>
										{/if}
										{#if !d.current}
											<Button
												size="icon-sm"
												variant="danger-ghost"
												aria-label="Forget {d.username} on {d.name}"
												title="Forget"
												onclick={() => forget(d)}
											>
												<Trash2 />
											</Button>
										{/if}
									</span>
								</td>
							</tr>
						{/each}
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</Card>
